exports.up = async function (knex) {
  await knex.schema.createTable('submissions', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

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

    table.string('status', 30).notNullable().defaultTo('draft');
    table.text('response_text').nullable();
    table.timestamp('submitted_at', { useTz: true }).nullable();
    table.timestamps(true, true);

    table.unique(['candidate_id', 'task_version_id']);
    table.index(['candidate_id', 'status']);
    table.index(['task_version_id', 'status']);
  });

  await knex.schema.createTable('submission_files', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('submission_id')
      .notNullable()
      .references('id')
      .inTable('submissions')
      .onDelete('RESTRICT');

    table.string('storage_file_id', 255).notNullable().unique();
    table.string('storage_path', 1000).notNullable();
    table.string('original_name', 255).notNullable();
    table.string('mime_type', 150).notNullable();
    table.integer('size_bytes').notNullable();
    table.timestamps(true, true);

    table.index('submission_id');
  });

  await knex.schema.createTable('submission_links', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('submission_id')
      .notNullable()
      .references('id')
      .inTable('submissions')
      .onDelete('RESTRICT');

    table.string('label', 150).notNullable();
    table.text('url').notNullable();
    table.timestamps(true, true);

    table.index('submission_id');
  });

  await knex.raw(`
    ALTER TABLE submissions
    ADD CONSTRAINT submissions_status_check
    CHECK (status IN ('draft', 'submitted'));

    ALTER TABLE submissions
    ADD CONSTRAINT submissions_timestamp_check
    CHECK (
      (status = 'draft' AND submitted_at IS NULL)
      OR
      (status = 'submitted' AND submitted_at IS NOT NULL)
    );

    ALTER TABLE submission_files
    ADD CONSTRAINT submission_file_size_check
    CHECK (size_bytes > 0);

    CREATE FUNCTION protect_submission()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        IF OLD.status = 'submitted' THEN
          RAISE EXCEPTION 'Submitted assessments are immutable'
            USING ERRCODE = '23514';
        END IF;
      END IF;

      IF TG_OP = 'DELETE' THEN
        RETURN OLD;
      END IF;

      IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'draft' THEN
          RAISE EXCEPTION 'Submissions must begin as drafts'
            USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM task_versions
          WHERE id = NEW.task_version_id
          AND status = 'published'
        ) THEN
          RAISE EXCEPTION 'Task version must be published'
            USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM users
          WHERE id = NEW.candidate_id
          AND role = 'candidate'
          AND is_active = true
          AND email_verified_at IS NOT NULL
        ) THEN
          RAISE EXCEPTION 'Eligible candidate required'
            USING ERRCODE = '23514';
        END IF;
      ELSE
        IF NEW.candidate_id IS DISTINCT FROM OLD.candidate_id
          OR NEW.task_version_id IS DISTINCT FROM OLD.task_version_id
        THEN
          RAISE EXCEPTION 'Submission ownership cannot be changed'
            USING ERRCODE = '23514';
        END IF;
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_submission_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON submissions
    FOR EACH ROW EXECUTE FUNCTION protect_submission();

    CREATE FUNCTION assert_draft_submission(target_id uuid)
    RETURNS void AS $$
    DECLARE
      current_status text;
    BEGIN
      SELECT status INTO current_status
      FROM submissions
      WHERE id = target_id
      FOR UPDATE;

      IF current_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Only draft evidence can be modified'
          USING ERRCODE = '23514';
      END IF;
    END;
    $$ LANGUAGE plpgsql;

    CREATE FUNCTION protect_submission_evidence()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        PERFORM assert_draft_submission(OLD.submission_id);
      END IF;

      IF TG_OP <> 'DELETE' THEN
        PERFORM assert_draft_submission(NEW.submission_id);
        RETURN NEW;
      END IF;

      RETURN OLD;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_submission_files_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON submission_files
    FOR EACH ROW EXECUTE FUNCTION protect_submission_evidence();

    CREATE TRIGGER protect_submission_links_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON submission_links
    FOR EACH ROW EXECUTE FUNCTION protect_submission_evidence();
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    DROP TRIGGER protect_submission_links_trigger ON submission_links;
    DROP TRIGGER protect_submission_files_trigger ON submission_files;
    DROP TRIGGER protect_submission_trigger ON submissions;

    DROP FUNCTION protect_submission_evidence();
    DROP FUNCTION assert_draft_submission(uuid);
    DROP FUNCTION protect_submission();
  `);

  await knex.schema.dropTable('submission_links');
  await knex.schema.dropTable('submission_files');
  await knex.schema.dropTable('submissions');
};
