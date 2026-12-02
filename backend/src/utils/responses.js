export function sendSuccess(res, data, meta = null, statusCode = 200) {
  const response = {
    success: true,
    data
  };

  if (meta !== null) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
}

export function sendError(
  res,
  statusCode,
  code,
  message,
  details = null
) {
  const response = {
    success: false,
    error: {
      code,
      message
    }
  };

  if (details !== null) {
    response.error.details = details;
  }

  return res.status(statusCode).json(response);
}