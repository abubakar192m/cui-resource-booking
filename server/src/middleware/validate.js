// Validates params, query and body with Joi schemas.
// Express 5 makes req.query a read-only getter, so parsed values go in req.validated.
// req.body and req.params are still replaced so handlers see the cleaned values.
const OPTIONS = {
  abortEarly: false,
  stripUnknown: true,
  convert: true,
  errors: { wrap: { label: false } },
};

export const validate = (schemas) => (req, _res, next) => {
  req.validated ??= {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const { value, error } = schemas[part].validate(req[part] ?? {}, OPTIONS);
    if (error) return next(error);
    req.validated[part] = value;
    if (part !== 'query') req[part] = value;
  }
  next();
};
