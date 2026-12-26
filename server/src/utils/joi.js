import Joi from 'joi';

// Turns '' into null for the given keys, so a cleared form field stores null.
// Keys that were not sent stay absent, so a partial update leaves them alone.
export const blankToNull = (keys) => (value) => {
  const out = { ...value };
  for (const key of keys) if (out[key] === '') out[key] = null;
  return out;
};

export const idParams = Joi.object({ id: Joi.string().trim().min(1).max(64).required() });

export const page = Joi.number().integer().min(1).default(1);

export const loanStatus = Joi.string()
  .valid('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')
  .insensitive()
  .messages({ 'any.only': 'Status must be pending, confirmed, completed or cancelled' });

export { Joi };
