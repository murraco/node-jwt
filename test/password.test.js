process.env.NODE_ENV = 'test';

const request = require('supertest');
const { assert } = require('chai');

const app = require('../config/express');
const User = require('../api/models/User');

describe('Password rule', () => {
  let count = 0;

  const register = (password) => {
    count += 1;
    return request(app).post('/users').send({ username: `pw-user-${count}`, password });
  };

  before(async () => {
    await User.sync({ force: true });
  });

  describe('on registration', () => {
    it('accepts exactly 8 characters', async () => {
      await register('abcdefgh').expect(201);
    });

    it('rejects 7 characters with 400 and says why', async () => {
      const res = await register('abcdefg').expect(400);

      assert.equal(res.body.error, 'Validation failed');
      assert.include(res.body.details[0].password, 'at least 8 characters');
    });

    it('allows spaces, symbols and no mix of character classes', async () => {
      await register('correct horse battery staple').expect(201);
      await register('        ').expect(201);
      await register('!"#$%&\'()*+').expect(201);
    });

    it('counts characters, not UTF-16 units', async () => {
      await register('😀'.repeat(8)).expect(201);
      await register('😀'.repeat(4)).expect(400);
    });

    it('accepts 72 bytes and rejects 73', async () => {
      await register('a'.repeat(72)).expect(201);

      const res = await register('a'.repeat(73)).expect(400);
      assert.include(res.body.details[0].password, 'at most 72 bytes');
    });

    it('counts bytes, not characters, for the upper limit', async () => {
      await register('é'.repeat(36)).expect(201);
      await register('é'.repeat(37)).expect(400);
    });

    it('rejects an empty password and a missing one', async () => {
      await register('').expect(400);
      await request(app).post('/users').send({ username: 'no-password' }).expect(400);
    });
  });

  describe('on sign-in', () => {
    it('signs in with a password that follows the rule', async () => {
      await request(app)
        .post('/users')
        .send({ username: 'signs-in', password: 'é'.repeat(36) })
        .expect(201);

      await request(app)
        .post('/auth')
        .send({ username: 'signs-in', password: 'é'.repeat(36) })
        .expect(201);
    });

    it('answers 400 for a password that breaks the rule', async () => {
      await request(app)
        .post('/auth')
        .send({ username: 'signs-in', password: 'short' })
        .expect(400);

      await request(app)
        .post('/auth')
        .send({ username: 'signs-in', password: 'a'.repeat(73) })
        .expect(400);
    });
  });
});
