import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

export const ROLES = ['STUDENT', 'STAFF', 'ADMIN'];
export const LOAN_STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];

const options = { timestamps: true, versionKey: false };

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Optional login name (e.g. student1). Unique when present; sparse so registrations without one are fine.
    username: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: 'STUDENT' },
  },
  options,
);

const equipmentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    category: { type: String, required: true, trim: true },
    location: { type: String, default: null },
    imageUrl: { type: String, default: null },
    totalQuantity: { type: Number, required: true, min: 0 },
    availableQuantity: { type: Number, required: true, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  options,
);
equipmentSchema.index({ category: 1 });
equipmentSchema.index({ isActive: 1, name: 1 });

const loanSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    equipment: { type: ObjectId, ref: 'Equipment', required: true },
    quantity: { type: Number, required: true, min: 1 },
    status: { type: String, enum: LOAN_STATUSES, default: 'PENDING' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    purpose: { type: String, default: null },
  },
  options,
);
loanSchema.index({ user: 1, createdAt: -1 });
loanSchema.index({ equipment: 1, status: 1 });
loanSchema.index({ status: 1, createdAt: -1 });

// A student waiting for units of an item that has too few free. One entry per student and item;
// the queue order is createdAt (then _id), so asking again with a new quantity keeps the place.
const waitlistSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    equipment: { type: ObjectId, ref: 'Equipment', required: true },
    quantity: { type: Number, required: true, min: 1 },
    notifiedAt: { type: Date, default: null },
  },
  options,
);
waitlistSchema.index({ user: 1, equipment: 1 }, { unique: true });
waitlistSchema.index({ equipment: 1, createdAt: 1, _id: 1 });

const refreshTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    user: { type: ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  options,
);
// MongoDB removes expired refresh tokens on its own.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const activityLogSchema = new Schema(
  {
    actor: { type: ObjectId, ref: 'User', required: true },
    action: { type: String, required: true }, // e.g. LOAN_CREATED, LOAN_CONFIRMED, EQUIPMENT_UPDATED
    entity: { type: String, required: true }, // "Loan" | "Equipment" | "User"
    entityId: { type: String, required: true },
    meta: { type: Schema.Types.Mixed, default: null },
  },
  { ...options, timestamps: { createdAt: true, updatedAt: false } },
);
activityLogSchema.index({ createdAt: -1 });

export const User = model('User', userSchema);
export const Equipment = model('Equipment', equipmentSchema);
export const Loan = model('Loan', loanSchema);
export const WaitlistEntry = model('WaitlistEntry', waitlistSchema);
export const RefreshToken = model('RefreshToken', refreshTokenSchema);
export const ActivityLog = model('ActivityLog', activityLogSchema);

// Rules the database itself enforces on every write, like the old SQL CHECK constraints.
export const COLLECTION_VALIDATORS = {
  [Equipment.collection.collectionName]: {
    $expr: {
      $and: [
        { $gte: ['$totalQuantity', 0] },
        { $gte: ['$availableQuantity', 0] },
        { $lte: ['$availableQuantity', '$totalQuantity'] },
      ],
    },
  },
  [Loan.collection.collectionName]: {
    $expr: { $and: [{ $gt: ['$quantity', 0] }, { $gt: ['$endDate', '$startDate'] }] },
  },
};
