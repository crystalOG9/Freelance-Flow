function errorHandler(err, req, res, next) {
  console.error('[Error]', err);
  const status = err.status || 500;
  const isProdInternal = status >= 500 && process.env.NODE_ENV === 'production';

  res.status(status).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message: isProdInternal ? 'An unexpected server error occurred' : (err.message || 'An unexpected error occurred'),
      details: isProdInternal ? null : (err.details || null)
    }
  });
}

module.exports = { errorHandler };
