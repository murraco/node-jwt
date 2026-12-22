const bcrypt = require('bcrypt');
const { v1: uuidv1 } = require('uuid');

const { sequelize, Sequelize } = require('../../config/sequelize');

const User = sequelize.define('User', {
  id: {
    type: Sequelize.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  username: {
    type: Sequelize.STRING,
    allowNull: false,
    unique: {
      args: true,
      msg: 'Username already exists',
    },
  },
  password: {
    type: Sequelize.STRING,
    allowNull: false,
  },
  refresh_token: {
    type: Sequelize.UUID,
    allowNull: false,
    unique: {
      args: true,
      msg: 'Odds are really against you',
    },
    // A generator, evaluated per row: calling uuidv1() here would fix one value at load time.
    defaultValue: Sequelize.UUIDV1,
  },
}, { underscored: true });

User.beforeCreate((user) => {
  const hash = bcrypt.hashSync(user.password, 10);
  user.password = hash;
  user.refresh_token = uuidv1();
});

User.prototype.comparePassword = function (somePassword) {
  return bcrypt.compareSync(somePassword, this.password);
};

// MySQL DATETIME keeps whole seconds, so the API reports whole seconds too: a value read
// back later is then identical to the one sent when the row was written.
const wholeSeconds = (date) => new Date(Math.floor(date.getTime() / 1000) * 1000);

// The only fields the API sends back: never add password or refresh_token. Sequelize names
// the timestamps createdAt and updatedAt even with `underscored`.
User.prototype.toPublicJSON = function () {
  return {
    id: this.id,
    username: this.username,
    created_at: wholeSeconds(this.createdAt),
    updated_at: wholeSeconds(this.updatedAt),
  };
};

module.exports = User;
