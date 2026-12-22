process.env.NODE_ENV = 'test';

const request = require('supertest');
const { assert } = require('chai');
const jwt = require('jsonwebtoken');

const config = require('../config/env');
const app = require('../config/express');
const User = require('../api/models/User');

describe('Timestamps', () => {
  const tokenFor = (id) => jwt.sign({ id }, config.jwt.jwtSecret, {
    expiresIn: config.jwt.jwtDuration,
  });

  const read = async (id) => {
    const res = await request(app)
      .get(`/users/${id}`)
      .set('Authorization', `Bearer ${tokenFor(id)}`)
      .expect(200);

    return res.body;
  };

  before(async () => {
    await User.sync({ force: true });
  });

  it('shows the same values in the registration answer and in a later read', async () => {
    const created = await request(app)
      .post('/users')
      .send({ username: 'Marge', password: 'sunrise42' })
      .expect(201);

    assert.deepEqual(created.body, await read(created.body.id));
  });

  it('shows the same values in the update answer and in a later read', async () => {
    const user = await User.create({ username: 'Lisa', password: 'sunrise42' });

    const updated = await request(app)
      .put(`/users/${user.id}`)
      .set('Authorization', `Bearer ${tokenFor(user.id)}`)
      .send({ username: 'Lisa S' })
      .expect(200);

    assert.deepEqual(updated.body, await read(user.id));
  });

  it('lists the same values as a single read', async () => {
    const user = await User.create({ username: 'Bart', password: 'sunrise42' });

    const list = await request(app)
      .get('/users')
      .set('Authorization', `Bearer ${tokenFor(user.id)}`)
      .expect(200);

    assert.deepEqual(list.body.find((item) => item.id === user.id), await read(user.id));
  });
});
