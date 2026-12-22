const Joi = require('joi');

const { username, password } = require('./fields');

module.exports = {

  authenticate: {
    body: Joi.object({
      username,
      password,
    }).required(),
  },

  refreshJWT: {
    body: Joi.object({
      username,
      refresh_token: Joi.string().guid({ version: 'uuidv1' }).required(),
    }).required(),
  },

};
