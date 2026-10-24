/**
 * Standardized API response format
 */
export const successResponse = (res, message = 'Success', data = null, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

export const errorResponse = (res, message = 'An error occurred', statusCode = 500, errors = null) => {
  return res.status(statusCode).json({
    success: false,
    message,
    errors,
    ...(errors && typeof errors === 'object' && errors.conflicts ? { conflicts: errors.conflicts, conflictsCount: errors.conflictsCount } : {}),
  });
};
