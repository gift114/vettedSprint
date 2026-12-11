exports.up = async function (knex) {
  await knex.schema.alterTable('tasks', (table) => {
    table
      .uuid('created_by')
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table.index('created_by');
  });

  await knex.schema.alterTable('task_versions', (table) => {
    table
      .uuid('created_by')
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');

    table
      .uuid('published_by')
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
  });

  await knex.raw(`
    CREATE FUNCTION protect_published_task_version()
    RETURNS trigger AS $$
    BEGIN
      IF OLD.status = 'published' THEN
        RAISE EXCEPTION 'Published task versions are immutable'
          USING ERRCODE = '23514';
      END IF;

      IF TG_OP = 'DELETE' THEN
        RETURN OLD;
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_published_task_version_trigger
    BEFORE UPDATE OR DELETE ON task_versions
    FOR EACH ROW
    EXECUTE FUNCTION protect_published_task_version();
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    DROP TRIGGER protect_published_task_version_trigger
    ON task_versions;

    DROP FUNCTION protect_published_task_version();
  `);

  await knex.schema.alterTable('task_versions', (table) => {
    table.dropColumn('published_by');
    table.dropColumn('created_by');
  });

  await knex.schema.alterTable('tasks', (table) => {
    table.dropColumn('created_by');
  });
};
