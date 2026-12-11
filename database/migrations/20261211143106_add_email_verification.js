exports.up = async function (knex) {
  await knex.schema.alterTable('users', (table) => {
    table
      .timestamp('email_verified_at', {
        useTz: true,
      })
      .nullable();
  });

  await knex.schema.createTable('email_verifications', (table) => {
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

    table.index(['expires_at']);
  });

  await knex.raw(`
    ALTER TABLE email_verifications
    ADD CONSTRAINT email_verifications_valid_attempts
    CHECK (attempts >= 0 AND attempts <= 5);
  `);
};

exports.down = async function (knex) {
  await knex.schema.dropTable('email_verifications');

  await knex.schema.alterTable('users', (table) => {
    table.dropColumn('email_verified_at');
  });
};
