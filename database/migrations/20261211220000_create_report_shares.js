exports.up = async function (knex) {
  await knex.schema.createTable('report_shares', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('report_id')
      .notNullable()
      .references('id')
      .inTable('reports')
      .onDelete('RESTRICT');

    table
      .uuid('created_by')
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table.string('token_hash', 64).notNullable().unique();
    table.string('recipient_label', 150).nullable();

    table.timestamp('expires_at', { useTz: true }).notNullable();
    table.timestamp('revoked_at', { useTz: true }).nullable();
    table.timestamp('last_accessed_at', { useTz: true }).nullable();

    table.integer('access_count').notNullable().defaultTo(0);

    table.timestamps(true, true);

    table.index(['report_id', 'revoked_at']);
    table.index(['created_by', 'created_at']);
    table.index('expires_at');
  });

  await knex.raw(`
    ALTER TABLE report_shares
    ADD CONSTRAINT share_token_hash_check
    CHECK (token_hash ~ '^[a-f0-9]{64}$');

    ALTER TABLE report_shares
    ADD CONSTRAINT share_expiration_check
    CHECK (expires_at > created_at);

    ALTER TABLE report_shares
    ADD CONSTRAINT share_access_count_check
    CHECK (access_count >= 0);

    ALTER TABLE report_shares
    ADD CONSTRAINT share_revocation_check
    CHECK (
      revoked_at IS NULL OR revoked_at >= created_at
    );

    CREATE FUNCTION protect_report_share()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP = 'INSERT' THEN
        IF NOT EXISTS (
          SELECT 1
          FROM reports r
          JOIN users u ON u.id = r.candidate_id
          WHERE r.id = NEW.report_id
          AND r.candidate_id = NEW.created_by
          AND u.role = 'candidate'
          AND u.is_active = true
          AND u.email_verified_at IS NOT NULL
        ) THEN
          RAISE EXCEPTION 'Eligible report owner required'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.revoked_at IS NOT NULL
          OR NEW.access_count <> 0
          OR NEW.last_accessed_at IS NOT NULL
        THEN
          RAISE EXCEPTION 'Invalid initial sharing state'
            USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
      END IF;

      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Report shares must be revoked'
          USING ERRCODE = '23514';
      END IF;

      IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.report_id IS DISTINCT FROM OLD.report_id
        OR NEW.created_by IS DISTINCT FROM OLD.created_by
        OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
        OR NEW.created_at IS DISTINCT FROM OLD.created_at
        OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
      THEN
        RAISE EXCEPTION 'Sharing identity is immutable'
          USING ERRCODE = '23514';
      END IF;

      IF OLD.revoked_at IS NOT NULL THEN
        RAISE EXCEPTION 'Revoked share is immutable'
          USING ERRCODE = '23514';
      END IF;

      IF NEW.access_count < OLD.access_count THEN
        RAISE EXCEPTION 'Access count cannot decrease'
          USING ERRCODE = '23514';
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_report_share_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON report_shares
    FOR EACH ROW EXECUTE FUNCTION protect_report_share();
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    DROP TRIGGER protect_report_share_trigger ON report_shares;
    DROP FUNCTION protect_report_share();
  `);

  await knex.schema.dropTable('report_shares');
};
