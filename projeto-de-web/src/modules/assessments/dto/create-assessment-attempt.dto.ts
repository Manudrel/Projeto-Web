import { ApiProperty } from '@nestjs/swagger';

import { IsInt, Min } from 'class-validator';

export class CreateAssessmentAttemptDto {
  @ApiProperty({
    description: 'ID da matrícula ativa do aluno no curso',
    example: 1,
  })
  @IsInt({ message: 'O enrollmentId deve ser um número inteiro' })
  @Min(1, { message: 'O enrollmentId deve ser maior que zero' })
  enrollmentId: number;
}
