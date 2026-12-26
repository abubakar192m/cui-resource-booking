import { AsyncLocalStorage } from 'node:async_hooks';

// Holds per-request values (the correlation id) for code that has no access to req,
// such as the logger and the error handler.
export const requestContext = new AsyncLocalStorage();

export const currentCorrelationId = () => requestContext.getStore()?.correlationId;
