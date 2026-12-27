// Serves one App Router Route Handler on a real HTTP server, so Supertest can call it.
import { createServer, type IncomingMessage } from 'node:http';
import { NextRequest } from 'next/server';

type Handler<P> = (req: NextRequest, ctx: { params: Promise<P> }) => Promise<Response>;

async function readBody(req: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

export function serveRoute<P extends Record<string, string>>(handler: Handler<P>, params: P = {} as P) {
  return createServer(async (req, res) => {
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers.set(key, value);
    }
    const body = await readBody(req);
    const nextReq = new NextRequest(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      headers,
      body: body && req.method !== 'GET' ? new Uint8Array(body) : undefined,
    });
    const out = await handler(nextReq, { params: Promise.resolve(params) });
    res.statusCode = out.status;
    out.headers.forEach((value, key) => res.setHeader(key, value));
    res.end(Buffer.from(await out.arrayBuffer()));
  });
}
