'use strict';

function notFound(req, res, _next) {
  res.status(404).json({ error: 'not_found', path: req.path });
}

function errorHandler(err, req, res, _next) {
  if (err && err.name === 'ZodError') {
    return res.status(400).json({ error: 'validation', issues: err.issues });
  }
  console.error('[error]', err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.code || 'server_error',
    message: process.env.NODE_ENV === 'production' ? undefined : (err.message || String(err)),
  });
}

module.exports = { notFound, errorHandler };
