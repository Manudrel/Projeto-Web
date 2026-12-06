export enum AssessmentType {
  MODULE = 'MODULE',
  FINAL = 'FINAL',
}

export interface Assessment {
  id: number;
  courseId: number;
  moduleId: number | null;
  title: string;
  type: AssessmentType;
  minScoreToPass: number;
  maxAttempts: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface AssessmentAttempt {
  id: number;
  enrollmentId: number;
  assessmentId: number;
  score: number | null;
  isApproved: boolean | null;
  attemptNumber: number;
  updatedAt: Date;
  createdAt: Date;
}

export enum QuestionType {
  DISCURSIVE = 'DISCURSIVE',
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
}

export interface AssessmentQuestion {
  id: number;
  assessmentId: number;
  question: string;
  type: QuestionType;
  correctAnswer: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssessmentQuestionOption {
  id: number;
  assessmentQuestionId: number;
  description: string;
  isCorrect: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AssessmentQuestionAttempt {
  id: number;
  assessmentAttemptId: number;
  assessmentQuestionId: number;
  optionId: number | null;
  answer: string | null;
  isCorrect: boolean | null;
  createdAt: Date;
  updatedAt: Date;
}
