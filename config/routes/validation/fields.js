const Joi = require('joi');

const MIN_PASSWORD_CHARACTERS = 8;
// bcrypt ignores everything after the first 72 bytes, so a longer password would be
// accepted but only partly checked.
const MAX_PASSWORD_BYTES = 72;

// Wider than alphanum(): usernames may contain spaces, dots and hyphens.
const username = Joi.string().pattern(/^[\w .-]{3,30}$/).required();

// NIST SP 800-63B 5.1.1.2: a minimum length and no composition rules. Characters are counted
// as Unicode code points, not UTF-16 units.
const password = Joi.string()
  .required()
  .custom((value, helpers) => {
    if ([...value].length < MIN_PASSWORD_CHARACTERS) {
      return helpers.error('password.min');
    }

    if (Buffer.byteLength(value, 'utf8') > MAX_PASSWORD_BYTES) {
      return helpers.error('password.max');
    }

    return value;
  })
  .messages({
    'password.min': `{{#label}} must be at least ${MIN_PASSWORD_CHARACTERS} characters long`,
    'password.max': `{{#label}} must be at most ${MAX_PASSWORD_BYTES} bytes long in UTF-8`,
  });

module.exports = { username, password };
