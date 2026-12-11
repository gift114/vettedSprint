const db = require('../../config/database');

const publicFields = [
  'id',
  'full_name',
  'email',
  'role',
  'is_active',
  'email_verified_at',
  'created_at',
  'updated_at',
  'last_login_at',
];

async function createUser(data, connection = db) {
  const [user] = await connection('users').insert(data).returning(publicFields);

  return user;
}

async function findByEmail(email) {
  return db('users').where({ email }).first();
}

async function findById(id) {
  return db('users').select(publicFields).where({ id }).first();
}

async function updateLastLogin(id, tokenVersion) {
  return db('users')
    .where({ id, is_active: true, token_version: tokenVersion })
    .update({
      last_login_at: db.fn.now(),
      updated_at: db.fn.now(),
    });
}

async function findAuthenticationState(id) {
  return db('users')
    .select([...publicFields, 'token_version'])
    .where({ id })
    .first();
}

module.exports = {
  findAuthenticationState,
  createUser,
  findByEmail,
  findById,
  updateLastLogin,
};
