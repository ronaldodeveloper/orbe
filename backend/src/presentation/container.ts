import type { AuthRepository } from '../domain/repositories/auth.repository';
import type { BrandRepository } from '../domain/repositories/brand.repository';
import type { ChannelRepository } from '../domain/repositories/channel.repository';
import type { ConversationRepository } from '../domain/repositories/conversation.repository';
import type { LeadRepository } from '../domain/repositories/lead.repository';
import type { TaskRepository } from '../domain/repositories/task.repository';
import type { UserRepository } from '../domain/repositories/user.repository';
import type { AuditRepository, ReportRepository } from '../domain/repositories/report.repository';
import type { TeamRepository } from '../domain/repositories/team.repository';
import type { PasswordHasher, TokenService } from '../domain/gateways/token.service';
import type { RealtimeGateway } from '../domain/gateways/realtime.gateway';

import { PostgresAuthRepository } from '../infrastructure/repositories/postgres-auth.repository';
import { PostgresBrandRepository } from '../infrastructure/repositories/postgres-brand.repository';
import { PostgresChannelRepository } from '../infrastructure/repositories/postgres-channel.repository';
import { PostgresConversationRepository } from '../infrastructure/repositories/postgres-conversation.repository';
import { PostgresLeadRepository } from '../infrastructure/repositories/postgres-lead.repository';
import { PostgresTaskRepository } from '../infrastructure/repositories/postgres-task.repository';
import { PostgresUserRepository } from '../infrastructure/repositories/postgres-user.repository';
import { PostgresTeamRepository } from '../infrastructure/repositories/postgres-team.repository';
import {
  PostgresAuditRepository,
  PostgresReportRepository,
} from '../infrastructure/repositories/postgres-report.repository';
import { BcryptPasswordHasher } from '../infrastructure/security/bcrypt.hasher';
import { JwtTokenService } from '../infrastructure/security/jwt.token.service';
import { WhatsAppCloudAdapter } from '../infrastructure/gateways/whatsapp/whatsapp-cloud.adapter';
import { OpenAiCompatibleGateway } from '../infrastructure/gateways/ai/openai-compatible.gateway';
import { ViaCepGateway } from '../infrastructure/gateways/integrations/viacep.gateway';

import { LoginUseCase } from '../application/use-cases/auth/login.use-case';
import { RefreshSessionUseCase } from '../application/use-cases/auth/refresh-session.use-case';
import { LogoutUseCase } from '../application/use-cases/auth/logout.use-case';
import { GetMeUseCase } from '../application/use-cases/auth/get-me.use-case';
import { ListBrandsUseCase } from '../application/use-cases/brands/list-brands.use-case';
import { CreateBrandUseCase } from '../application/use-cases/brands/create-brand.use-case';
import { UpdateBrandUseCase } from '../application/use-cases/brands/update-brand.use-case';
import { UpdateAiConfigUseCase } from '../application/use-cases/brands/update-ai-config.use-case';
import { ListChannelsUseCase } from '../application/use-cases/channels/list-channels.use-case';
import { UpdateChannelStatusUseCase } from '../application/use-cases/channels/update-channel-status.use-case';
import { ListConversationsUseCase } from '../application/use-cases/conversations/list-conversations.use-case';
import { GetConversationUseCase } from '../application/use-cases/conversations/get-conversation.use-case';
import { SendMessageUseCase } from '../application/use-cases/conversations/send-message.use-case';
import { UpdateConversationUseCase } from '../application/use-cases/conversations/update-conversation.use-case';
import { MarkConversationReadUseCase } from '../application/use-cases/conversations/mark-conversation-read.use-case';
import { ReceiveWhatsAppWebhookUseCase } from '../application/use-cases/conversations/receive-whatsapp-webhook.use-case';
import { GetPipelineBoardUseCase } from '../application/use-cases/leads/get-pipeline-board.use-case';
import { UpdateLeadUseCase } from '../application/use-cases/leads/update-lead.use-case';
import { CreateLeadUseCase } from '../application/use-cases/leads/create-lead.use-case';
import { ListContactsUseCase } from '../application/use-cases/leads/list-contacts.use-case';
import { UpdateContactUseCase } from '../application/use-cases/leads/update-contact.use-case';
import { CreateTaskUseCase } from '../application/use-cases/tasks/create-task.use-case';
import { UpdateTaskUseCase } from '../application/use-cases/tasks/update-task.use-case';
import { GetReportSummaryUseCase } from '../application/use-cases/reports/get-report-summary.use-case';
import { ListAuditLogsUseCase } from '../application/use-cases/reports/list-audit-logs.use-case';
import { LookupCepUseCase } from '../application/use-cases/integrations/lookup-cep.use-case';
import { GetPortalOverviewUseCase } from '../application/use-cases/portal/get-portal-overview.use-case';
import { SuggestReplyUseCase } from '../application/use-cases/ai/suggest-reply.use-case';
import { ListTeamUsersUseCase } from '../application/use-cases/team/list-team-users.use-case';
import { CreateTeamUserUseCase } from '../application/use-cases/team/create-team-user.use-case';
import { UpdateTeamUserUseCase } from '../application/use-cases/team/update-team-user.use-case';
import { DeleteTeamUserUseCase } from '../application/use-cases/team/delete-team-user.use-case';

import { AuthController } from './http/controllers/auth.controller';
import { BrandController } from './http/controllers/brand.controller';
import { ChannelController } from './http/controllers/channel.controller';
import { ConversationController } from './http/controllers/conversation.controller';
import { WebhookController } from './http/controllers/webhook.controller';
import { LeadController } from './http/controllers/lead.controller';
import { TaskController } from './http/controllers/task.controller';
import { TeamController } from './http/controllers/team.controller';
import {
  AiController,
  IntegrationController,
  PortalController,
  ReportController,
  UploadController,
} from './http/controllers/misc.controller';

export interface AppContainer {
  authRepository: AuthRepository;
  brandRepository: BrandRepository;
  channelRepository: ChannelRepository;
  conversationRepository: ConversationRepository;
  leadRepository: LeadRepository;
  taskRepository: TaskRepository;
  userRepository: UserRepository;
  auditRepository: AuditRepository;
  reportRepository: ReportRepository;
  tokenService: TokenService;
  passwordHasher: PasswordHasher;
  authController: AuthController;
  brandController: BrandController;
  channelController: ChannelController;
  conversationController: ConversationController;
  webhookController: WebhookController;
  leadController: LeadController;
  taskController: TaskController;
  reportController: ReportController;
  integrationController: IntegrationController;
  portalController: PortalController;
  aiController: AiController;
  uploadController: UploadController;
  teamRepository: TeamRepository;
  teamController: TeamController;
}

export function buildContainer(realtime: RealtimeGateway): AppContainer {
  // ── Infraestrutura ─────────────────────────────────────────────────────────
  const authRepository = new PostgresAuthRepository();
  const brandRepository = new PostgresBrandRepository();
  const channelRepository = new PostgresChannelRepository();
  const conversationRepository = new PostgresConversationRepository();
  const leadRepository = new PostgresLeadRepository();
  const taskRepository = new PostgresTaskRepository();
  const userRepository = new PostgresUserRepository();
  const auditRepository = new PostgresAuditRepository();
  const reportRepository = new PostgresReportRepository();
  const teamRepository = new PostgresTeamRepository();

  const tokenService = new JwtTokenService();
  const passwordHasher = new BcryptPasswordHasher();
  const whatsappGateway = new WhatsAppCloudAdapter();
  const aiGateway = new OpenAiCompatibleGateway();
  const cepGateway = new ViaCepGateway();

  // ── Casos de uso ───────────────────────────────────────────────────────────
  const authController = new AuthController(
    new LoginUseCase(authRepository, passwordHasher, tokenService, auditRepository),
    new RefreshSessionUseCase(authRepository, tokenService),
    new LogoutUseCase(authRepository, auditRepository),
    new GetMeUseCase(authRepository),
  );

  const brandController = new BrandController(
    new ListBrandsUseCase(brandRepository),
    new CreateBrandUseCase(brandRepository, auditRepository),
    new UpdateBrandUseCase(brandRepository, auditRepository),
    new UpdateAiConfigUseCase(brandRepository, auditRepository),
  );

  const channelController = new ChannelController(
    new ListChannelsUseCase(channelRepository),
    new UpdateChannelStatusUseCase(channelRepository, auditRepository, realtime),
  );

  const conversationController = new ConversationController(
    new ListConversationsUseCase(conversationRepository),
    new GetConversationUseCase(conversationRepository, leadRepository, taskRepository, userRepository),
    new SendMessageUseCase(
      conversationRepository,
      channelRepository,
      leadRepository,
      whatsappGateway,
      realtime,
      auditRepository,
    ),
    new UpdateConversationUseCase(
      conversationRepository,
      userRepository,
      leadRepository,
      realtime,
      auditRepository,
    ),
    new MarkConversationReadUseCase(conversationRepository, realtime),
  );

  const webhookController = new WebhookController(
    channelRepository,
    new ReceiveWhatsAppWebhookUseCase(
      channelRepository,
      brandRepository,
      conversationRepository,
      leadRepository,
      realtime,
    ),
  );

  const leadController = new LeadController(
    new GetPipelineBoardUseCase(leadRepository),
    new UpdateLeadUseCase(leadRepository, userRepository, realtime, auditRepository),
    new CreateLeadUseCase(leadRepository, userRepository, realtime, auditRepository),
    new ListContactsUseCase(leadRepository),
    new UpdateContactUseCase(leadRepository, auditRepository),
  );

  const taskController = new TaskController(
    new CreateTaskUseCase(taskRepository, leadRepository, userRepository, auditRepository),
    new UpdateTaskUseCase(taskRepository, leadRepository, auditRepository),
  );

  const reportController = new ReportController(
    new GetReportSummaryUseCase(reportRepository),
    new ListAuditLogsUseCase(auditRepository),
  );

  const integrationController = new IntegrationController(new LookupCepUseCase(cepGateway));

  const portalController = new PortalController(new GetPortalOverviewUseCase(brandRepository, leadRepository));

  const aiController = new AiController(new SuggestReplyUseCase(conversationRepository, aiGateway));

  const uploadController = new UploadController();

  const teamController = new TeamController(
    new ListTeamUsersUseCase(teamRepository),
    new CreateTeamUserUseCase(teamRepository, passwordHasher, auditRepository),
    new UpdateTeamUserUseCase(teamRepository, passwordHasher, authRepository, auditRepository),
    new DeleteTeamUserUseCase(teamRepository, authRepository, auditRepository),
  );

  return {
    authRepository,
    brandRepository,
    channelRepository,
    conversationRepository,
    leadRepository,
    taskRepository,
    userRepository,
    auditRepository,
    reportRepository,
    tokenService,
    passwordHasher,
    authController,
    brandController,
    channelController,
    conversationController,
    webhookController,
    leadController,
    taskController,
    reportController,
    integrationController,
    portalController,
    aiController,
    uploadController,
    teamRepository,
    teamController,
  };
}
