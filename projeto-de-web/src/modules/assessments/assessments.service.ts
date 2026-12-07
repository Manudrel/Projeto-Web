import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import {
  AssessmentType,
  QuestionType,
  type Assessment,
  type AssessmentAttempt,
  type AssessmentQuestionAttempt,
} from './assessment.entity.js';
import { AssessmentsRepository } from './assessments.repository.js';
import type {
  SaveAssessmentQuestionDto,
  SubmitAssessmentAnswerDto,
} from './dto/assessment-question.dto.js';
import type { CreateAssessmentDto } from './dto/create-assessment.dto.js';
import type { CreateAssessmentAttemptDto } from './dto/create-assessment-attempt.dto.js';
import type { ListAssessmentsDto } from './dto/list-assessments.dto.js';
import type { UpdateAssessmentDto } from './dto/update-assessment.dto.js';

@Injectable()
export class AssessmentsService {
  constructor(private readonly assessmentsRepository: AssessmentsRepository) {}

  findAll(filters: ListAssessmentsDto) {
    return this.assessmentsRepository.findAll(filters);
  }

  async findById(id: number, repo = this.assessmentsRepository, lock = false) {
    const assessment = await repo.findById(id, lock);
    if (!assessment) throw new NotFoundException('Avaliação não encontrada');
    return assessment;
  }

  async create(data: CreateAssessmentDto, user: AuthenticatedUser) {
    const repo = this.assessmentsRepository;
    await this.ensureCanManage(repo, data.courseId, user);
    await this.validateModule(
      repo,
      data.courseId,
      data.type,
      data.moduleId ?? null,
    );
    return repo.create(data);
  }

  update(id: number, data: UpdateAssessmentDto, user: AuthenticatedUser) {
    return this.assessmentsRepository.transaction(async (repo) => {
      const assessment = await this.findById(id, repo, true);
      await this.ensureCanManage(repo, assessment.courseId, user);
      const type = data.type ?? assessment.type;
      const moduleId =
        data.moduleId === undefined
          ? type === AssessmentType.FINAL
            ? null
            : assessment.moduleId
          : data.moduleId;
      await this.validateModule(repo, assessment.courseId, type, moduleId);
      if (
        (type !== assessment.type ||
          moduleId !== assessment.moduleId ||
          (data.minScoreToPass != null &&
            data.minScoreToPass !== Number(assessment.minScoreToPass))) &&
        (await repo.hasAttempts(id))
      ) {
        throw new ConflictException(
          'O tipo, o módulo e a nota mínima são preservados após a primeira tentativa',
        );
      }
      return repo.update(id, {
        title: data.title,
        minScoreToPass: data.minScoreToPass,
        maxAttempts: data.maxAttempts,
        type,
        moduleId,
      });
    });
  }

  delete(id: number, user: AuthenticatedUser) {
    return this.assessmentsRepository.transaction(async (repo) => {
      const assessment = await this.findById(id, repo, true);
      await this.ensureCanManage(repo, assessment.courseId, user);
      if (await repo.hasAttempts(id)) {
        throw new ConflictException(
          'Avaliações com tentativas não podem ser excluídas',
        );
      }
      await repo.delete(id);
    });
  }

  async findQuestions(id: number, user: AuthenticatedUser) {
    const repo = this.assessmentsRepository;
    const assessment = await this.findById(id);
    const isStudent = user.profile.role === 'STUDENT';
    if (isStudent) {
      if (
        !(await repo.findEnrollmentByUserAndCourse(
          user.id,
          assessment.courseId,
        ))
      ) {
        throw new ForbiddenException('É necessário estar matriculado no curso');
      }
    } else {
      await this.ensureCanManage(repo, assessment.courseId, user);
    }

    const questions = await repo.findQuestions(id);
    const options = await repo.findOptions(
      questions.map((question) => question.id),
    );
    return questions.map(({ correctAnswer, ...question }) => {
      const questionOptions = options.filter(
        (option) => option.assessmentQuestionId === question.id,
      );
      if (!isStudent)
        return { ...question, correctAnswer, options: questionOptions };
      return {
        ...question,
        options: questionOptions.map(({ id, description }) => ({
          id,
          description,
        })),
      };
    });
  }

  saveQuestion(
    id: number,
    data: SaveAssessmentQuestionDto,
    user: AuthenticatedUser,
    questionId?: number,
  ) {
    return this.assessmentsRepository.transaction(async (repo) => {
      await this.ensureCanEditQuestions(repo, id, user);
      if (questionId !== undefined)
        await this.findQuestion(repo, id, questionId);
      const options = data.options ?? [];
      if (
        !data.question.trim() ||
        options.some((option) => !option.description.trim())
      ) {
        throw new UnprocessableEntityException(
          'O enunciado e as descrições das alternativas devem conter texto',
        );
      }
      if (data.type === QuestionType.DISCURSIVE && options.length) {
        throw new UnprocessableEntityException(
          'Questões discursivas não aceitam alternativas',
        );
      }
      if (
        data.type === QuestionType.MULTIPLE_CHOICE &&
        (data.correctAnswer != null ||
          options.length < 2 ||
          options.filter((option) => option.isCorrect).length !== 1)
      ) {
        throw new UnprocessableEntityException(
          'Questões objetivas exigem pelo menos duas alternativas e exatamente uma correta',
        );
      }
      return repo.saveQuestion(id, data, questionId);
    });
  }

  deleteQuestion(id: number, questionId: number, user: AuthenticatedUser) {
    return this.assessmentsRepository.transaction(async (repo) => {
      await this.ensureCanEditQuestions(repo, id, user);
      await this.findQuestion(repo, id, questionId);
      await repo.deleteQuestion(questionId);
    });
  }

  createAttempt(
    assessmentId: number,
    data: CreateAssessmentAttemptDto,
    user: AuthenticatedUser,
  ) {
    return this.assessmentsRepository.transaction(async (repo) => {
      const assessment = await this.findById(assessmentId, repo, true);
      const enrollment = await this.findEnrollmentForAttempt(
        repo,
        assessment,
        data.enrollmentId,
        user,
      );
      const attempts = await repo.findAttempts(assessmentId, enrollment.id);
      if (attempts.some((attempt) => attempt.isApproved)) {
        throw new ConflictException(
          'Esta avaliação já foi aprovada anteriormente nesta matrícula',
        );
      }
      if (attempts.some((attempt) => attempt.score === null)) {
        throw new ConflictException(
          'Já existe uma tentativa aguardando respostas ou correção',
        );
      }
      const nextAttemptNumber = (attempts.at(-1)?.attemptNumber ?? 0) + 1;
      if (nextAttemptNumber > assessment.maxAttempts) {
        throw new UnprocessableEntityException(
          `Limite de tentativas atingido para esta avaliação (${assessment.maxAttempts})`,
        );
      }
      if (!(await repo.findQuestions(assessmentId)).length) {
        throw new UnprocessableEntityException(
          'A avaliação precisa ter pelo menos uma questão',
        );
      }
      return repo.createAttempt(assessment, enrollment.id, nextAttemptNumber);
    });
  }

  submitAnswer(
    id: number,
    attemptId: number,
    questionId: number,
    data: SubmitAssessmentAnswerDto,
    user: AuthenticatedUser,
  ) {
    return this.assessmentsRepository.transaction(async (repo) => {
      const assessment = await this.findById(id, repo, true);
      const attempt = await this.findAttempt(repo, id, attemptId);
      await this.findEnrollmentForAttempt(
        repo,
        assessment,
        attempt.enrollmentId,
        user,
      );
      const question = await this.findQuestion(repo, id, questionId);
      const answers = await repo.findAnswers(attemptId);
      if (
        attempt.score !== null ||
        answers.some((answer) => answer.assessmentQuestionId === questionId)
      ) {
        throw new ConflictException(
          'Esta questão já foi respondida ou a tentativa já foi concluída',
        );
      }

      const answer = data.answer ?? null;
      const optionId = data.optionId ?? null;
      if (question.type === QuestionType.DISCURSIVE) {
        if (!answer?.trim() || optionId !== null) {
          throw new UnprocessableEntityException(
            'Informe apenas o texto da resposta discursiva',
          );
        }
      } else if (optionId === null || answer !== null) {
        throw new UnprocessableEntityException(
          'Informe apenas uma alternativa para a questão objetiva',
        );
      }

      const option =
        optionId === null
          ? undefined
          : (await repo.findOptions([questionId])).find(
              (item) => item.id === optionId,
            );
      if (optionId !== null && !option) {
        throw new UnprocessableEntityException(
          'A alternativa selecionada não pertence à questão',
        );
      }

      const response = await repo.createAnswer(
        attempt,
        question,
        answer,
        option,
      );
      const result = await this.finishIfComplete(repo, assessment, attempt, [
        ...answers,
        response,
      ]);
      return { attempt: result, answer: this.answerForUser(response, user) };
    });
  }

  gradeAnswer(
    id: number,
    attemptId: number,
    questionId: number,
    isCorrect: boolean,
    user: AuthenticatedUser,
  ) {
    return this.assessmentsRepository.transaction(async (repo) => {
      const assessment = await this.findById(id, repo, true);
      await this.ensureCanManage(repo, assessment.courseId, user);
      const attempt = await this.findAttempt(repo, id, attemptId);
      const question = await this.findQuestion(repo, id, questionId);
      if (question.type !== QuestionType.DISCURSIVE) {
        throw new UnprocessableEntityException(
          'A correção manual é exclusiva de questões discursivas',
        );
      }
      const answers = await repo.findAnswers(attemptId);
      const response = answers.find(
        (answer) => answer.assessmentQuestionId === questionId,
      );
      if (!response)
        throw new NotFoundException('Resposta ainda não registrada');
      if (attempt.score !== null || response.isCorrect !== null) {
        throw new ConflictException('A resposta já foi corrigida');
      }
      const answer = await repo.gradeAnswer(response.id, isCorrect);
      const result = await this.finishIfComplete(
        repo,
        assessment,
        attempt,
        answers.map((item) => (item.id === answer.id ? answer : item)),
      );
      return { attempt: result, answer };
    });
  }

  async findAttempts(id: number, user: AuthenticatedUser) {
    const assessment = await this.findById(id);
    const repo = this.assessmentsRepository;
    if (user.profile.role === 'STUDENT') {
      const attempts = await repo.findAttempts(id, undefined, user.id);
      if (
        !attempts.length &&
        !(await repo.findEnrollmentByUserAndCourse(
          user.id,
          assessment.courseId,
        ))
      ) {
        throw new ForbiddenException('É necessário estar matriculado no curso');
      }
      return attempts;
    }
    await this.ensureCanManage(repo, assessment.courseId, user);
    return repo.findAttempts(id);
  }

  async findAttemptDetails(
    id: number,
    attemptId: number,
    user: AuthenticatedUser,
  ) {
    const assessment = await this.findById(id);
    const repo = this.assessmentsRepository;
    const attempt = await this.findAttempt(repo, id, attemptId);
    if (user.profile.role === 'STUDENT') {
      const ownAttempts = await repo.findAttempts(
        id,
        attempt.enrollmentId,
        user.id,
      );
      if (!ownAttempts.some((item) => item.id === attemptId)) {
        throw new ForbiddenException('A tentativa pertence a outro aluno');
      }
    } else {
      await this.ensureCanManage(repo, assessment.courseId, user);
    }
    const answers = await repo.findAnswers(attemptId);
    return {
      ...attempt,
      answers: answers.map((answer) => this.answerForUser(answer, user)),
    };
  }

  private async finishIfComplete(
    repo: AssessmentsRepository,
    assessment: Assessment,
    attempt: AssessmentAttempt,
    answers: AssessmentQuestionAttempt[],
  ) {
    const questions = await repo.findQuestions(assessment.id);
    if (
      answers.length !== questions.length ||
      answers.some((answer) => answer.isCorrect === null)
    ) {
      return attempt;
    }

    const correct = answers.filter((answer) => answer.isCorrect).length;
    const score = Math.round((correct * 10000) / questions.length) / 100;
    return repo.finishAttempt(
      attempt.id,
      score,
      score >= assessment.minScoreToPass,
    );
  }

  private answerForUser(
    response: AssessmentQuestionAttempt,
    user: AuthenticatedUser,
  ) {
    const { isCorrect, ...answer } = response;
    return user.profile.role === 'STUDENT' ? answer : { ...answer, isCorrect };
  }

  private async ensureCanEditQuestions(
    repo: AssessmentsRepository,
    id: number,
    user: AuthenticatedUser,
  ) {
    const assessment = await this.findById(id, repo, true);
    await this.ensureCanManage(repo, assessment.courseId, user);
    if (await repo.hasQuestionAttempts(id)) {
      throw new ConflictException(
        'As questões são preservadas após o início da primeira tentativa com respostas individuais',
      );
    }
  }

  private async findQuestion(
    repo: AssessmentsRepository,
    id: number,
    questionId: number,
  ) {
    const question = await repo.findQuestion(id, questionId);
    if (!question)
      throw new NotFoundException('Questão não encontrada nesta avaliação');
    return question;
  }

  private async findAttempt(
    repo: AssessmentsRepository,
    id: number,
    attemptId: number,
  ) {
    const attempt = await repo.findAttempt(id, attemptId);
    if (!attempt)
      throw new NotFoundException('Tentativa não encontrada nesta avaliação');
    return attempt;
  }

  private async findEnrollmentForAttempt(
    repo: AssessmentsRepository,
    assessment: Assessment,
    id: number,
    user: AuthenticatedUser,
  ) {
    const enrollment = await repo.findEnrollmentById(id, true);
    if (!enrollment) throw new NotFoundException('Matrícula não encontrada');
    if (
      user.profile.role !== 'ADMIN' &&
      (user.profile.role !== 'STUDENT' || enrollment.userId !== user.id)
    ) {
      throw new ForbiddenException(
        'Apenas o titular da matrícula ou um administrador pode registrar respostas e tentativas',
      );
    }
    const isFinalAssessment = assessment.type === AssessmentType.FINAL;
    const canTakeAssessment =
      enrollment.status === 'ACTIVE' ||
      (enrollment.status === 'COMPLETED' && isFinalAssessment);
    if (enrollment.courseId !== assessment.courseId || !canTakeAssessment) {
      throw new UnprocessableEntityException(
        isFinalAssessment
          ? 'É necessária uma matrícula ativa ou concluída no curso da avaliação'
          : 'É necessária uma matrícula ativa no curso da avaliação',
      );
    }
    return enrollment;
  }

  private async validateModule(
    repo: AssessmentsRepository,
    courseId: number,
    type: AssessmentType,
    moduleId: number | null,
  ) {
    if (type === AssessmentType.MODULE && moduleId === null) {
      throw new UnprocessableEntityException(
        'Avaliações do tipo MODULE exigem um moduleId',
      );
    }
    if (type === AssessmentType.FINAL && moduleId !== null) {
      throw new UnprocessableEntityException(
        'Avaliações do tipo FINAL exigem moduleId nulo',
      );
    }
    if (moduleId !== null) {
      const courseModule = await repo.findModuleById(moduleId);
      if (!courseModule) throw new NotFoundException('Módulo não encontrado');
      if (courseModule.courseId !== courseId) {
        throw new UnprocessableEntityException(
          'O módulo não pertence ao curso informado',
        );
      }
    }
  }

  private async ensureCanManage(
    repo: AssessmentsRepository,
    courseId: number,
    user: AuthenticatedUser,
  ) {
    const course = await repo.findCourseById(courseId);
    if (!course) throw new NotFoundException('Curso não encontrado');
    if (user.profile.role === 'ADMIN') return;
    if (user.profile.role !== 'INSTRUCTOR' || course.instructorId !== user.id) {
      throw new ForbiddenException(
        'Apenas o instrutor responsável pelo curso ou um administrador tem acesso a esta operação',
      );
    }
  }
}
