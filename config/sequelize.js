const Sequelize = require('sequelize');

const config = require('./env');

// Set up the config
const sequelize = new Sequelize(
  config.mysql.database,
  config.mysql.username,
  config.mysql.password,
  {
    host: config.mysql.host,
    port: config.mysql.port,
    dialect: 'mysql',
    dialectOptions: config.mysql.dialectOptions,
    logging: false, // Disable logging
  },
);

module.exports = { sequelize, Sequelize };
