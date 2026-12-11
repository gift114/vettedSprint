exports.up = async function (knex) {
  await knex.schema.alterTable('users', (table) => {
    table.integer('token_version').notNullable().defaultTo(0);
    table
      .timestamp('password_changed_at', {
        useTz: true,
      })
      .nullable();
  });

  await knex.schema.createTable('password_resets', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('user_id')
      .notNullable()
      .unique()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');

    table.string('code_hash', 64).notNullable();

    table
      .timestamp('expires_at', {
        useTz: true,
      })
      .notNullable();

    table
      .timestamp('last_sent_at', {
        useTz: true,
      })
      .notNullable();

    table.integer('attempts').notNullable().defaultTo(0);

    table
      .timestamp('consumed_at', {
        useTz: true,
      })
      .nullable();

    table.timestamps(true, true);

    table.index('expires_at');

    table.check('attempts >= 0 AND attempts <= 5');
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTable('password_resets');

  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('token_version');
    table.dropColumn('password_changed_at');
  });
};
