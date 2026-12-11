exports.up = async function (knex) {
  await knex.schema.createTable('reports', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table.string('reference', 80).notNullable().unique();

    table
      .uuid('submission_id')
      .notNullable()
      .unique()
      .references('id')
      .inTable('submissions')
      .onDelete('RESTRICT');

    table
      .uuid('candidate_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table
      .uuid('task_version_id')
      .notNullable()
      .references('id')
      .inTable('task_versions')
      .onDelete('RESTRICT');

    table
      .uuid('issued_by')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table.decimal('final_score', 5, 2).notNullable();

    table.string('calculation_method', 30).notNullable();

    table.integer('snapshot_version').notNullable().defaultTo(1);

    table.jsonb('snapshot').notNullable();

    table
      .timestamp('issued_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());

    table.timestamps(true, true);

    table.index(['candidate_id', 'issued_at']);
    table.index('task_version_id');
  });

  await knex.schema.createTable('report_files', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('report_id')
      .notNullable()
      .unique()
      .references('id')
      .inTable('reports')
      .onDelete('RESTRICT');

    table.string('storage_file_id', 255).notNullable().unique();
    table.string('storage_path', 1000).notNullable();
    table.string('file_name', 255).notNullable();

    table.string('mime_type', 100).notNullable().defaultTo('application/pdf');

    table.integer('size_bytes').notNullable();
    table.string('sha256', 64).notNullable();

    table.timestamps(true, true);
  });

  await knex.raw(`
    ALTER TABLE reports
    ADD CONSTRAINT report_final_score_check
    CHECK (final_score BETWEEN 0 AND 100);

    ALTER TABLE reports
    ADD CONSTRAINT report_calculation_method_check
    CHECK (
      calculation_method IN ('primary', 'average', 'moderated')
    );

    ALTER TABLE reports
    ADD CONSTRAINT report_snapshot_version_check
    CHECK (snapshot_version > 0);

    ALTER TABLE reports
    ADD CONSTRAINT report_snapshot_object_check
    CHECK (jsonb_typeof(snapshot) = 'object');

    ALTER TABLE report_files
    ADD CONSTRAINT report_file_size_check
    CHECK (size_bytes > 0);

    ALTER TABLE report_files
    ADD CONSTRAINT report_file_mime_check
    CHECK (mime_type = 'application/pdf');

    ALTER TABLE report_files
    ADD CONSTRAINT report_file_checksum_check
    CHECK (sha256 ~ '^[a-f0-9]{64}$');
  `);
};

exports.down = async function (knex) {
  await knex.schema.dropTable('report_files');
  await knex.schema.dropTable('reports');
};
