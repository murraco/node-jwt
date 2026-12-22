process.env.NODE_ENV = 'test';

const request = require('supertest');
const { assert } = require('chai');
const jwt = require('jsonwebtoken');

const config = require('../config/env');
const app = require('../config/express');
const User = require('../api/models/User');

const tokenFor = (id) => jwt.sign({ id }, config.jwt.jwtSecret, {
  expiresIn: config.jwt.jwtDuration,
});

describe('User', () => {
  let vader;
  let alf;
  let vaderToken;
  let alfToken;

  before(async () => {
    await User.sync({ force: true });
    vader = await User.create({ username: 'Darth Vader', password: 'sunrise-42' });
    alf = await User.create({ username: 'Alf', password: 'sunrise-42' });
    vaderToken = tokenFor(vader.id);
    alfToken = tokenFor(alf.id);
  });

  describe('GET /users', () => {
    it('lists users for an authenticated caller', async () => {
      const res = await request(app)
        .get('/users')
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(200);

      assert.typeOf(res.body, 'array');
      assert.equal(res.body.length, 2);
      assert.hasAllKeys(res.body[0], ['id', 'username', 'created_at', 'updated_at']);
    });

    it('pages the list with limit and offset', async () => {
      const limited = await request(app)
        .get('/users?limit=1')
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(200);
      assert.lengthOf(limited.body, 1);

      const skipped = await request(app)
        .get('/users?offset=1')
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(200);
      assert.lengthOf(skipped.body, 1);

      const past = await request(app)
        .get('/users?offset=2&limit=100')
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(200);
      assert.lengthOf(past.body, 0);
    });

    it('lists users in id order so that pages do not overlap', async () => {
      const first = await request(app)
        .get('/users?limit=1&offset=0')
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(200);
      const second = await request(app)
        .get('/users?limit=1&offset=1')
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(200);

      assert.deepEqual([first.body[0].id, second.body[0].id], [vader.id, alf.id]);
    });

    ['limit=-1', 'limit=0', 'limit=101', 'limit=1.5', 'limit=abc', 'limit=', 'limit=1&limit=2',
      'offset=-5', 'offset=1.5', 'offset=abc'].forEach((query) => {
      it(`rejects ?${query} with 400`, async () => {
        const res = await request(app)
          .get(`/users?${query}`)
          .set('Authorization', `Bearer ${vaderToken}`)
          .expect(400);

        assert.equal(res.body.error, 'Validation failed');
      });
    });

    it('checks the token before the query', async () => {
      await request(app).get('/users?limit=-1').expect(401);
    });

    it('rejects an unauthenticated caller with 401', async () => {
      await request(app).get('/users').expect(401);
    });

    // The old committed secret must be worthless now that it comes from the environment.
    it('rejects a token forged with the old hardcoded secret', async () => {
      const forged = jwt.sign({ id: vader.id }, '$eCrEt', { expiresIn: '2 hours' });

      await request(app)
        .get('/users')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });
  });

  describe('POST /users', () => {
    it('creates a user from the request body', async () => {
      const res = await request(app)
        .post('/users')
        .send({ username: 'Homer J. Simpson', password: 'sunrise-42' })
        .expect(201);

      assert.equal(res.body.username, 'Homer J. Simpson');
      assert.hasAllKeys(res.body, ['id', 'username', 'created_at', 'updated_at']);
    });

    it('never returns the password hash or refresh_token', async () => {
      const res = await request(app)
        .post('/users')
        .send({ username: 'Ned Flanders', password: 'sunrise-42' })
        .expect(201);

      assert.notProperty(res.body, 'password');
      assert.notProperty(res.body, 'refresh_token');
    });

    it('rejects a username that is already taken with 409', async () => {
      const res = await request(app)
        .post('/users')
        .send({ username: 'Homer J. Simpson', password: 'sunrise-42' })
        .expect(409);

      assert.deepEqual(res.body, { error: 'Username already exists' });
    });

    it('rejects a username that violates the schema', async () => {
      await request(app)
        .post('/users')
        .send({ username: 'no', password: 'sunrise-42' })
        .expect(400);
    });
  });

  describe('GET /users/:userId', () => {
    it('retrieves a single user', async () => {
      const res = await request(app)
        .get(`/users/${alf.id}`)
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(200);

      assert.equal(res.body.username, 'Alf');
      assert.hasAllKeys(res.body, ['id', 'username', 'created_at', 'updated_at']);
    });

    it('rejects a non-numeric id with 400', async () => {
      await request(app)
        .get('/users/not-an-id')
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(400);
    });

    ['1e2', '0x10', '0'].forEach((id) => {
      it(`rejects ${id} as an id with 400`, async () => {
        await request(app)
          .get(`/users/${id}`)
          .set('Authorization', `Bearer ${vaderToken}`)
          .expect(400);
      });
    });

    it('returns 404 for an unknown id', async () => {
      await request(app)
        .get('/users/99999')
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(404);
    });

    it('checks the token before looking the user up', async () => {
      await request(app).get('/users/99999').expect(401);
      await request(app).get('/users/not-an-id').expect(401);
      await request(app).get(`/users/${alf.id}`).expect(401);
    });
  });

  describe('PUT /users/:userId', () => {
    it('lets a user update their own username and returns the updated user', async () => {
      const res = await request(app)
        .put(`/users/${alf.id}`)
        .set('Authorization', `Bearer ${alfToken}`)
        .send({ username: 'Alf The Alien' })
        .expect(200);

      assert.equal(res.body.id, alf.id);
      assert.equal(res.body.username, 'Alf The Alien');
      assert.hasAllKeys(res.body, ['id', 'username', 'created_at', 'updated_at']);

      await alf.reload();
      assert.equal(alf.username, 'Alf The Alien');
    });

    it('refuses to rename a user to a username that is taken with 409', async () => {
      await request(app)
        .put(`/users/${alf.id}`)
        .set('Authorization', `Bearer ${alfToken}`)
        .send({ username: 'Darth Vader' })
        .expect(409);

      await alf.reload();
      assert.equal(alf.username, 'Alf The Alien');
    });

    // IDOR: load() resolves any :userId, so without an ownership guard Vader's token
    // was enough to rewrite Alf's account.
    it("refuses to update another user's account with 403", async () => {
      await request(app)
        .put(`/users/${alf.id}`)
        .set('Authorization', `Bearer ${vaderToken}`)
        .send({ username: 'Pwned' })
        .expect(403);

      await alf.reload();
      assert.equal(alf.username, 'Alf The Alien');
    });

    // Mass assignment: req.dbUser.update(req.body) accepted any column at all.
    it('refuses a body carrying a password and leaves the password unchanged', async () => {
      await request(app)
        .put(`/users/${alf.id}`)
        .set('Authorization', `Bearer ${alfToken}`)
        .send({ username: 'Alf The Alien', password: 'evil-pass-99' })
        .expect(400);

      await request(app)
        .post('/auth')
        .send({ username: 'Alf The Alien', password: 'sunrise-42' })
        .expect(201);
    });

    it('checks the token before looking the user up', async () => {
      await request(app).put('/users/99999').send({ username: 'Ghost' }).expect(401);
      await request(app).put(`/users/${alf.id}`).send({ username: 'Ghost' }).expect(401);
    });

    it('returns 404 for an unknown id', async () => {
      await request(app)
        .put('/users/99999')
        .set('Authorization', `Bearer ${alfToken}`)
        .send({ username: 'Ghost' })
        .expect(404);
    });

    it('refuses a body carrying a refresh_token', async () => {
      await request(app)
        .put(`/users/${alf.id}`)
        .set('Authorization', `Bearer ${alfToken}`)
        .send({ username: 'Alf The Alien', refresh_token: 'attacker-chosen' })
        .expect(400);
    });
  });

  describe('DELETE /users/:userId', () => {
    it("refuses to delete another user's account with 403", async () => {
      await request(app)
        .delete(`/users/${alf.id}`)
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(403);

      assert.isNotNull(await User.findByPk(alf.id));
    });

    it('checks the token before looking the user up', async () => {
      await request(app).delete('/users/99999').expect(401);
      await request(app).delete(`/users/${alf.id}`).expect(401);

      assert.isNotNull(await User.findByPk(alf.id));
    });

    it('returns 404 for an unknown id', async () => {
      await request(app)
        .delete('/users/99999')
        .set('Authorization', `Bearer ${alfToken}`)
        .expect(404);
    });

    it('lets a user delete their own account', async () => {
      await request(app)
        .delete(`/users/${vader.id}`)
        .set('Authorization', `Bearer ${vaderToken}`)
        .expect(204);

      assert.isNull(await User.findByPk(vader.id));
    });
  });
});
