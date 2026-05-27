/**
 * Nebula Cinema · Domain errors.
 *
 * Concrete error classes (AuthError, RateLimitError, NotFoundError,
 * ParseFailedError, etc.) land in P3.
 */

export class NebulaError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'NEBULA_ERR',
  ) {
    super(message);
    this.name = 'NebulaError';
  }
}
