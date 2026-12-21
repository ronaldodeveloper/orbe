import type { Task } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import type { TaskRepository } from '../../../domain/repositories/task.repository';
import type { UserRepository } from '../../../domain/repositories/user.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { assertBrandInternalAccess } from '../../services/access';

export interface CreateTaskDto {
  brandId: string;
  leadId: string;
  title: string;
  dueAt: Date;
  assignedUserId?: string | null;
}

export class CreateTaskUseCase {
  constructor(
    private readonly taskRepository: TaskRepository,
    private readonly leadRepository: LeadRepository,
    private readonly userRepository: UserRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, input: CreateTaskDto, ip?: string): Promise<Task> {
    assertBrandInternalAccess(ctx, input.brandId);
    const lead = await this.leadRepository.findLeadById(input.leadId);
    if (!lead || lead.brandId !== input.brandId) throw new NotFoundError('Lead não encontrado.');
    if (Number.isNaN(input.dueAt.getTime())) throw new ValidationError('Data de retorno inválida.');

    const assignedUserId = input.assignedUserId ?? lead.assignedUserId ?? ctx.userId;
    const assignee = await this.userRepository.findById(assignedUserId);
    if (!assignee || !assignee.isActive || assignee.role === 'PARTNER') {
      throw new ValidationError('Responsável inválido para a tarefa.');
    }
    if (assignee.role !== 'SUPER_ADMIN' && !assignee.brandIds.includes(input.brandId)) {
      throw new ValidationError('O responsável não tem acesso a esta marca.');
    }

    const task = await this.taskRepository.create({
      brandId: input.brandId,
      leadId: input.leadId,
      assignedUserId,
      title: input.title.trim(),
      dueAt: input.dueAt,
      createdBy: ctx.userId,
    });

    await this.leadRepository.addEvent({
      brandId: input.brandId,
      leadId: input.leadId,
      userId: ctx.userId,
      eventType: 'TASK_CREATED',
      description: `Follow-up agendado: ${task.title}`,
      payload: { taskId: task.id, dueAt: task.dueAt.toISOString() },
    });

    await this.auditRepository.record({
      brandId: input.brandId,
      userId: ctx.userId,
      action: 'TASK_CREATED',
      entityType: 'task',
      entityId: task.id,
      payload: { leadId: task.leadId, title: task.title, dueAt: task.dueAt.toISOString() },
      ip,
    });

    return task;
  }
}
