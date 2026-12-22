const { UniqueConstraintError } = require('sequelize');

const User = require('../models/User');

// Fields a client is allowed to change on an existing user. Anything else in the body is
// ignored. Passing req.body straight to update() let a caller set their own password
// hash, id, or refresh_token -- a full account takeover primitive.
const UPDATABLE_FIELDS = ['username'];

function pick(source, fields) {
  return fields.reduce((acc, field) => {
    if (Object.prototype.hasOwnProperty.call(source, field)) {
      acc[field] = source[field];
    }
    return acc;
  }, {});
}

// The username column is unique, so a taken name comes back from the database as a
// constraint error. That also covers two requests racing for the same name.
function respondIfUsernameTaken(e, res) {
  if (e instanceof UniqueConstraintError && e.errors.some((item) => item.path === 'username')) {
    return res.status(409).json({ error: 'Username already exists' });
  }

  throw e;
}

async function load(req, res, next) {
  const userId = Number(req.params.userId);

  // :userId reaches the DB layer directly, so reject anything that is not a positive
  // integer before Sequelize tries to coerce it.
  if (!Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  const user = await User.findByPk(userId);

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  req.dbUser = user;
  return next();
}

// Any route that mutates a user must sit behind this. express-jwt 8 puts the verified
// payload on req.auth (it was req.user up to express-jwt 6), so reading req.user here
// would silently yield undefined and let the check pass for everyone.
function requireOwnership(req, res, next) {
  if (!req.auth || req.auth.id !== req.dbUser.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  return next();
}

function get(req, res) {
  return res.status(200).json(req.dbUser.toPublicJSON());
}

async function create(req, res) {
  try {
    const newUser = await User.create({
      username: req.body.username,
      password: req.body.password,
    });

    // create() ignores the `attributes` option, so toPublicJSON keeps the bcrypt hash and
    // refresh_token out of the response.
    return res.status(201).json(newUser.toPublicJSON());
  } catch (e) {
    return respondIfUsernameTaken(e, res);
  }
}

async function update(req, res) {
  try {
    await req.dbUser.update(pick(req.body, UPDATABLE_FIELDS));
    return res.status(200).json(req.dbUser.toPublicJSON());
  } catch (e) {
    return respondIfUsernameTaken(e, res);
  }
}

async function list(req, res) {
  const { offset = 0, limit = 50 } = req.query;

  const users = await User.findAll({
    offset: Number(offset),
    limit: Number(limit),
    order: [['id', 'ASC']],
    attributes: { exclude: ['password', 'refresh_token'] },
  });

  return res.status(200).json(users.map((user) => user.toPublicJSON()));
}

async function remove(req, res) {
  await req.dbUser.destroy();
  res.sendStatus(204);
}

module.exports = {
  load, requireOwnership, get, create, update, list, remove,
};
