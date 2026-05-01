require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const port = process.env.PORT ? Number(process.env.PORT) : 3000;
const corsOrigin = process.env.CORS_ORIGIN || '*';
const rateLimitWindowMinutes = process.env.RATE_LIMIT_WINDOW_MINUTES ? Number(process.env.RATE_LIMIT_WINDOW_MINUTES) : 15;
const rateLimitMaxRequests = process.env.RATE_LIMIT_MAX_REQUESTS ? Number(process.env.RATE_LIMIT_MAX_REQUESTS) : 100;

module.exports = {
  env,
  port,
  corsOrigin,
  rateLimitWindowMinutes,
  rateLimitMaxRequests
};
