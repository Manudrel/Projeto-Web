import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  HttpCode,
  Put,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AssessmentsService } from './assessments.service.js';
import { CreateAssessmentAttemptDto } from './dto/create-assessment-attempt.dto.js';
import { CreateAssessmentDto } from './dto/create-assessment.dto.js';
import { ListAssessmentsDto } from './dto/list-assessments.dto.js';
import { UpdateAssessmentDto } from './dto/update-assessment.dto.js';

import {
  GradeAssessmentAnswerDto,
  SaveAssessmentQuestionDto,
  SubmitAssessmentAnswerDto,
} from './dto/assessment-question.dto.js';

const idPipe = new ParseIntPipe({
  exceptionFactory: () => new BadRequestException('O id deve ser um número'),
});

@ApiTags('Avaliações')
@ApiBearerAuth()
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Get()
  @RequirePermissions('assessments:read')
  @ApiOperation({ summary: 'Listar avaliações cadastradas' })
  @ApiOkResponse({ description: 'Lista de avaliações retornada com sucesso' })
  @ApiBadRequestResponse({ description: 'Filtros de busca inválidos' })
  findAll(@Query() filters: ListAssessmentsDto) {
    return this.assessmentsService.findAll(filters);
  }

  @Get(':id')
  @RequirePermissions('assessments:read')
  @ApiOperation({ summary: 'Buscar avaliação por id' })
  @ApiOkResponse({ description: 'Avaliação encontrada com sucesso' })
  @ApiBadRequestResponse({ description: 'O id deve ser um número' })
  @ApiNotFoundResponse({ description: 'Avaliação não encontrada' })
  findById(@Param('id', idPipe) id: number) {
    return this.assessmentsService.findById(id);
  }

  @Post()
  @RequirePermissions('assessments:create')
  @ApiOperation({ summary: 'Criar nova avaliação para um curso ou módulo' })
  @ApiCreatedResponse({ description: 'Avaliação criada com sucesso' })
  @ApiBadRequestResponse({ description: 'Dados de criação inválidos' })
  @ApiNotFoundResponse({ description: 'Curso ou módulo não encontrado' })
  @ApiForbiddenResponse({
    description:
      'Apenas o instrutor responsável pelo curso ou administrador pode criar avaliações',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'O módulo informado não pertence ao curso indicado ou o tipo exige moduleId',
  })
  create(
    @Body() data: CreateAssessmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.create(data, user);
  }

  @Patch(':id')
  @RequirePermissions('assessments:update')
  @ApiOperation({ summary: 'Atualizar avaliação existente' })
  @ApiOkResponse({ description: 'Avaliação atualizada com sucesso' })
  @ApiBadRequestResponse({ description: 'Dados inválidos ou id inválido' })
  @ApiNotFoundResponse({ description: 'Avaliação ou módulo não encontrado' })
  @ApiForbiddenResponse({
    description:
      'Apenas o instrutor responsável pelo curso ou administrador pode alterar avaliações',
  })
  @ApiUnprocessableEntityResponse({
    description: 'O módulo informado não pertence ao curso da avaliação',
  })
  update(
    @Param('id', idPipe) id: number,
    @Body() data: UpdateAssessmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.update(id, data, user);
  }

  @Post(':id/attempts')
  @RequirePermissions('assessments:attempt')
  @ApiOperation({
    summary: 'Iniciar tentativa de avaliação',
    description:
      'Matrículas ativas permitem tentativas. Matrículas concluídas permitem tentativas na avaliação final.',
  })
  @ApiCreatedResponse({
    description: 'Tentativa iniciada com nota e aprovação pendentes',
  })
  @ApiBadRequestResponse({ description: 'Dados inválidos ou id inválido' })
  @ApiNotFoundResponse({ description: 'Avaliação ou matrícula não encontrada' })
  @ApiForbiddenResponse({
    description:
      'Apenas o aluno dono da matrícula ou administrador pode realizar a tentativa',
  })
  @ApiConflictResponse({
    description: 'A matrícula já possui uma tentativa aprovada ou pendente',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'Matrícula inválida, limite de tentativas atingido ou avaliação sem questões',
  })
  createAttempt(
    @Param('id', idPipe) id: number,
    @Body() data: CreateAssessmentAttemptDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.createAttempt(id, data, user);
  }

  @Get(':id/attempts')
  @RequirePermissions('assessments:read')
  @ApiOperation({ summary: 'Listar tentativas de uma avaliação' })
  @ApiOkResponse({ description: 'Tentativas listadas com sucesso' })
  @ApiBadRequestResponse({ description: 'O id deve ser um número' })
  @ApiForbiddenResponse({
    description:
      'Apenas o instrutor responsável pelo curso, o próprio aluno ou administrador pode consultar tentativas',
  })
  @ApiNotFoundResponse({ description: 'Avaliação não encontrada' })
  findAttempts(
    @Param('id', idPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.findAttempts(id, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('assessments:delete')
  @ApiOperation({ summary: 'Excluir avaliação sem tentativas' })
  @ApiNoContentResponse()
  @ApiConflictResponse({
    description: 'A avaliação possui histórico de tentativas',
  })
  delete(
    @Param('id', idPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.delete(id, user);
  }

  @Get(':id/questions')
  @RequirePermissions('assessments:read')
  @ApiOperation({
    summary:
      'Listar questões e alternativas. O gabarito é exclusivo da gestão do curso',
  })
  findQuestions(
    @Param('id', idPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.findQuestions(id, user);
  }

  @Post(':id/questions')
  @RequirePermissions('assessments:update')
  @ApiOperation({ summary: 'Criar questão com suas alternativas' })
  @ApiUnprocessableEntityResponse({
    description: 'Questão ou alternativas incompatíveis com o tipo',
  })
  createQuestion(
    @Param('id', idPipe) id: number,
    @Body() data: SaveAssessmentQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.saveQuestion(id, data, user);
  }

  @Put(':id/questions/:questionId')
  @RequirePermissions('assessments:update')
  @ApiOperation({ summary: 'Substituir questão e sua lista de alternativas' })
  @ApiConflictResponse({
    description: 'A avaliação já possui tentativas com respostas individuais',
  })
  updateQuestion(
    @Param('id', idPipe) id: number,
    @Param('questionId', idPipe) questionId: number,
    @Body() data: SaveAssessmentQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.saveQuestion(id, data, user, questionId);
  }

  @Delete(':id/questions/:questionId')
  @HttpCode(204)
  @RequirePermissions('assessments:update')
  @ApiOperation({ summary: 'Excluir questão e suas alternativas' })
  @ApiNoContentResponse()
  @ApiConflictResponse({
    description: 'A avaliação já possui tentativas com respostas individuais',
  })
  deleteQuestion(
    @Param('id', idPipe) id: number,
    @Param('questionId', idPipe) questionId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.deleteQuestion(id, questionId, user);
  }

  @Get(':id/attempts/:attemptId')
  @RequirePermissions('assessments:read')
  @ApiOperation({ summary: 'Consultar tentativa e respostas registradas' })
  findAttemptDetails(
    @Param('id', idPipe) id: number,
    @Param('attemptId', idPipe) attemptId: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.findAttemptDetails(id, attemptId, user);
  }

  @Post(':id/attempts/:attemptId/answers/:questionId')
  @RequirePermissions('assessments:attempt')
  @ApiOperation({
    summary:
      'Registrar resposta individual e corrigir automaticamente questões objetivas',
  })
  @ApiConflictResponse({
    description: 'A questão já foi respondida ou a tentativa foi concluída',
  })
  @ApiUnprocessableEntityResponse({
    description: 'Resposta inválida para a questão',
  })
  submitAnswer(
    @Param('id', idPipe) id: number,
    @Param('attemptId', idPipe) attemptId: number,
    @Param('questionId', idPipe) questionId: number,
    @Body() data: SubmitAssessmentAnswerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.submitAnswer(
      id,
      attemptId,
      questionId,
      data,
      user,
    );
  }

  @Patch(':id/attempts/:attemptId/answers/:questionId')
  @RequirePermissions('assessments:update')
  @ApiOperation({
    summary:
      'Corrigir resposta discursiva e finalizar a nota quando todas as questões estiverem corrigidas',
  })
  @ApiConflictResponse({ description: 'A resposta já foi corrigida' })
  gradeAnswer(
    @Param('id', idPipe) id: number,
    @Param('attemptId', idPipe) attemptId: number,
    @Param('questionId', idPipe) questionId: number,
    @Body() data: GradeAssessmentAnswerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.assessmentsService.gradeAnswer(
      id,
      attemptId,
      questionId,
      data.isCorrect,
      user,
    );
  }
}
