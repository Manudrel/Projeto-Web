import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE modules ADD UNIQUE (id, course_id);
    ALTER TABLE assessments
      DROP CONSTRAINT assessments_module_id_foreign,
      ADD CONSTRAINT assessments_module_type_check
        CHECK ((type = 'MODULE') = (module_id IS NOT NULL)),
      ADD CONSTRAINT assessments_module_course_fk
        FOREIGN KEY (module_id, course_id) REFERENCES modules (id, course_id),
      ADD UNIQUE (id, course_id);

    ALTER TABLE enrollments ADD UNIQUE (id, course_id);
    ALTER TABLE assessment_attempts ADD COLUMN course_id integer;
    UPDATE assessment_attempts t SET course_id = a.course_id
      FROM assessments a WHERE a.id = t.assessment_id;
    ALTER TABLE assessment_attempts
      DROP CONSTRAINT IF EXISTS assessment_attempts_enrollment_id_foreign,
      DROP CONSTRAINT assessment_attempts_assessment_id_foreign,
      ALTER COLUMN course_id SET NOT NULL,
      ALTER COLUMN score DROP NOT NULL,
      ALTER COLUMN is_approved DROP NOT NULL,
      ALTER COLUMN is_approved DROP DEFAULT,
      ADD COLUMN updated_at timestamptz,
      ADD CONSTRAINT assessment_attempts_result_check
        CHECK ((score IS NULL) = (is_approved IS NULL)),
      ADD CONSTRAINT assessment_attempts_sequence_check CHECK (attempt_number > 0),
      ADD CONSTRAINT assessment_attempts_sequence_unique
        UNIQUE (enrollment_id, assessment_id, attempt_number),
      ADD UNIQUE (id, assessment_id),
      ADD CONSTRAINT assessment_attempts_enrollment_course_fk
        FOREIGN KEY (enrollment_id, course_id) REFERENCES enrollments (id, course_id),
      ADD CONSTRAINT assessment_attempts_assessment_course_fk
        FOREIGN KEY (assessment_id, course_id) REFERENCES assessments (id, course_id);
    UPDATE assessment_attempts SET updated_at = created_at;
    ALTER TABLE assessment_attempts ALTER COLUMN updated_at SET NOT NULL,
      ALTER COLUMN updated_at SET DEFAULT now();
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE assessment_attempts
      ALTER COLUMN score SET NOT NULL,
      ALTER COLUMN is_approved SET NOT NULL,
      ALTER COLUMN is_approved SET DEFAULT false,
      DROP CONSTRAINT assessment_attempts_result_check,
      DROP CONSTRAINT assessment_attempts_sequence_check,
      DROP CONSTRAINT assessment_attempts_sequence_unique,
      DROP CONSTRAINT assessment_attempts_id_assessment_id_key,
      DROP CONSTRAINT assessment_attempts_enrollment_course_fk,
      DROP CONSTRAINT assessment_attempts_assessment_course_fk,
      DROP COLUMN course_id,
      DROP COLUMN updated_at,
      ADD CONSTRAINT assessment_attempts_enrollment_id_foreign
        FOREIGN KEY (enrollment_id) REFERENCES enrollments (id) ON DELETE CASCADE,
      ADD CONSTRAINT assessment_attempts_assessment_id_foreign
        FOREIGN KEY (assessment_id) REFERENCES assessments (id) ON DELETE CASCADE;
    ALTER TABLE enrollments DROP CONSTRAINT enrollments_id_course_id_key;
    ALTER TABLE assessments
      DROP CONSTRAINT assessments_module_type_check,
      DROP CONSTRAINT assessments_module_course_fk,
      DROP CONSTRAINT assessments_id_course_id_key,
      ADD CONSTRAINT assessments_module_id_foreign
        FOREIGN KEY (module_id) REFERENCES modules (id) ON DELETE SET NULL;
    ALTER TABLE modules DROP CONSTRAINT modules_id_course_id_key;
  `);
}
