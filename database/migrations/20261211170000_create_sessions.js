exports.up = async function (knex) {
  await knex.schema.createTable('sessions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('user_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');

    table.string('refresh_token_hash', 64).notNullable().unique();

    table.integer('token_version').notNullable();

    table
      .timestamp('expires_at', {
        useTz: true,
      })
      .notNullable();

    table
      .timestamp('revoked_at', {
        useTz: true,
      })
      .nullable();

    table
      .timestamp('last_used_at', {
        useTz: true,
      })
      .nullable();

    table.timestamps(true, true);

    table.index(['user_id', 'revoked_at']);
    table.index('expires_at');
    table.check('token_version >= 0');
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTable('sessions');
};
