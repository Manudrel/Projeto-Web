import type { Knex } from 'knex';

const enrollments = [
  { courseTitle: 'NestJS do Zero', status: 'ACTIVE' },
  { courseTitle: 'Docker na Prática', status: 'COMPLETED' },
  { courseTitle: 'Introdução à Análise de Dados', status: 'CANCELLED' },
];

export async function seed(knex: Knex): Promise<void> {
  await knex.transaction(async (trx) => {
    const student = await trx('users')
      .join('profiles', 'profiles.id', 'users.profile_id')
      .where('users.email', 'carlinhosestudante@example.com')
      .where('profiles.role', 'STUDENT')
      .where('users.status', 'ACTIVE')
      .whereNull('users.deleted_at')
      .first('users.id');

    if (!student)
      throw new Error(
        'Aluno de teste não encontrado. Execute o seed 003 primeiro.',
      );

    for (const enrollment of enrollments) {
      const course = await trx('courses')
        .where('title', enrollment.courseTitle)
        .whereNull('deleted_at')
        .first('id');
      if (!course)
        throw new Error(
          `Curso de teste não encontrado: ${enrollment.courseTitle}`,
        );

      const existing = await trx('enrollments')
        .where({ user_id: student.id, course_id: course.id })
        .whereNull('deleted_at')
        .orderBy('id')
        .first('id');
      const data = {
        user_id: student.id,
        course_id: course.id,
        status: enrollment.status,
        progress: enrollment.status === 'COMPLETED' ? 100 : 0,
      };
      if (existing) {
        await trx('enrollments')
          .where('id', existing.id)
          .update({
            ...data,
            updated_at: trx.fn.now(),
          });
      } else {
        await trx('enrollments').insert(data);
      }
    }
  });
}
