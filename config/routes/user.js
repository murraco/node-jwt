const express = require('express');
const { expressjwt } = require('express-jwt');
const { validate } = require('express-validation');

const config = require('../env');
const userCtrl = require('../../api/controllers/UserController');
const userValidation = require('./validation/user');

const router = express.Router();
const secret = config.jwt.jwtSecret;
const algorithms = ['HS256'];

const requireJWT = expressjwt({ secret, algorithms });

router
  .route('/')
  .get(requireJWT, validate(userValidation.list, { keyByField: true }), userCtrl.list)
  .post(validate(userValidation.create, { keyByField: true }), userCtrl.create);

router
  .route('/:userId')
  .all(requireJWT, userCtrl.load)
  .get(userCtrl.get)
  .put(
    validate(userValidation.update, { keyByField: true }),
    userCtrl.requireOwnership,
    userCtrl.update,
  )
  .delete(userCtrl.requireOwnership, userCtrl.remove);

module.exports = router;
