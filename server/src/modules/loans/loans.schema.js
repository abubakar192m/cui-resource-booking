import { idParams, Joi, loanStatus, page } from '../../utils/joi.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_LOAN_DAYS = 30;

const startOfTodayUtc = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

export { idParams };

export const statusQuery = Joi.object({ status: loanStatus });

export const listLoansQuery = Joi.object({
  status: loanStatus,
  search: Joi.string().trim().max(100).allow(''),
  page,
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

export const quantity = Joi.number().integer().min(1).max(50).required().messages({
  'number.base': 'Quantity must be a number',
  'number.integer': 'Quantity must be a whole number',
  'number.min': 'Quantity must be at least 1',
  'number.max': 'Quantity cannot exceed 50',
  'any.required': 'Quantity is required',
});

const dates = {
  startDate: Joi.date().messages({ 'date.base': 'Start date is invalid' }),
  endDate: Joi.date().messages({ 'date.base': 'End date is invalid' }),
  purpose: Joi.string().trim().max(500).allow('', null),
};

// Shared by the midterm route and /api/v1/bookings, so both apply the same date rules.
function checkLoan(value, helpers) {
  if (value.startDate < startOfTodayUtc()) {
    return helpers.message('Start date cannot be in the past');
  }
  if (value.endDate <= value.startDate) {
    return helpers.message('End date must be after the start date');
  }
  if (value.endDate - value.startDate > MAX_LOAN_DAYS * DAY_MS) {
    return helpers.message(`A loan cannot be longer than ${MAX_LOAN_DAYS} days`);
  }
  return { ...value, purpose: value.purpose || null };
}

export const DEFAULT_LOAN_DAYS = 7;

export const createLoanSchema = Joi.object({
  quantity,
  startDate: dates.startDate.required(),
  endDate: dates.endDate.required(),
  purpose: dates.purpose,
}).custom(checkLoan);

// POST /api/v1/bookings: the item is in the body, and dates are optional
// (today, and DEFAULT_LOAN_DAYS later) and quantity defaults to 1, so a form can send just the item.
export const createBookingSchema = Joi.object({
  resourceId: Joi.string().hex().length(24).required().messages({
    'any.required': 'Choose an item to borrow',
    'string.empty': 'Choose an item to borrow',
    'string.hex': 'Resource id is invalid',
    'string.length': 'Resource id is invalid',
  }),
  quantity: quantity.optional().default(1),
  ...dates,
})
  .rename('equipmentId', 'resourceId', { ignoreUndefined: true })
  .custom((value, helpers) => {
    const startDate = value.startDate ?? startOfTodayUtc();
    const endDate = value.endDate ?? new Date(startDate.getTime() + DEFAULT_LOAN_DAYS * DAY_MS);
    return checkLoan({ ...value, startDate, endDate }, helpers);
  });

export const statusBody = Joi.object({ status: loanStatus.required() });
