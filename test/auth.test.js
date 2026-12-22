process.env.NODE_ENV = 'test';

const request = require('supertest');
const { assert } = require('chai');

const app = require('../config/express');
const User = require('../api/models/User');

describe('Auth', () => {
  let refreshToken = '';

  before(async () => {
    await User.sync({ force: true });
    await User.create({
      username: 'Alf',
      password: 'sunrise-42',
    });
  });

  describe('POST /auth', () => {
    it('authenticates a user from the request body', async () => {
      const res = await request(app)
        .post('/auth')
        .send({ username: 'Alf', password: 'sunrise-42' })
        .expect(201);

      assert.isString(res.body.token);
      assert.isString(res.body.refresh_token);
      refreshToken = res.body.refresh_token;
    });

    it('rejects a wrong password with 401', async () => {
      await request(app)
        .post('/auth')
        .send({ username: 'Alf', password: 'wrong-pass-1' })
        .expect(401);
    });

    // Query strings end up in access logs, so credentials are read from the body only.
    it('rejects credentials in the query string with 400', async () => {
      await request(app)
        .post('/auth?username=Alf&password=sunrise-42')
        .expect(400);
    });

    it('rejects a body missing the password with 400', async () => {
      await request(app)
        .post('/auth')
        .send({ username: 'Alf' })
        .expect(400);
    });
  });

  describe('POST /auth/refresh', () => {
    it('exchanges a refresh_token for a new jwt', async () => {
      const res = await request(app)
        .post('/auth/refresh')
        .send({ username: 'Alf', refresh_token: refreshToken })
        .expect(201);

      assert.isString(res.body.token);
      assert.notEqual(res.body.refresh_token, refreshToken, 'refresh_token should rotate');
    });

    it('rejects a stale refresh_token with 401', async () => {
      await request(app)
        .post('/auth/refresh')
        .send({ username: 'Alf', refresh_token: refreshToken })
        .expect(401);
    });
  });

  describe('form-encoded bodies', () => {
    it('accepts credentials sent as a form', async () => {
      const res = await request(app)
        .post('/auth')
        .type('form')
        .send({ username: 'Alf', password: 'sunrise-42' })
        .expect(201);

      assert.isString(res.body.token);
    });
  });
});
