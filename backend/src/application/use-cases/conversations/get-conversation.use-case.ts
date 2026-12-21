import type {
  ConversationDetail,
  LeadEvent,
  Message,
  QuickReply,
  Task,
} from '../../../domain/entities/crm';
import type { AccessContext, TeamMember } from '../../../domain/entities/identity';
import { NotFoundError } from '../../../domain/errors/domain-error';
import type { ConversationRepository } from '../../../domain/repositories/conversation.repository';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import type { TaskRepository } from '../../../domain/repositories/task.repository';
import type { UserRepository } from '../../../domain/repositories/user.repository';
import { assertBrandInternalAccess } from '../../services/access';

export interface ConversationWorkspace {
  conversation: ConversationDetail;
  messages: Message[];
  tasks: Task[];
  events: LeadEvent[];
  quickReplies: QuickReply[];
  team: TeamMember[];
}

export class GetConversationUseCase {
  constructor(
    private readonly conversationRepository: ConversationRepository,
    private readonly leadRepository: LeadRepository,
    private readonly taskRepository: TaskRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(ctx: AccessContext, conversationId: string): Promise<ConversationWorkspace> {
    const conversation = await this.conversationRepository.findDetailById(conversationId);
    if (!conversation) throw new NotFoundError('Conversa não encontrada.');
    assertBrandInternalAccess(ctx, conversation.brandId);

    const [messages, quickReplies, team, tasks, events] = await Promise.all([
      this.conversationRepository.listMessages(conversation.id, conversation.brandId),
      this.conversationRepository.listQuickReplies(conversation.brandId),
      this.userRepository.findAssignableForBrand(conversation.brandId),
      conversation.leadId
        ? this.taskRepository.listByLead(conversation.leadId, conversation.brandId)
        : Promise.resolve([]),
      conversation.leadId
        ? this.leadRepository.listEventsByLead(conversation.leadId, conversation.brandId, 20)
        : Promise.resolve([]),
    ]);

    return { conversation, messages, tasks, events, quickReplies, team };
  }
}
