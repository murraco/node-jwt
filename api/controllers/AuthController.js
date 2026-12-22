const jwt = require('jsonwebtoken');
const { v1: uuidv1 } = require('uuid');

const config = require('../../config/env');
const User = require('../models/User');

// Credentials arrive in the request body, never the query string. Query strings are
// written to access logs, browser history and proxy logs in plaintext.
async function authenticate(req, res, next) {
  const user = await User.findOne({
    where: {
      username: req.body.username,
    },
  });

  if (user && user.comparePassword(req.body.password)) {
    req.dbUser = user;
    return next();
  }

  return res.status(401).json({ error: 'Wrong username or password' });
}

async function generateJWT(req, res, next) {
  if (!req.dbUser) {
    return next();
  }

  const jwtPayload = { id: req.dbUser.id };
  const { jwtSecret } = config.jwt;
  const jwtData = { expiresIn: config.jwt.jwtDuration };

  req.token = jwt.sign(jwtPayload, jwtSecret, jwtData);
  // Rotating the refresh token on every JWT makes each one single-use.
  await req.dbUser.update({ refresh_token: uuidv1() });

  return next();
}

async function refreshJWT(req, res, next) {
  const user = await User.findOne({
    where: {
      username: req.body.username,
      refresh_token: req.body.refresh_token,
    },
  });

  if (!user) {
    return res.status(401).json({ error: 'Invalid username or refresh_token' });
  }

  req.dbUser = user;
  return next();
}

function returnJWT(req, res) {
  if (req.dbUser && req.token) {
    res.status(201).json({ token: req.token, refresh_token: req.dbUser.refresh_token });
  } else {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

module.exports = {
  authenticate, generateJWT, refreshJWT, returnJWT,
};
