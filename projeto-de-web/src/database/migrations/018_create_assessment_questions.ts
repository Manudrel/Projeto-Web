import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TYPE question_type AS ENUM ('DISCURSIVE', 'MULTIPLE_CHOICE');
    CREATE TABLE assessment_questions (
      id serial PRIMARY KEY,
      assessment_id integer NOT NULL REFERENCES assessments (id),
      question text NOT NULL,
      type question_type NOT NULL,
      correct_answer text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, assessment_id, type),
      UNIQUE (id, type),
      CHECK (type = 'DISCURSIVE' OR correct_answer IS NULL)
    );
    CREATE INDEX assessment_questions_assessment_idx ON assessment_questions (assessment_id);

    CREATE TABLE assessment_question_options (
      id serial PRIMARY KEY,
      assessment_question_id integer NOT NULL,
      question_type question_type GENERATED ALWAYS AS ('MULTIPLE_CHOICE'::question_type) STORED,
      description varchar(300) NOT NULL,
      is_correct boolean NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, assessment_question_id),
      FOREIGN KEY (assessment_question_id, question_type) REFERENCES assessment_questions (id, type)
    );
    CREATE INDEX assessment_question_options_question_idx
      ON assessment_question_options (assessment_question_id);
    CREATE UNIQUE INDEX assessment_question_options_correct_unique
      ON assessment_question_options (assessment_question_id) WHERE is_correct;

    CREATE TABLE assessment_question_attempts (
      id serial PRIMARY KEY,
      assessment_attempt_id integer NOT NULL,
      assessment_question_id integer NOT NULL,
      assessment_question_option_id integer,
      assessment_id integer NOT NULL,
      question_type question_type NOT NULL,
      answer text,
      is_correct boolean,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (assessment_attempt_id, assessment_question_id),
      FOREIGN KEY (assessment_attempt_id, assessment_id)
        REFERENCES assessment_attempts (id, assessment_id),
      FOREIGN KEY (assessment_question_id, assessment_id, question_type)
        REFERENCES assessment_questions (id, assessment_id, type),
      FOREIGN KEY (assessment_question_option_id, assessment_question_id)
        REFERENCES assessment_question_options (id, assessment_question_id),
      CHECK (
        (question_type = 'DISCURSIVE' AND answer IS NOT NULL AND assessment_question_option_id IS NULL)
        OR (question_type = 'MULTIPLE_CHOICE' AND answer IS NULL
          AND assessment_question_option_id IS NOT NULL AND is_correct IS NOT NULL)
      )
    );
    CREATE INDEX assessment_question_attempts_question_idx
      ON assessment_question_attempts (assessment_question_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  if (await knex('assessment_attempts').whereNull('score').first('id')) {
    throw new Error(
      'Conclua as tentativas pendentes antes de reverter a estrutura de avaliações',
    );
  }
  await knex.schema.dropTable('assessment_question_attempts');
  await knex.schema.dropTable('assessment_question_options');
  await knex.schema.dropTable('assessment_questions');
  await knex.raw('DROP TYPE question_type');
}
