exports.up = async function (knex) {
  await knex.raw(`
    CREATE FUNCTION protect_assignment()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        IF OLD.status = 'completed' THEN
          RAISE EXCEPTION 'Completed assignment is immutable'
            USING ERRCODE = '23514';
        END IF;
      END IF;

      IF TG_OP = 'DELETE' THEN
        RETURN OLD;
      END IF;

      IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'assigned' THEN
          RAISE EXCEPTION 'Assignment must begin as assigned'
            USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM submissions
          WHERE id = NEW.submission_id
          AND status = 'submitted'
        ) THEN
          RAISE EXCEPTION 'Finalized submission required'
            USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM users
          WHERE id = NEW.assessor_id
          AND role = 'assessor'
          AND is_active = true
          AND email_verified_at IS NOT NULL
        ) THEN
          RAISE EXCEPTION 'Eligible assessor required'
            USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM users
          WHERE id = NEW.assigned_by
          AND role = 'admin'
          AND is_active = true
          AND email_verified_at IS NOT NULL
        ) THEN
          RAISE EXCEPTION 'Eligible administrator required'
            USING ERRCODE = '23514';
        END IF;
      ELSE
        IF NEW.submission_id IS DISTINCT FROM OLD.submission_id
          OR NEW.assessor_id IS DISTINCT FROM OLD.assessor_id
          OR NEW.review_type IS DISTINCT FROM OLD.review_type
          OR NEW.assigned_by IS DISTINCT FROM OLD.assigned_by
        THEN
          RAISE EXCEPTION 'Assignment identity is immutable'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status
          AND NOT (
            (OLD.status = 'assigned'
              AND NEW.status = 'in_progress')
            OR
            (OLD.status = 'in_progress'
              AND NEW.status = 'completed')
          )
        THEN
          RAISE EXCEPTION 'Invalid assignment transition'
            USING ERRCODE = '23514';
        END IF;

        IF NEW.status = 'completed' AND NOT EXISTS (
          SELECT 1 FROM assessments
          WHERE assignment_id = NEW.id
          AND status = 'finalized'
        ) THEN
          RAISE EXCEPTION 'Finalized assessment required'
            USING ERRCODE = '23514';
        END IF;
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_assignment_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON assignments
    FOR EACH ROW EXECUTE FUNCTION protect_assignment();

    CREATE FUNCTION protect_assessment()
    RETURNS trigger AS $$
    DECLARE
      expected_count integer;
      actual_count integer;
      calculated_score numeric;
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        IF OLD.status = 'finalized' THEN
          RAISE EXCEPTION 'Finalized assessment is immutable'
            USING ERRCODE = '23514';
        END IF;
      END IF;

      IF TG_OP = 'DELETE' THEN
        RETURN OLD;
      END IF;

      IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'draft' THEN
          RAISE EXCEPTION 'Assessment must begin as draft'
            USING ERRCODE = '23514';
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM assignments
          WHERE id = NEW.assignment_id
          AND status = 'in_progress'
        ) THEN
          RAISE EXCEPTION 'Assignment must be in progress'
            USING ERRCODE = '23514';
        END IF;

        RETURN NEW;
      END IF;

      IF NEW.assignment_id IS DISTINCT FROM OLD.assignment_id THEN
        RAISE EXCEPTION 'Assessment assignment cannot change'
          USING ERRCODE = '23514';
      END IF;

      IF NEW.status = 'finalized' THEN
        SELECT COUNT(c.id)
        INTO expected_count
        FROM assignments a
        JOIN submissions s ON s.id = a.submission_id
        JOIN rubrics r ON r.task_version_id = s.task_version_id
        JOIN rubric_criteria c ON c.rubric_id = r.id
        WHERE a.id = NEW.assignment_id;

        SELECT COUNT(sc.id),
          ROUND(SUM(sc.score / c.max_score * c.weight), 2)
        INTO actual_count, calculated_score
        FROM assessment_scores sc
        JOIN rubric_criteria c ON c.id = sc.criterion_id
        WHERE sc.assessment_id = NEW.id;

        IF expected_count = 0
          OR actual_count <> expected_count
          OR NEW.overall_score IS DISTINCT FROM calculated_score
        THEN
          RAISE EXCEPTION 'Incomplete or incorrect assessment score'
            USING ERRCODE = '23514';
        END IF;
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_assessment_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON assessments
    FOR EACH ROW EXECUTE FUNCTION protect_assessment();

    CREATE FUNCTION assert_draft_assessment(target_id uuid)
    RETURNS void AS $$
    DECLARE
      current_status text;
    BEGIN
      SELECT status INTO current_status
      FROM assessments
      WHERE id = target_id
      FOR UPDATE;

      IF current_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Only draft scores can be modified'
          USING ERRCODE = '23514';
      END IF;
    END;
    $$ LANGUAGE plpgsql;

    CREATE FUNCTION protect_assessment_score()
    RETURNS trigger AS $$
    DECLARE
      allowed_max numeric;
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        PERFORM assert_draft_assessment(OLD.assessment_id);
      END IF;

      IF TG_OP = 'DELETE' THEN
        RETURN OLD;
      END IF;

      PERFORM assert_draft_assessment(NEW.assessment_id);

      SELECT c.max_score INTO allowed_max
      FROM assessments ass
      JOIN assignments a ON a.id = ass.assignment_id
      JOIN submissions s ON s.id = a.submission_id
      JOIN rubrics r ON r.task_version_id = s.task_version_id
      JOIN rubric_criteria c ON c.rubric_id = r.id
      WHERE ass.id = NEW.assessment_id
      AND c.id = NEW.criterion_id;

      IF allowed_max IS NULL OR NEW.score > allowed_max THEN
        RAISE EXCEPTION 'Invalid criterion or score'
          USING ERRCODE = '23514';
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_assessment_score_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON assessment_scores
    FOR EACH ROW EXECUTE FUNCTION protect_assessment_score();
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    DROP TRIGGER protect_assessment_score_trigger
      ON assessment_scores;

    DROP TRIGGER protect_assessment_trigger
      ON assessments;

    DROP TRIGGER protect_assignment_trigger
      ON assignments;

    DROP FUNCTION protect_assessment_score();
    DROP FUNCTION assert_draft_assessment(uuid);
    DROP FUNCTION protect_assessment();
    DROP FUNCTION protect_assignment();
  `);
};
