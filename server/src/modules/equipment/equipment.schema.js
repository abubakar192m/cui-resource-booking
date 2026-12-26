import { z } from 'zod';

const boolFromQuery = z.preprocess(
  (v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : undefined),
  z.boolean().optional(),
);

const emptyToNull = (v) => (v === undefined ? undefined : v || null);

const optionalText = (max) =>
  z.string().trim().max(max).nullable().optional().transform(emptyToNull);

export const SORTS = ['name', '-name', 'category', 'newest'];

export const idParams = z.object({ id: z.string().trim().min(1).max(64) });

export const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  available: boolFromQuery,
  includeInactive: boolFromQuery,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
  sort: z.enum(SORTS).default('name'),
});

const fields = {
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  description: optionalText(2000),
  category: z.string().trim().min(2, 'Category is required').max(60),
  location: optionalText(120),
  imageUrl: z
    .union([
      z.string().trim().url('Image URL must be a valid URL').max(500),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform(emptyToNull),
  totalQuantity: z.coerce.number().int().min(0, 'Quantity cannot be negative').max(10_000),
};

export const createEquipmentSchema = z.object(fields);

export const updateEquipmentSchema = z
  .object({
    ...fields,
    name: fields.name.optional(),
    category: fields.category.optional(),
    totalQuantity: fields.totalQuantity.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((body) => Object.values(body).some((v) => v !== undefined), {
    message: 'Provide at least one field to update',
  });
