export class ApiError extends Error {
  constructor(status, message, props = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.props = props;
  }
}

export function badRequest(message = "Bad request", props) {
  return new ApiError(400, message, props);
}

export function unauthorized(message = "Unauthorized", props) {
  return new ApiError(401, message, props);
}

export function forbidden(message = "Forbidden", props) {
  return new ApiError(403, message, props);
}

export function notFound(message = "Not found", props) {
  return new ApiError(404, message, props);
}

export function conflict(message = "Conflict", props) {
  return new ApiError(409, message, props);
}

export function unprocessable(message = "Unprocessable entity", props) {
  return new ApiError(422, message, props);
}

export function assert(condition, errorFactory) {
  if (!condition) {
    throw errorFactory();
  }
}
