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

  it('hands the error to Express when the response has already started', () => {
    const failure = new Error('late failure');
    const res = fakeResponse({ headersSent: true });
    let received;

    errorHandler(failure, {}, res, (e) => { received = e; });

    assert.strictEqual(received, failure);
    assert.isNull(res.statusCode);
  });
});
