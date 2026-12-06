import type { Knex } from 'knex';
import type { SaveAssessmentQuestionDto } from '../../modules/assessments/dto/assessment-question.dto.js';

const assessments: {
  courseTitle: string;
  title: string;
  questions: (Omit<SaveAssessmentQuestionDto, 'type'> & {
    type: `${SaveAssessmentQuestionDto['type']}`;
  })[];
}[] = [
  {
    courseTitle: 'NestJS do Zero',
    title: 'Quiz: Fundamentos do NestJS',
    questions: [
      {
        question:
          'Qual decorator identifica uma classe como controller no NestJS?',
        type: 'MULTIPLE_CHOICE',
        options: [
          { description: '@Module()', isCorrect: false },
          { description: '@Controller()', isCorrect: true },
          { description: '@Injectable()', isCorrect: false },
        ],
      },
      {
        question:
          'Onde um serviço deve ser registrado para ser disponibilizado por um módulo?',
        type: 'MULTIPLE_CHOICE',
        options: [
          {
            description: 'Em imports, como se fosse outro módulo.',
            isCorrect: false,
          },
          {
            description: 'Em controllers, junto com as rotas.',
            isCorrect: false,
          },
          {
            description: 'Em providers, nos metadados do decorator @Module().',
            isCorrect: true,
          },
        ],
      },
    ],
  },
  {
    courseTitle: 'NestJS do Zero',
    title: 'Quiz: Knex e Migrations',
    questions: [
      {
        question: 'Qual é a função de up e down em uma migration do Knex?',
        type: 'MULTIPLE_CHOICE',
        options: [
          {
            description: 'up aplica a mudança e down a reverte.',
            isCorrect: true,
          },
          {
            description: 'up executa consultas e down insere dados.',
            isCorrect: false,
          },
          {
            description: 'up roda em desenvolvimento e down roda em produção.',
            isCorrect: false,
          },
        ],
      },
      {
        question:
          'Por que inserir as linhas relacionadas de uma operação na mesma transação?',
        type: 'MULTIPLE_CHOICE',
        options: [
          {
            description: 'Para que o PostgreSQL dispense chaves estrangeiras.',
            isCorrect: false,
          },
          {
            description:
              'Para que todas as gravações sejam confirmadas juntas ou revertidas em caso de falha.',
            isCorrect: true,
          },
          {
            description:
              'Para que cada gravação seja confirmada antes da próxima.',
            isCorrect: false,
          },
        ],
      },
    ],
  },
  {
    courseTitle: 'NestJS do Zero',
    title: 'Avaliação Final: NestJS do Zero',
    questions: [
      {
        question:
          'Qual recurso pode bloquear o acesso a uma rota com base nas permissões do usuário?',
        type: 'MULTIPLE_CHOICE',
        options: [
          { description: 'Um filtro de exceções.', isCorrect: false },
          { description: 'Um DTO sem validadores.', isCorrect: false },
          { description: 'Um guard.', isCorrect: true },
        ],
      },
      {
        question:
          'Descreva as responsabilidades do controller, do service e do repositório em um endpoint de cadastro.',
        type: 'DISCURSIVE',
        correctAnswer:
          'O controller recebe a requisição e delega o cadastro. O service aplica as regras de negócio. O repositório executa as operações de persistência.',
      },
    ],
  },
  {
    courseTitle: 'TypeScript Avançado',
    title: 'Quiz: Generics e Tipagem Avançada',
    questions: [
      {
        question:
          'O que a restrição K extends keyof T garante em uma função genérica?',
        type: 'MULTIPLE_CHOICE',
        options: [
          { description: 'K deve ser uma chave de T.', isCorrect: true },
          {
            description: 'K deve ser um valor armazenado em T.',
            isCorrect: false,
          },
          {
            description: 'K deve ser sempre do tipo string.',
            isCorrect: false,
          },
        ],
      },
      {
        question: 'Qual é o objetivo do tipo utilitário Partial<T>?',
        type: 'MULTIPLE_CHOICE',
        options: [
          {
            description:
              'Transformar todas as propriedades em somente leitura.',
            isCorrect: false,
          },
          {
            description:
              'Tornar opcionais as propriedades de primeiro nível de T.',
            isCorrect: true,
          },
          {
            description: 'Remover todas as propriedades opcionais de T.',
            isCorrect: false,
          },
        ],
      },
    ],
  },
  {
    courseTitle: 'TypeScript Avançado',
    title: 'Avaliação Final: TypeScript Avançado',
    questions: [
      {
        question:
          'Qual tipo exige verificar o valor antes de acessar suas propriedades ou invocá-lo?',
        type: 'MULTIPLE_CHOICE',
        options: [
          { description: 'any', isCorrect: false },
          { description: 'unknown', isCorrect: true },
          { description: 'Record<string, string>', isCorrect: false },
        ],
      },
      {
        question:
          'Explique como uma união discriminada permite diferenciar respostas de sucesso e de erro.',
        type: 'DISCURSIVE',
        correctAnswer:
          'Cada variante define um valor literal diferente para um campo comum, como status. Ao testar esse campo, o TypeScript restringe o tipo à variante correspondente e permite acessar suas propriedades específicas.',
      },
    ],
  },
];

export async function seed(knex: Knex): Promise<void> {
  if (!(await knex.schema.hasTable('assessment_questions'))) return;

  for (const item of assessments) {
    await knex.transaction(async (trx) => {
      const assessment = await trx('assessments')
        .join('courses', 'courses.id', 'assessments.course_id')
        .where('courses.title', item.courseTitle)
        .where('assessments.title', item.title)
        .whereNull('courses.deleted_at')
        .whereNull('assessments.deleted_at')
        .orderBy('assessments.id')
        .forUpdate('assessments')
        .first('assessments.id');

      if (!assessment) return;

      if (
        await trx('assessment_questions')
          .where({ assessment_id: assessment.id })
          .first('id')
      )
        return;
      if (
        await trx('assessment_attempts')
          .where({ assessment_id: assessment.id })
          .whereNull('score')
          .first('id')
      )
        return;
      if (
        await trx('assessment_question_attempts')
          .where({ assessment_id: assessment.id })
          .first('id')
      )
        return;

      for (const question of item.questions) {
        const [record] = await trx('assessment_questions')
          .insert({
            assessment_id: assessment.id,
            question: question.question,
            type: question.type,
            correct_answer: question.correctAnswer ?? null,
          })
          .returning('id');

        if (question.options?.length) {
          await trx('assessment_question_options').insert(
            question.options.map((option) => ({
              assessment_question_id: record.id,
              description: option.description,
              is_correct: option.isCorrect,
            })),
          );
        }
      }
    });
  }
}
