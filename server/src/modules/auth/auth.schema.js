import { Joi } from '../../utils/joi.js';

const email = Joi.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } })
  .max(120)
  .required()
  .messages({ 'string.email': 'Enter a valid email address' });

export const registerSchema = Joi.object({
  name: Joi.string()
    .trim()
    .min(2)
    .max(80)
    .required()
    .messages({ 'string.min': 'Name must be at least 2 characters' }),
  email,
  password: Joi.string().min(8).max(72).required().messages({
    'string.min': 'Password must be at least 8 characters',
    'string.max': 'Password must be at most 72 characters',
  }),
});

// Either field identifies the user; `username` may also hold an email address.
export const loginSchema = Joi.object({
  username: Joi.string().trim().lowercase().min(2).max(120),
  email: email.optional(),
  password: Joi.string()
    .max(72)
    .required()
    .messages({ 'any.required': 'Password is required', 'string.empty': 'Password is required' }),
})
  .or('username', 'email')
  .messages({ 'object.missing': 'Username is required' });
