'use strict';

class DeskError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'DeskError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

function errorPayload(error) {
  if (error instanceof DeskError) {
    const payload = { code: error.code, message: error.message };
    if (error.details !== undefined) payload.details = error.details;
    return payload;
  }
  return null;
}

module.exports = { DeskError, errorPayload };
