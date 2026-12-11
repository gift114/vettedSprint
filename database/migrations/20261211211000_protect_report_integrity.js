exports.up = async function (knex) {
  await knex.raw(`
    CREATE FUNCTION protect_issued_report()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        RAISE EXCEPTION 'Issued report is immutable'
          USING ERRCODE = '23514';
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM submissions
        WHERE id = NEW.submission_id
        AND candidate_id = NEW.candidate_id
        AND task_version_id = NEW.task_version_id
        AND status = 'submitted'
      ) THEN
        RAISE EXCEPTION 'Invalid report submission'
          USING ERRCODE = '23514';
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM users
        WHERE id = NEW.issued_by
        AND role = 'admin'
        AND is_active = true
        AND email_verified_at IS NOT NULL
      ) THEN
        RAISE EXCEPTION 'Eligible report issuer required'
          USING ERRCODE = '23514';
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM assignments a
        JOIN assessments ass ON ass.assignment_id = a.id
        WHERE a.submission_id = NEW.submission_id
        AND a.review_type = 'primary'
        AND a.status = 'completed'
        AND ass.status = 'finalized'
      ) THEN
        RAISE EXCEPTION 'Completed primary assessment required'
          USING ERRCODE = '23514';
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_issued_report_trigger
    BEFORE INSERT OR UPDATE OR DELETE ON reports
    FOR EACH ROW EXECUTE FUNCTION protect_issued_report();
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    DROP TRIGGER protect_issued_report_trigger ON reports;
    DROP FUNCTION protect_issued_report();
  `);
};
