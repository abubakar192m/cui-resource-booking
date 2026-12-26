const OBJECT_ID = /^[a-f\d]{24}$/i;

// A malformed id can never match a document, so callers answer 404 instead of a cast error.
export const isObjectId = (value) => typeof value === 'string' && OBJECT_ID.test(value);

// Escapes user text before it goes into a RegExp, so `q=(.*` is searched literally.
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const containsText = (text) => new RegExp(escapeRegex(text), 'i');
