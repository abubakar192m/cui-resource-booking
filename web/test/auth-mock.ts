// Stands in for src/auth.ts in Jest (next-auth is ESM-only).
export const auth = jest.fn(async () => null);
export const signIn = jest.fn();
export const signOut = jest.fn();
export const handlers = { GET: jest.fn(), POST: jest.fn() };
