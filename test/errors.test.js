process.env.NODE_ENV = 'test';

const request = require('supertest');
const { assert } = require('chai');
const jwt = require('jsonwebtoken');

const config = require('../config/env');
const app = require('../config/express');
const errorHandler = require('../config/middleware/errorHandler');
const User = require('../api/models/User');

function fakeResponse({ headersSent = false } = {}) {
  return {
    headersSent,
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

describe('Error handling', () => {
  const token = jwt.sign({ id: 1 }, config.jwt.jwtSecret, { expiresIn: config.jwt.jwtDuration });
  const { findAll } = User;
  const { error } = console;
  let logged;

  beforeEach(() => {
    logged = [];
    console.error = (...args) => logged.push(args);
  });

  afterEach(() => {
    User.findAll = findAll;
    console.error = error;
  });

  it('answers an unexpected failure with a generic 500 and logs the cause', async () => {
    User.findAll = async () => {
      throw new Error("Access denied for user 'root'@'10.0.0.5' to database 'jwt'");
    };

    const res = await request(app)
      .get('/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(500);

    assert.deepEqual(res.body, { error: 'Internal server error' });
    assert.lengthOf(logged, 1);
    assert.isString(logged[0][0]);
    assert.include(logged[0][0], 'Access denied');
  });

  it('does not log the SQL parameters an error carries', async () => {
    User.findAll = async () => {
      const e = new Error('Table jwt.users does not exist');
      e.sql = 'INSERT INTO `users` (`username`,`password`) VALUES (?,?)';
      e.parameters = ['leakyname', '$2b$10$abcdefghijklmnopqrstuv', '2e4d6b1c-0000-1000-8000-0000'];
      throw e;
    };

    await request(app)
      .get('/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(500);

    const output = JSON.stringify(logged);
    assert.include(output, 'does not exist');
    assert.notInclude(output, 'leakyname');
    assert.notInclude(output, '$2b$10$');
    assert.notInclude(output, '2e4d6b1c');
  });

  it('logs the text of a value that is not an Error', () => {
    const res = fakeResponse();

    errorHandler('plain failure', {}, res, () => {});

    assert.equal(res.statusCode, 500);
    assert.deepEqual(logged, [['plain failure']]);
  });

  it('answers 500 when the status is not a client error status', () => {
    const notFound = fakeResponse();
    errorHandler(Object.assign(new Error('bad gateway'), { status: 502 }), {}, notFound, () => {});
    assert.equal(notFound.statusCode, 500);

    const fractional = fakeResponse();
    errorHandler(Object.assign(new Error('odd'), { status: 450.5 }), {}, fractional, () => {});
    assert.equal(fractional.statusCode, 500);
    assert.deepEqual(fractional.body, { error: 'Internal server error' });
  });

  it('answers a malformed JSON body with 400, not 500', async () => {
    const res = await request(app)
      .post('/auth')
      .set('Content-Type', 'application/json')
      .send('{"username": ')
      .expect(400);

    assert.deepEqual(res.body, { error: 'Bad Request' });
    assert.lengthOf(logged, 0);
  });

  it('reads the status from statusCode when status is missing', () => {
    const res = fakeResponse();

    errorHandler(Object.assign(new Error('gone'), { statusCode: 410 }), {}, res, () => {});

    assert.equal(res.statusCode, 410);
    assert.deepEqual(res.body, { error: 'Gone' });
  });

  it('answers a schema violation with 400 and the details', async () => {
    const res = await request(app)
      .post('/users')
      .send({ username: 'no' })
      .expect(400);

    assert.equal(res.body.error, 'Validation failed');
    assert.property(res.body, 'details');
  });

  it('answers a missing or invalid token with 401', async () => {
    const missing = await request(app).get('/users').expect(401);
    assert.deepEqual(missing.body, { error: 'Invalid or missing token' });

    const invalid = await request(app)
      .get('/users')
      .set('Authorization', 'Bearer not-a-token')
      .expect(401);
    assert.deepEqual(invalid.body, { error: 'Invalid or missing token' });
  });

  it('answers a route parameter that does not decode with 400', async () => {
    const res = await request(app).get('/users/%E0%A4%A').expect(400);

    assert.deepEqual(res.body, { error: 'Bad Request' });
    assert.lengthOf(logged, 0);
  });

  it('answers a path with no route parameter that does not decode with 400', async () => {
    const res = await request(app).get('/%E0%A4%A').expect(400);

    assert.deepEqual(res.body, { error: 'Bad Request' });
    assert.lengthOf(logged, 0);
  });

  it('answers an unknown route with a JSON 404', async () => {
    const res = await request(app).get('/no-such-route').expect(404);

    assert.deepEqual(res.body, { error: 'Not Found' });
    assert.lengthOf(logged, 0);
  });

  it('hands the error to Express when the response has already started', () => {
    const failure = new Error('late failure');
    const res = fakeResponse({ headersSent: true });
    let received;

    errorHandler(failure, {}, res, (e) => { received = e; });

    assert.strictEqual(received, failure);
    assert.isNull(res.statusCode);
  });
});
