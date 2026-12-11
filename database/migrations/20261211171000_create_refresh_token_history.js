exports.up = async function (knex) {
  await knex.schema.createTable('refresh_token_history', (table) => {
    table.string('token_hash', 64).primary();

    table
      .uuid('session_id')
      .notNullable()
      .references('id')
      .inTable('sessions')
      .onDelete('CASCADE');

    table
      .timestamp('used_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());

    table.index('session_id');
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTable('refresh_token_history');
};
