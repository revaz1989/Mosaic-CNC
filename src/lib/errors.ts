export type AppErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "CONFLICT"
  | "NOT_FOUND"
  | "INTERNAL_ERROR";

export interface AppErrorShape {
  code: AppErrorCode;
  messageKey: string;
  details?: unknown;
}

/** Base application error. `messageKey` is an i18n key resolved in the UI. */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly messageKey: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: AppErrorCode,
    messageKey: string,
    status: number,
    details?: unknown,
  ) {
    super(messageKey);
    this.name = new.target.name;
    this.code = code;
    this.messageKey = messageKey;
    this.status = status;
    this.details = details;
  }

  toJSON(): { error: AppErrorShape } {
    return {
      error: {
        code: this.code,
        messageKey: this.messageKey,
        ...(this.details !== undefined ? { details: this.details } : {}),
      },
    };
  }
}

export class UnauthorizedError extends AppError {
  constructor(messageKey = "errors.unauthorized") {
    super("UNAUTHORIZED", messageKey, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(messageKey = "errors.forbidden") {
    super("FORBIDDEN", messageKey, 403);
  }
}

export class ValidationError extends AppError {
  constructor(details?: unknown, messageKey = "errors.validationError") {
    super("VALIDATION_ERROR", messageKey, 422, details);
  }
}

export class ConflictError extends AppError {
  constructor(messageKey = "errors.recordChangedReloadRequired") {
    super("CONFLICT", messageKey, 409);
  }
}

export class NotFoundError extends AppError {
  constructor(messageKey = "errors.notFound") {
    super("NOT_FOUND", messageKey, 404);
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/** Normalize any thrown value into an AppError-shaped payload + status. */
export function toErrorResponse(error: unknown): {
  status: number;
  body: { error: AppErrorShape };
} {
  if (isAppError(error)) {
    return { status: error.status, body: error.toJSON() };
  }
  return {
    status: 500,
    body: { error: { code: "INTERNAL_ERROR", messageKey: "errors.internalError" } },
  };
}
