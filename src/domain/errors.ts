export abstract class AppError extends Error {
  abstract readonly code: string;
  abstract readonly statusCode: number;

  constructor(
    message: string,
    readonly context: Record<string, unknown> = {},
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
    Error.captureStackTrace?.(this, new.target);
  }

  toJSON(): Record<string, unknown> {
    return { name: this.name, code: this.code, message: this.message, context: this.context };
  }
}

export class UpstreamRequestError extends AppError {
  readonly code = 'UPSTREAM_REQUEST_ERROR';
  readonly statusCode = 502;
}

export class XmlParseError extends AppError {
  readonly code = 'XML_PARSE_ERROR';
  readonly statusCode = 502;
}

export class TransformationError extends AppError {
  readonly code = 'TRANSFORMATION_ERROR';
  readonly statusCode = 422;
}

export class PersistenceError extends AppError {
  readonly code = 'PERSISTENCE_ERROR';
  readonly statusCode = 503;
}

export class NotFoundError extends AppError {
  readonly code = 'NOT_FOUND';
  readonly statusCode = 404;
}

export class ValidationError extends AppError {
  readonly code = 'BAD_USER_INPUT';
  readonly statusCode = 400;
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
