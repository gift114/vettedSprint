exports.up = async function (knex) {
  await knex.schema.createTable('tasks', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table.timestamps(true, true);
  });

  await knex.schema.createTable('task_versions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('task_id')
      .notNullable()
      .references('id')
      .inTable('tasks')
      .onDelete('RESTRICT');

    table.integer('version_number').notNullable();
    table.string('title', 255).notNullable();
    table.text('description').notNullable();
    table.text('instructions').notNullable();

    table.string('status', 20).notNullable().defaultTo('draft');

    table.timestamp('published_at', { useTz: true }).nullable();

    table.timestamps(true, true);

    table.unique(['task_id', 'version_number']);
    table.index(['status']);
  });

  await knex.schema.createTable('rubrics', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('task_version_id')
      .notNullable()
      .unique()
      .references('id')
      .inTable('task_versions')
      .onDelete('RESTRICT');

    table.string('title', 255).notNullable();
    table.text('description').nullable();

    table.timestamps(true, true);
  });

  await knex.schema.createTable('rubric_criteria', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('rubric_id')
      .notNullable()
      .references('id')
      .inTable('rubrics')
      .onDelete('RESTRICT');

    table.string('name', 255).notNullable();
    table.text('description').notNullable();

    table.decimal('weight', 5, 2).notNullable();
    table.integer('max_score').notNullable();
    table.integer('position').notNullable();

    table.timestamps(true, true);

    table.unique(['rubric_id', 'position']);
  });

  await knex.raw(`
    ALTER TABLE task_versions
    ADD CONSTRAINT task_versions_positive_version
    CHECK (version_number > 0),

    ADD CONSTRAINT task_versions_valid_status
    CHECK (status IN ('draft', 'published')),

    ADD CONSTRAINT task_versions_publication_consistency
    CHECK (
      (status = 'draft' AND published_at IS NULL)
      OR
      (status = 'published' AND published_at IS NOT NULL)
    );
  `);

  await knex.raw(`
    ALTER TABLE rubric_criteria
    ADD CONSTRAINT rubric_criteria_valid_weight
    CHECK (weight > 0 AND weight <= 100),

    ADD CONSTRAINT rubric_criteria_positive_score
    CHECK (max_score > 0),

    ADD CONSTRAINT rubric_criteria_positive_position
    CHECK (position > 0);
  `);
};

exports.down = async function (knex) {
  await knex.schema.dropTable('rubric_criteria');
  await knex.schema.dropTable('rubrics');
  await knex.schema.dropTable('task_versions');
  await knex.schema.dropTable('tasks');
};
