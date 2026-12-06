import type { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  await knex.transaction(async (trx) => {
    const enrollments = await trx('enrollments')
      .join('users', 'users.id', 'enrollments.user_id')
      .where('users.email', 'carlinhosestudante@example.com')
      .whereIn('enrollments.status', ['ACTIVE', 'COMPLETED'])
      .whereNull('enrollments.deleted_at')
      .select('enrollments.id', 'enrollments.course_id', 'enrollments.status');

    for (const enrollment of enrollments) {
      const lessons = await trx('lessons')
        .join('modules', 'modules.id', 'lessons.module_id')
        .where('modules.course_id', enrollment.course_id)
        .whereNull('modules.deleted_at')
        .orderBy('modules.order')
        .orderBy('lessons.order')
        .select('lessons.id');
      const completedLessons =
        enrollment.status === 'COMPLETED' ? lessons : lessons.slice(0, 2);
      for (const lesson of completedLessons) {
        await trx('progress')
          .insert({
            enrollment_id: enrollment.id,
            lesson_id: lesson.id,
            completed: true,
            completed_at: trx.fn.now(),
          })
          .onConflict(['enrollment_id', 'lesson_id'])
          .merge(['completed', 'completed_at']);
      }

      const [{ count }] = await trx('progress')
        .join('lessons', 'lessons.id', 'progress.lesson_id')
        .join('modules', 'modules.id', 'lessons.module_id')
        .where('progress.enrollment_id', enrollment.id)
        .where('modules.course_id', enrollment.course_id)
        .whereNull('modules.deleted_at')
        .where('progress.completed', true)
        .count('progress.id as count');
      const done = Number(count);
      await trx('enrollments')
        .where('id', enrollment.id)
        .update({
          progress: lessons.length
            ? Number(((done / lessons.length) * 100).toFixed(2))
            : 0,
          status:
            lessons.length > 0 && done === lessons.length
              ? 'COMPLETED'
              : 'ACTIVE',
          updated_at: trx.fn.now(),
        });
    }
  });
}
