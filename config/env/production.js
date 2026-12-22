const fs = require('fs');

// Production reads every secret from the environment and refuses to boot without them.
// A missing value here is a deployment error, not something to paper over with a default:
// falling back to a committed secret is what lets anyone forge a valid token.
function required(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. Refusing to start in production.`,
    );
  }

  return value;
}

// DB_SSL=true turns on TLS and verifies the server certificate. DB_SSL_CA is a PEM file
// to trust, which MySQL's self-signed certificates need.
function sslOptions() {
  if (process.env.DB_SSL !== 'true') {
    return undefined;
  }

  const ssl = { rejectUnauthorized: true };

  if (process.env.DB_SSL_CA) {
    ssl.ca = fs.readFileSync(process.env.DB_SSL_CA);
  }

  return { ssl };
}

module.exports = {
  mysql: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    database: process.env.DB_NAME || 'jwt',
    username: required('DB_USER'),
    password: required('DB_PASSWORD'),
    dialectOptions: sslOptions(),
  },
  jwt: {
    jwtSecret: required('JWT_SECRET'),
    jwtDuration: process.env.JWT_DURATION || '2 hours',
  },
};
