// Global error handler
// Must be registered last in Express middleware chain (see src/app.js)
// Ref: shared/api-surface.md → Error envelope

const errorHandler = (err, req, res, next) => {
  console.error(`[error] ${err.message}`, err.stack);

  res.status(err.status || 500).json({
    error: err.code || 'server_error',
    message: err.message || 'An unexpected error occurred.'
  });
};

module.exports = errorHandler;
