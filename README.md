# Node JWT

JWT authentication service with refresh tokens, built with Node.js, Express and Sequelize

[![CI](https://github.com/murraco/node-jwt/actions/workflows/ci.yml/badge.svg)](https://github.com/murraco/node-jwt/actions/workflows/ci.yml)

A small REST API that registers users, signs them in and protects endpoints with [JSON Web Tokens](https://jwt.io/introduction). Signing in returns a signed access token and a single-use refresh token, so a client can stay signed in without keeping the password. Users live in MySQL, and request bodies and the list query are validated with Joi.

## Features

- Register with `POST /users` and sign in with `POST /auth`; passwords are hashed with bcrypt.
- Passwords need at least 8 characters, any characters are allowed, and at most 72 bytes in UTF-8 (bcrypt ignores what follows).
- Sign-in returns a JWT (HS256, valid for 2 hours by default) and a refresh token.
- Refresh tokens are single-use: every new JWT replaces the stored one.
- Any signed-in user can list and read users; only the owner can update or delete an account.
- Credentials are read from the request body only (JSON or form-encoded); a query-string login returns `400`.
- User objects never include the password hash or the refresh token.

## Stack

Node.js 24+, Express 5, Sequelize 6, MySQL 8, jsonwebtoken, express-jwt, bcrypt, Joi, Mocha and Supertest. Exact versions are in [`package.json`](package.json).

## Architecture

A request passes through the routes in `config/routes`, where express-jwt checks the token and Joi validates the input, then through a controller in `api/controllers`, which reads and writes users with the Sequelize model in `api/models`. Every error ends in the handler in `config/middleware`. The JWT is verified by signature and expiry and is never stored. The refresh token is a UUID kept in the `users` table; it is replaced whenever a JWT is issued, on sign-in or on refresh, and it does not expire on its own.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant D as MySQL

  C->>A: POST /auth with username and password
  A->>D: store a new refresh token
  A-->>C: JWT and refresh token

  C->>A: GET /users with Bearer JWT
  A-->>C: user list

  C->>A: POST /auth/refresh with username and refresh token
  A->>D: replace the refresh token
  A-->>C: new JWT and new refresh token
```

| Method | Path | Auth | Body | Answers |
|---|---|---|---|---|
| `GET` | `/api-status` | none | none | `200` |
| `POST` | `/users` | none | `username`, `password` | `201` and the user; `400`, `409` |
| `GET` | `/users` | Bearer | none | `200` and a list; `400`, `401` |
| `GET` | `/users/:userId` | Bearer | none | `200` and the user; `400`, `401`, `404` |
| `PUT` | `/users/:userId` | Bearer, owner only | `username` | `200` and the updated user; `400`, `401`, `403`, `404`, `409` |
| `DELETE` | `/users/:userId` | Bearer, owner only | none | `204`; `400`, `401`, `403`, `404` |
| `POST` | `/auth` | none | `username`, `password` | `201`, `token` and `refresh_token`; `400`, `401` |
| `POST` | `/auth/refresh` | none | `username`, `refresh_token` | `201`, `token` and `refresh_token`; `400`, `401` |

`GET /users` takes `limit` (1 to 100, default 50) and `offset` (0 or more, default 0) and lists users by `id`. A user is returned as `id`, `username`, `created_at` and `updated_at`. The token is checked before the user is looked up, so a request without one answers `401` even for an id that does not exist. Errors are JSON with an `error` field, plus `details` when validation fails; an unexpected failure answers `500` with a generic message and the cause goes to the log only.

## File structure

```text
node-jwt/
├── api/
│   ├── controllers/      # AuthController and UserController
│   └── models/           # User model
├── config/
│   ├── env/              # development, test and production settings
│   ├── middleware/       # JSON error handler
│   ├── routes/           # routes and Joi schemas
│   ├── express.js        # app setup
│   ├── load-env.js       # reads .env
│   └── sequelize.js      # database connection
├── test/                 # Mocha tests, run against MySQL
├── .github/              # CI workflow and Dependabot
├── .env.example          # template for local configuration
├── eslint.config.js
├── index.js              # entry point
└── package.json
```

## Quick start

Requirements: Node.js 24 or later and a MySQL 8 server. Docker is the quickest way to get one.

```bash
git clone https://github.com/murraco/node-jwt.git
cd node-jwt
npm ci
cp .env.example .env
```

Start MySQL and wait until it accepts connections:

```bash
docker run -d --name node-jwt-mysql -p 127.0.0.1:3306:3306 -e MYSQL_ROOT_PASSWORD=root -e MYSQL_DATABASE=jwt_dev mysql:8
until docker exec node-jwt-mysql mysqladmin ping -h 127.0.0.1 -uroot -proot --silent; do sleep 2; done
```

Run the server with `npm start`, or with `npm run dev` to restart on changes. `http://localhost:8000/api-status` should return `{"status":"ok"}`. Then register a user, sign in and call a protected endpoint:

```bash
curl -X POST http://localhost:8000/users -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin12345"}'
curl -X POST http://localhost:8000/auth -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"admin12345"}'
curl http://localhost:8000/users -H 'Authorization: Bearer <JWT>'
```

The sign-in response carries a `token` and a `refresh_token`. When the token expires, trade the refresh token for a new pair; the one you send stops working:

```bash
curl -X POST http://localhost:8000/auth/refresh -H 'Content-Type: application/json' \
  -d '{"username":"admin","refresh_token":"<REFRESH_TOKEN>"}'
```

## Configuration

`npm start` and `npm run dev` read `.env` when it exists; a variable that is already set in the environment wins. See [`.env.example`](.env.example).

| Environment variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `PORT` | `8000` | Port the server listens on |
| `JWT_SECRET` | none; required in production | Signing key for JWTs; development and test use a placeholder |
| `JWT_DURATION` | `2 hours` | Lifetime of a JWT |
| `DB_HOST` | `localhost` | MySQL host |
| `DB_PORT` | `3306` | MySQL port |
| `DB_NAME` | `jwt_dev` | Database name; `jwt_test` when `NODE_ENV=test`, `jwt` in production |
| `DB_USER` | `root`; required in production | MySQL user |
| `DB_PASSWORD` | `root`; required in production | MySQL password; an empty value in development and test means no password |
| `DB_SSL` | none | `true` connects to MySQL over TLS in production |
| `DB_SSL_CA` | none | Path to a PEM file with the CA to trust when `DB_SSL=true` |

In production the app refuses to start unless `JWT_SECRET`, `DB_USER` and `DB_PASSWORD` are set. Generate a signing key with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

MySQL 8's default authentication needs TLS (or a cached login) for the first password login over TCP, so set `DB_SSL=true` to connect over TLS with certificate verification, and `DB_SSL_CA` when the server uses a self-signed certificate, such as the `ca.pem` that MySQL generates. Without `DB_SSL`, production connects without TLS.

## Testing

The suite runs against a real MySQL and recreates the `users` table of `jwt_test` on every run, so never point it at a database you care about. It does not read `.env`.

```bash
docker exec node-jwt-mysql mysql -uroot -proot -e 'CREATE DATABASE IF NOT EXISTS jwt_test'
npm test
npm run lint
```

CI runs lint and the tests on Node 24 and 26 against MySQL 8 on every push and pull request to `main`.

## Contribution

- Report issues
- Open a pull request with improvements
- Spread the word

## License

Released under the [MIT License](LICENSE).

## Support

Questions or problems? [Open an issue](https://github.com/murraco/node-jwt/issues).
