exports.up = async function (knex) {
  await knex.raw(`
    CREATE FUNCTION assert_draft_task_version(version_id uuid)
    RETURNS void AS $$
    DECLARE
      current_status text;
    BEGIN
      SELECT status INTO current_status
      FROM task_versions
      WHERE id = version_id
      FOR UPDATE;

      IF current_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Only draft rubrics can be modified'
          USING ERRCODE = '23514';
      END IF;
    END;
    $$ LANGUAGE plpgsql;

    CREATE FUNCTION protect_rubric()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        PERFORM assert_draft_task_version(OLD.task_version_id);
      END IF;

      IF TG_OP <> 'DELETE' THEN
        PERFORM assert_draft_task_version(NEW.task_version_id);
        RETURN NEW;
      END IF;

      RETURN OLD;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_rubric_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON rubrics
    FOR EACH ROW EXECUTE FUNCTION protect_rubric();

    CREATE FUNCTION protect_rubric_criterion()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        PERFORM assert_draft_task_version(
          (SELECT task_version_id FROM rubrics
           WHERE id = OLD.rubric_id)
        );
      END IF;

      IF TG_OP <> 'DELETE' THEN
        PERFORM assert_draft_task_version(
          (SELECT task_version_id FROM rubrics
           WHERE id = NEW.rubric_id)
        );
        RETURN NEW;
      END IF;

      RETURN OLD;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_rubric_criterion_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON rubric_criteria
    FOR EACH ROW EXECUTE FUNCTION protect_rubric_criterion();

    CREATE FUNCTION validate_task_publication()
    RETURNS trigger AS $$
    DECLARE
      criteria_count integer;
      total_weight numeric;
    BEGIN
      IF NEW.status = 'published' THEN
        IF TG_OP = 'INSERT' THEN
          RAISE EXCEPTION 'Task versions must start as drafts'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.published_by IS NULL THEN
          RAISE EXCEPTION 'Publisher is required'
            USING ERRCODE = '23514';
        END IF;

        SELECT COUNT(c.id), COALESCE(SUM(c.weight), 0)
        INTO criteria_count, total_weight
        FROM rubrics r
        JOIN rubric_criteria c ON c.rubric_id = r.id
        WHERE r.task_version_id = NEW.id;

        IF criteria_count = 0 OR total_weight <> 100 THEN
          RAISE EXCEPTION 'Rubric weights must total 100'
            USING ERRCODE = '23514';
        END IF;
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER validate_task_publication_trigger
    BEFORE INSERT OR UPDATE ON task_versions
    FOR EACH ROW EXECUTE FUNCTION validate_task_publication();
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    DROP TRIGGER validate_task_publication_trigger ON task_versions;
    DROP TRIGGER protect_rubric_criterion_trigger ON rubric_criteria;
    DROP TRIGGER protect_rubric_trigger ON rubrics;

    DROP FUNCTION validate_task_publication();
    DROP FUNCTION protect_rubric_criterion();
    DROP FUNCTION protect_rubric();
    DROP FUNCTION assert_draft_task_version(uuid);
  `);
};
