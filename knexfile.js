const path = require('node:path');
const config = require('./src/config/env');

module.exports = {
  client: 'pg',

  connection: {
    host: config.database.host,
    port: config.database.port,
    database: config.database.name,
    user: config.database.user,
    password: config.database.password,

    ssl: config.database.ssl ? { rejectUnauthorized: true } : false,
  },

  pool: {
    min: 0,
    max: 10,
  },

  acquireConnectionTimeout: 10000,

  migrations: {
    directory: path.join(__dirname, 'database/migrations'),
    tableName: 'knex_migrations',
    extension: 'js',
  },

  seeds: {
    directory: path.join(__dirname, 'database/seeds'),
  },
};
