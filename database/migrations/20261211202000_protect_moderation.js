exports.up = async function (knex) {
  await knex.raw(`
    CREATE FUNCTION protect_assessment_moderation()
    RETURNS trigger AS $$
    DECLARE
      review_count integer;
      score_difference numeric;
    BEGIN
      IF TG_OP <> 'INSERT' THEN
        RAISE EXCEPTION 'Completed moderation is immutable'
          USING ERRCODE = '23514';
      END IF;

      PERFORM id FROM submissions
      WHERE id = NEW.submission_id
      FOR UPDATE;

      IF NOT EXISTS (
        SELECT 1 FROM users
        WHERE id = NEW.moderator_id
        AND role = 'admin'
        AND is_active = true
        AND email_verified_at IS NOT NULL
      ) THEN
        RAISE EXCEPTION 'Eligible moderator required'
          USING ERRCODE = '23514';
      END IF;

      SELECT COUNT(ass.id),
        MAX(ass.overall_score) - MIN(ass.overall_score)
      INTO review_count, score_difference
      FROM assignments a
      JOIN assessments ass ON ass.assignment_id = a.id
      WHERE a.submission_id = NEW.submission_id
      AND a.status = 'completed'
      AND ass.status = 'finalized';

      IF review_count <> 2 OR score_difference <= 10 THEN
        RAISE EXCEPTION 'Moderation requirements not satisfied'
          USING ERRCODE = '23514';
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER protect_assessment_moderation_trigger
    BEFORE INSERT OR UPDATE OR DELETE
    ON assessment_moderations
    FOR EACH ROW
    EXECUTE FUNCTION protect_assessment_moderation();
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    DROP TRIGGER protect_assessment_moderation_trigger
      ON assessment_moderations;

    DROP FUNCTION protect_assessment_moderation();
  `);
};
