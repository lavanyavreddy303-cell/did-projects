const errorHandler = (err, req, res, next) => {
  const statusCode = err.status || 500;
  const response = {
    error: err.message || 'Internal Server Error',
  };

  if (process.env.NODE_ENV !== 'production') {
    response.details = err.details || err.stack;
  }

  return res.status(statusCode).json(response);
};

module.exports = errorHandler;
