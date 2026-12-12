/** A failure with a code the app knows how to explain. Its message never carries user data. */
export class KnownError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

/** What may be logged or stored about any failure: a code, never a message that could quote a secret. */
export const codeOf = (error) => (error instanceof KnownError ? error.code : "internal_error");
