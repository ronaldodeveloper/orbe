import type { Task } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import type { TaskRepository } from '../../../domain/repositories/task.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { assertBrandInternalAccess } from '../../services/access';

export interface UpdateTaskDto {
  completed?: boolean;
  title?: string;
  dueAt?: Date;
}

export class UpdateTaskUseCase {
  constructor(
    private readonly taskRepository: TaskRepository,
    private readonly leadRepository: LeadRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, taskId: string, input: UpdateTaskDto, ip?: string): Promise<Task> {
    const existing = await this.taskRepository.findById(taskId);
    if (!existing) throw new NotFoundError('Tarefa não encontrada.');
    assertBrandInternalAccess(ctx, existing.brandId);

    if (input.dueAt && Number.isNaN(input.dueAt.getTime())) {
      throw new ValidationError('Data de retorno inválida.');
    }
    if (input.title !== undefined && input.title.trim().length === 0) {
      throw new ValidationError('O título da tarefa não pode ficar vazio.');
    }

    const updated = await this.taskRepository.update(taskId, existing.brandId, {
      ...(input.completed !== undefined ? { completed: input.completed } : {}),
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.dueAt !== undefined ? { dueAt: input.dueAt } : {}),
    });
    if (!updated) throw new NotFoundError('Tarefa não encontrada.');

    if (input.completed !== undefined && input.completed !== Boolean(existing.completedAt)) {
      await this.leadRepository.addEvent({
        brandId: existing.brandId,
        leadId: existing.leadId,
        userId: ctx.userId,
        eventType: input.completed ? 'TASK_COMPLETED' : 'TASK_REOPENED',
        description: input.completed
          ? `Follow-up concluído: ${updated.title}`
          : `Follow-up reaberto: ${updated.title}`,
        payload: { taskId: updated.id },
      });
      await this.auditRepository.record({
        brandId: existing.brandId,
        userId: ctx.userId,
        action: input.completed ? 'TASK_COMPLETED' : 'TASK_REOPENED',
        entityType: 'task',
        entityId: updated.id,
        payload: { leadId: existing.leadId, title: updated.title },
        ip,
      });
    }

    return updated;
  }
}
