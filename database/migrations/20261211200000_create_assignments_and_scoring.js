exports.up = async function (knex) {
  await knex.schema.createTable('assignments', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('submission_id')
      .notNullable()
      .references('id')
      .inTable('submissions')
      .onDelete('RESTRICT');

    table
      .uuid('assessor_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table
      .uuid('assigned_by')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table.string('review_type', 20).notNullable();
    table.string('status', 20).notNullable().defaultTo('assigned');

    table.timestamp('started_at', { useTz: true }).nullable();
    table.timestamp('completed_at', { useTz: true }).nullable();

    table.timestamps(true, true);

    table.unique(['submission_id', 'review_type']);
    table.unique(['submission_id', 'assessor_id']);
    table.index(['assessor_id', 'status']);
    table.index(['submission_id', 'status']);
  });

  await knex.schema.createTable('assessments', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('assignment_id')
      .notNullable()
      .unique()
      .references('id')
      .inTable('assignments')
      .onDelete('RESTRICT');

    table.string('status', 20).notNullable().defaultTo('draft');
    table.decimal('overall_score', 5, 2).nullable();
    table.text('feedback').nullable();
    table.timestamp('finalized_at', { useTz: true }).nullable();

    table.timestamps(true, true);
  });

  await knex.schema.createTable('assessment_scores', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('assessment_id')
      .notNullable()
      .references('id')
      .inTable('assessments')
      .onDelete('RESTRICT');

    table
      .uuid('criterion_id')
      .notNullable()
      .references('id')
      .inTable('rubric_criteria')
      .onDelete('RESTRICT');

    table.decimal('score', 8, 2).notNullable();
    table.text('comment').nullable();

    table.timestamps(true, true);

    table.unique(['assessment_id', 'criterion_id']);
  });

  await knex.schema.createTable('assessment_moderations', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('submission_id')
      .notNullable()
      .unique()
      .references('id')
      .inTable('submissions')
      .onDelete('RESTRICT');

    table
      .uuid('moderator_id')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table.decimal('final_score', 5, 2).notNullable();
    table.text('reason').notNullable();

    table.timestamps(true, true);
  });

  await knex.raw(`
    ALTER TABLE assignments
    ADD CONSTRAINT assignment_review_type_check
    CHECK (review_type IN ('primary', 'secondary'));

    ALTER TABLE assignments
    ADD CONSTRAINT assignment_status_check
    CHECK (status IN ('assigned', 'in_progress', 'completed'));

    ALTER TABLE assignments
    ADD CONSTRAINT assignment_timestamps_check
    CHECK (
      (status = 'assigned'
        AND started_at IS NULL
        AND completed_at IS NULL)
      OR
      (status = 'in_progress'
        AND started_at IS NOT NULL
        AND completed_at IS NULL)
      OR
      (status = 'completed'
        AND started_at IS NOT NULL
        AND completed_at IS NOT NULL
        AND completed_at >= started_at)
    );

    ALTER TABLE assessments
    ADD CONSTRAINT assessment_status_check
    CHECK (status IN ('draft', 'finalized'));

    ALTER TABLE assessments
    ADD CONSTRAINT assessment_score_range_check
    CHECK (overall_score BETWEEN 0 AND 100);

    ALTER TABLE assessments
    ADD CONSTRAINT assessment_finalization_check
    CHECK (
      (status = 'draft'
        AND finalized_at IS NULL
        AND overall_score IS NULL)
      OR
      (status = 'finalized'
        AND finalized_at IS NOT NULL
        AND overall_score IS NOT NULL)
    );

    ALTER TABLE assessment_scores
    ADD CONSTRAINT assessment_criterion_score_check
    CHECK (score >= 0);

    ALTER TABLE assessment_moderations
    ADD CONSTRAINT moderation_score_range_check
    CHECK (final_score BETWEEN 0 AND 100);

    ALTER TABLE assessment_moderations
    ADD CONSTRAINT moderation_reason_check
    CHECK (LENGTH(TRIM(reason)) > 0);
  `);
};

exports.down = async function (knex) {
  await knex.schema.dropTable('assessment_moderations');
  await knex.schema.dropTable('assessment_scores');
  await knex.schema.dropTable('assessments');
  await knex.schema.dropTable('assignments');
};
