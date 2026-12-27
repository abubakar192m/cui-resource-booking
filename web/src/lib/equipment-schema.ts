import Joi from 'joi';

// First check in the Route Handlers (the API validates again). Unknown fields are dropped.
const fields = {
  name: Joi.string().trim().min(2).max(120).messages({
    'string.empty': 'Name is required.',
    'string.min': 'Name must be at least 2 characters.',
    'string.max': 'Name can be at most 120 characters.',
  }),
  category: Joi.string().trim().min(2).max(60).messages({
    'string.empty': 'Category is required.',
    'string.min': 'Category must be at least 2 characters.',
    'string.max': 'Category can be at most 60 characters.',
  }),
  location: Joi.string().trim().max(120).allow(''),
  description: Joi.string().trim().max(2000).allow(''),
  totalQuantity: Joi.number().integer().min(0).max(10_000).messages({
    'number.base': 'Total units must be a whole number.',
    'number.integer': 'Total units must be a whole number.',
    'number.min': 'Total units cannot be negative.',
    'number.max': 'Total units can be at most 10000.',
  }),
};

export const createEquipmentSchema = Joi.object({
  ...fields,
  name: fields.name.required().messages({ 'any.required': 'Name is required.' }),
  category: fields.category.required().messages({ 'any.required': 'Category is required.' }),
  totalQuantity: fields.totalQuantity.required().messages({ 'any.required': 'Total units is required.' }),
}).options({ stripUnknown: true });

export const updateEquipmentSchema = Joi.object(fields)
  .min(1)
  .messages({ 'object.min': 'Change at least one field.' })
  .options({ stripUnknown: true });
