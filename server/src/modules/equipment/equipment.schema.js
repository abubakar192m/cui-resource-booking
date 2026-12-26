import { blankToNull, idParams, Joi, page } from '../../utils/joi.js';

export const SORTS = ['name', '-name', 'category', 'newest'];

export { idParams };

export const listQuery = Joi.object({
  search: Joi.string().trim().max(100).allow(''),
  category: Joi.string().trim().max(60).allow(''),
  available: Joi.boolean(),
  includeInactive: Joi.boolean(),
  page,
  pageSize: Joi.number().integer().min(1).max(50).default(12),
  sort: Joi.string()
    .valid(...SORTS)
    .default('name'),
});

const NULLABLE = ['description', 'location', 'imageUrl'];

const fields = {
  name: Joi.string()
    .trim()
    .min(2)
    .max(120)
    .messages({ 'string.min': 'Name must be at least 2 characters' }),
  description: Joi.string().trim().max(2000).allow('', null),
  category: Joi.string()
    .trim()
    .min(2)
    .max(60)
    .messages({ 'string.min': 'Category is required', 'string.empty': 'Category is required' }),
  location: Joi.string().trim().max(120).allow('', null),
  imageUrl: Joi.string()
    .trim()
    .uri()
    .max(500)
    .allow('', null)
    .messages({ 'string.uri': 'Image URL must be a valid URL' }),
  totalQuantity: Joi.number()
    .integer()
    .min(0)
    .max(10_000)
    .messages({ 'number.min': 'Quantity cannot be negative' }),
};

export const createEquipmentSchema = Joi.object({
  ...fields,
  name: fields.name.required(),
  category: fields.category.required(),
  totalQuantity: fields.totalQuantity.required(),
}).custom(blankToNull(NULLABLE));

export const updateEquipmentSchema = Joi.object({ ...fields, isActive: Joi.boolean() })
  .min(1)
  .messages({ 'object.min': 'Provide at least one field to update' })
  .custom(blankToNull(NULLABLE));
