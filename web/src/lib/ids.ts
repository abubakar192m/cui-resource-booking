// MongoDB ObjectId (24 hex characters), the id format of every API record.
const OBJECT_ID = /^[a-f0-9]{24}$/i;

export const isObjectId = (id: string) => OBJECT_ID.test(id);
