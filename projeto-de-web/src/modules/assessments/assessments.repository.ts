import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import {
  AssessmentType,
  type Assessment,
  type AssessmentAttempt,
  type AssessmentQuestion,
  type AssessmentQuestionOption,
  type AssessmentQuestionAttempt,
} from './assessment.entity.js';
import { CreateAssessmentDto } from './dto/create-assessment.dto.js';
import { ListAssessmentsDto } from './dto/list-assessments.dto.js';
import type { SaveAssessmentQuestionDto } from './dto/assessment-question.dto.js';
import { UpdateAssessmentDto } from './dto/update-assessment.dto.js';

const assessmentColumns = [
  'id',
  'course_id as courseId',
  'module_id as moduleId',
  'title',
  'type',
  'min_score_to_pass as minScoreToPass',
  'max_attempts as maxAttempts',
  'created_at as createdAt',
  'updated_at as updatedAt',
  'deleted_at as deletedAt',
];

const attemptColumns = [
  'id',
  'enrollment_id as enrollmentId',
  'assessment_id as assessmentId',
  'score',
  'is_approved as isApproved',
  'attempt_number as attemptNumber',
  'created_at as createdAt',
  'updated_at as updatedAt',
];

const questionColumns = [
  'id',
  'assessment_id as assessmentId',
  'question',
  'type',
  'correct_answer as correctAnswer',
  'created_at as createdAt',
  'updated_at as updatedAt',
];

const optionColumns = [
  'id',
  'assessment_question_id as assessmentQuestionId',
  'description',
  'is_correct as isCorrect',
  'created_at as createdAt',
  'updated_at as updatedAt',
];

const answerColumns = [
  'id',
  'assessment_attempt_id as assessmentAttemptId',
  'assessment_question_id as assessmentQuestionId',
  'assessment_question_option_id as optionId',
  'answer',
  'is_correct as isCorrect',
  'created_at as createdAt',
  'updated_at as updatedAt',
];

@Injectable()
export class AssessmentsRepository {
  constructor(@Inject('KNEX') private readonly db: Knex) {}

  transaction<T>(work: (repository: AssessmentsRepository) => Promise<T>) {
    return this.db.transaction((trx) => work(new AssessmentsRepository(trx)));
  }

  findAll(filters: ListAssessmentsDto) {
    const query = this.db('assessments').whereNull('deleted_at');

    if (filters.courseId) query.where('course_id', filters.courseId);
    if (filters.type) query.where('type', filters.type);

    return query
      .select(assessmentColumns)
      .orderBy('id', 'asc')
      .limit(filters.limit)
      .offset((filters.page - 1) * filters.limit);
  }

  findById(id: number, lock = false): Promise<Assessment | undefined> {
    const query = this.db('assessments')
      .where('id', id)
      .whereNull('deleted_at')
      .select(assessmentColumns);
    if (lock) query.forUpdate();
    return query.first();
  }

  findCourseById(courseId: number) {
    return this.db('courses')
      .where('id', courseId)
      .whereNull('deleted_at')
      .select('id', 'instructor_id as instructorId')
      .first();
  }

  findModuleById(moduleId: number) {
    return this.db('modules')
      .where('id', moduleId)
      .whereNull('deleted_at')
      .select('id', 'course_id as courseId')
      .first();
  }

  async create(data: CreateAssessmentDto) {
    const [assessment] = await this.db('assessments')
      .insert({
        course_id: data.courseId,
        module_id: data.moduleId ?? null,
        title: data.title,
        type: data.type,
        min_score_to_pass: data.minScoreToPass,
        max_attempts: data.maxAttempts ?? 3,
      })
      .returning(assessmentColumns);

    return assessment;
  }

  async update(id: number, data: UpdateAssessmentDto) {
    const updatePayload: {
      title?: string;
      module_id?: number | null;
      type?: AssessmentType;
      min_score_to_pass?: number;
      max_attempts?: number;
      updated_at: Knex.Raw;
    } = {
      updated_at: this.db.fn.now(),
    };

    if (data.title !== undefined) updatePayload.title = data.title;
    if (data.moduleId !== undefined) updatePayload.module_id = data.moduleId;
    if (data.type !== undefined) updatePayload.type = data.type;
    if (data.minScoreToPass !== undefined)
      updatePayload.min_score_to_pass = data.minScoreToPass;
    if (data.maxAttempts !== undefined)
      updatePayload.max_attempts = data.maxAttempts;

    const [assessment] = await this.db('assessments')
      .where('id', id)
      .update(updatePayload)
      .returning(assessmentColumns);

    return assessment;
  }

  findEnrollmentById(id: number, lock = false) {
    const query = this.db('enrollments')
      .where('id', id)
      .whereNull('deleted_at')
      .select('id', 'user_id as userId', 'course_id as courseId', 'status');
    if (lock) query.forUpdate();
    return query.first();
  }

  findEnrollmentByUserAndCourse(userId: number, courseId: number) {
    return this.db('enrollments')
      .where({ user_id: userId, course_id: courseId })
      .whereIn('status', ['ACTIVE', 'COMPLETED'])
      .whereNull('deleted_at')
      .first();
  }

  delete(id: number) {
    return this.db('assessments').where({ id }).update({
      deleted_at: this.db.fn.now(),
      updated_at: this.db.fn.now(),
    });
  }

  hasAttempts(assessmentId: number) {
    return this.db('assessment_attempts')
      .where({ assessment_id: assessmentId })
      .first('id');
  }

  hasQuestionAttempts(assessmentId: number) {
    return this.db('assessment_attempts')
      .where({ assessment_id: assessmentId })
      .where((query) =>
        query
          .whereNull('score')
          .orWhereExists(
            this.db('assessment_question_attempts').whereRaw('?? = ??', [
              'assessment_attempt_id',
              'assessment_attempts.id',
            ]),
          ),
      )
      .first('id');
  }

  findAttempts(
    assessmentId: number,
    enrollmentId?: number,
    userId?: number,
  ): Promise<AssessmentAttempt[]> {
    const query = this.db('assessment_attempts as attempt').where(
      'attempt.assessment_id',
      assessmentId,
    );
    if (enrollmentId !== undefined)
      query.where('attempt.enrollment_id', enrollmentId);
    if (userId !== undefined) {
      query
        .join(
          'enrollments as enrollment',
          'enrollment.id',
          'attempt.enrollment_id',
        )
        .where('enrollment.user_id', userId);
    }
    return query
      .select(attemptColumns.map((column) => `attempt.${column}`))
      .orderBy('attempt.attempt_number', 'asc')
      .orderBy('attempt.id', 'asc');
  }

  findAttempt(
    assessmentId: number,
    id: number,
  ): Promise<AssessmentAttempt | undefined> {
    return this.db('assessment_attempts')
      .where({ assessment_id: assessmentId, id })
      .first(attemptColumns);
  }

  async createAttempt(
    assessment: Assessment,
    enrollmentId: number,
    attemptNumber: number,
  ): Promise<AssessmentAttempt> {
    const [attempt] = await this.db('assessment_attempts')
      .insert({
        assessment_id: assessment.id,
        course_id: assessment.courseId,
        enrollment_id: enrollmentId,
        attempt_number: attemptNumber,
      })
      .returning(attemptColumns);

    return attempt;
  }

  async finishAttempt(
    id: number,
    score: number,
    isApproved: boolean,
  ): Promise<AssessmentAttempt> {
    const [attempt] = await this.db('assessment_attempts')
      .where({ id })
      .update({ score, is_approved: isApproved, updated_at: this.db.fn.now() })
      .returning(attemptColumns);
    return attempt;
  }

  findQuestions(assessmentId: number): Promise<AssessmentQuestion[]> {
    return this.db('assessment_questions')
      .where({ assessment_id: assessmentId })
      .select(questionColumns)
      .orderBy('id');
  }

  findQuestion(
    assessmentId: number,
    id: number,
  ): Promise<AssessmentQuestion | undefined> {
    return this.db('assessment_questions')
      .where({ assessment_id: assessmentId, id })
      .first(questionColumns);
  }

  findOptions(questionIds: number[]): Promise<AssessmentQuestionOption[]> {
    return this.db('assessment_question_options')
      .whereIn('assessment_question_id', questionIds)
      .select(optionColumns)
      .orderBy('id');
  }

  async saveQuestion(
    assessmentId: number,
    data: SaveAssessmentQuestionDto,
    id?: number,
  ) {
    const payload = {
      question: data.question,
      type: data.type,
      correct_answer: data.correctAnswer ?? null,
    };
    const questions = this.db('assessment_questions');
    if (id !== undefined) await this.deleteOptions(id);

    const [question]: AssessmentQuestion[] = await (
      id === undefined
        ? questions.insert({ assessment_id: assessmentId, ...payload })
        : questions
            .where({ id })
            .update({ ...payload, updated_at: this.db.fn.now() })
    ).returning(questionColumns);

    const options: AssessmentQuestionOption[] = data.options?.length
      ? await this.db('assessment_question_options')
          .insert(
            data.options.map((option) => ({
              assessment_question_id: question.id,
              description: option.description,
              is_correct: option.isCorrect,
            })),
          )
          .returning(optionColumns)
      : [];

    return { ...question, options };
  }

  async deleteQuestion(id: number) {
    await this.deleteOptions(id);
    await this.db('assessment_questions').where({ id }).delete();
  }

  private deleteOptions(questionId: number) {
    return this.db('assessment_question_options')
      .where({ assessment_question_id: questionId })
      .delete();
  }

  findAnswers(attemptId: number): Promise<AssessmentQuestionAttempt[]> {
    return this.db('assessment_question_attempts')
      .where({ assessment_attempt_id: attemptId })
      .select(answerColumns)
      .orderBy('id');
  }

  async createAnswer(
    attempt: AssessmentAttempt,
    question: AssessmentQuestion,
    answer: string | null,
    option?: AssessmentQuestionOption,
  ) {
    const [response]: AssessmentQuestionAttempt[] = await this.db(
      'assessment_question_attempts',
    )
      .insert({
        assessment_attempt_id: attempt.id,
        assessment_id: attempt.assessmentId,
        assessment_question_id: question.id,
        question_type: question.type,
        assessment_question_option_id: option?.id ?? null,
        answer,
        is_correct: option?.isCorrect ?? null,
      })
      .returning(answerColumns);
    return response;
  }

  async gradeAnswer(id: number, isCorrect: boolean) {
    const [answer]: AssessmentQuestionAttempt[] = await this.db(
      'assessment_question_attempts',
    )
      .where({ id })
      .update({ is_correct: isCorrect, updated_at: this.db.fn.now() })
      .returning(answerColumns);
    return answer;
  }
}
