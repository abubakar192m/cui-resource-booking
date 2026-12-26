// Express 5 makes req.query a read-only getter, so parsed values go in req.validated.
// req.body and req.params are still replaced so handlers see the cleaned values.
export const validate = (schemas) => (req, _res, next) => {
  try {
    req.validated ??= {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const value = schemas[part].parse(req[part] ?? {});
      req.validated[part] = value;
      if (part !== 'query') req[part] = value;
    }
    next();
  } catch (err) {
    next(err);
  }
};
