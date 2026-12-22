const Joi = require('joi');

const { username, password } = require('./fields');

module.exports = {

  // Both values reach LIMIT and OFFSET, which MySQL rejects when negative or fractional.
  list: {
    query: Joi.object({
      limit: Joi.number().integer().min(1).max(100),
      offset: Joi.number().integer().min(0),
    }).unknown(true),
  },

  create: {
    body: Joi.object({
      username,
      password,
    }),
  },

  // Only username may change. Joi rejects unknown keys, and the controller whitelist repeats
  // the check on purpose.
  update: {
    body: Joi.object({
      username,
    }),
  },

};
