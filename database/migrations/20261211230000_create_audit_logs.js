exports.up = async function (knex) {
  await knex.schema.createTable('audit_logs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));

    table
      .uuid('actor_id')
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table.string('actor_role', 30).notNullable();
    table.string('action', 100).notNullable();
    table.string('resource_type', 80).notNullable();
    table.uuid('resource_id').nullable();
    table.string('outcome', 20).notNullable();
    table.string('request_id', 150).nullable();

    table.jsonb('metadata').notNullable().defaultTo(knex.raw("'{}'::jsonb"));

    table
      .timestamp('created_at', { useTz: true })
      .notNullable()
      .defaultTo(knex.fn.now());

    table.index(['actor_id', 'created_at']);
    table.index(['action', 'created_at']);
    table.index(['resource_type', 'resource_id']);
    table.index(['outcome', 'created_at']);
    table.index('created_at');
  });

  await knex.raw(`
    ALTER TABLE audit_logs
    ADD CONSTRAINT audit_actor_role_check
    CHECK (
      actor_role IN (
        'candidate',
        'assessor',
        'admin',
        'system',
        'anonymous',
        'employer'
      )
    );

    ALTER TABLE audit_logs
    ADD CONSTRAINT audit_outcome_check
    CHECK (outcome IN ('success', 'failure', 'denied'));

    ALTER TABLE audit_logs
    ADD CONSTRAINT audit_metadata_check
    CHECK (jsonb_typeof(metadata) = 'object');

    CREATE FUNCTION protect_audit_log()
    RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'Audit logs are append-only'
        USING ERRCODE = '23514';
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_audit_log_trigger
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION protect_audit_log();

    CREATE TRIGGER protect_audit_truncate_trigger
    BEFORE TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_log();
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    DROP TRIGGER protect_audit_truncate_trigger ON audit_logs;
    DROP TRIGGER protect_audit_log_trigger ON audit_logs;
    DROP FUNCTION protect_audit_log();
  `);

  await knex.schema.dropTable('audit_logs');
};
