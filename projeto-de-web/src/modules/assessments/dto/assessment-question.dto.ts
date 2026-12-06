import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { QuestionType } from '../assessment.entity.js';

class AssessmentOptionDto {
  @ApiProperty({ maxLength: 300 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  description: string;

  @ApiProperty()
  @IsBoolean()
  isCorrect: boolean;
}

export class SaveAssessmentQuestionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  question: string;

  @ApiProperty({ enum: QuestionType })
  @IsEnum(QuestionType)
  type: QuestionType;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Resposta de referência da questão discursiva',
  })
  @IsOptional()
  @IsString()
  correctAnswer?: string | null;

  @ApiPropertyOptional({
    type: [AssessmentOptionDto],
    description: 'Lista completa de alternativas da questão objetiva',
  })
  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => AssessmentOptionDto)
  options?: AssessmentOptionDto[];
}

export class SubmitAssessmentAnswerDto {
  @ApiPropertyOptional({
    description: 'ID da alternativa selecionada em questão objetiva',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  optionId?: number;

  @ApiPropertyOptional({ description: 'Texto da resposta discursiva' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  answer?: string;
}

export class GradeAssessmentAnswerDto {
  @ApiProperty({ description: 'Indica se a resposta discursiva está correta' })
  @IsBoolean()
  isCorrect: boolean;
}
