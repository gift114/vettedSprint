exports.up = async function (knex) {
  await knex.schema.createTable('users', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table.string('full_name', 150).notNullable();
    table.string('email', 254).notNullable().unique();
    table.string('password_hash', 255).notNullable();

    table.string('role', 30).notNullable().defaultTo('candidate');
    table.boolean('is_active').notNullable().defaultTo(true);

    table.timestamp('last_login_at', { useTz: true }).nullable();

    table.timestamps(true, true);

    table.index(['role', 'is_active']);
  });

  await knex.raw(`
    ALTER TABLE users
    ADD CONSTRAINT users_valid_role
    CHECK (role IN ('candidate', 'assessor', 'admin')),

    ADD CONSTRAINT users_normalized_email
    CHECK (email = LOWER(TRIM(email))),

    ADD CONSTRAINT users_valid_name
    CHECK (LENGTH(TRIM(full_name)) >= 2);
  `);
};

exports.down = async function (knex) {
  await knex.schema.dropTable('users');
};
