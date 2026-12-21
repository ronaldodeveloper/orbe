import type { Lead, LeadStatus } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import type { LeadPatch, LeadRepository } from '../../../domain/repositories/lead.repository';
import type { UserRepository } from '../../../domain/repositories/user.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import type { RealtimeGateway } from '../../../domain/gateways/realtime.gateway';
import { assertBrandInternalAccess } from '../../services/access';

export interface UpdateLeadDto {
  stageId?: string;
  assignedUserId?: string | null;
  estimatedValue?: number;
  status?: LeadStatus;
  lossReason?: string | null;
}

export class UpdateLeadUseCase {
  constructor(
    private readonly leadRepository: LeadRepository,
    private readonly userRepository: UserRepository,
    private readonly realtime: RealtimeGateway,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, leadId: string, input: UpdateLeadDto, ip?: string): Promise<Lead> {
    const lead = await this.leadRepository.findLeadById(leadId);
    if (!lead) throw new NotFoundError('Lead não encontrado.');
    assertBrandInternalAccess(ctx, lead.brandId);

    const patch: LeadPatch = {};
    let targetStageName = lead.stageName;
    let stageChanged = false;
    let lossReasonForEvent: string | null = null;

    if (input.stageId !== undefined) {
      const stage = await this.leadRepository.findStageById(input.stageId);
      if (!stage || stage.brandId !== lead.brandId || stage.pipelineId !== lead.pipelineId) {
        throw new ValidationError('Etapa inválida para o funil deste lead.');
      }
      stageChanged = stage.id !== lead.stageId;
      targetStageName = stage.name;
      patch.stageId = stage.id;

      const nextStatus: LeadStatus = stage.isLost ? 'LOST' : stage.isWon ? 'WON' : 'OPEN';
      if (input.status && input.status !== nextStatus) {
        throw new ValidationError('O status do lead é definido pela etapa escolhida.');
      }
      patch.status = nextStatus;

      if (nextStatus === 'LOST') {
        const reason = (input.lossReason ?? (stage.id === lead.stageId ? lead.lossReason : null) ?? '').trim();
        if (!reason) {
          throw new ValidationError('Informe o motivo de perda para marcar o lead como perdido.');
        }
        patch.lossReason = reason;
        lossReasonForEvent = reason;
      } else {
        patch.lossReason = null;
      }
    } else if (input.status === 'LOST') {
      const lostStage = await this.leadRepository.findLostStage(lead.pipelineId);
      if (!lostStage) throw new ValidationError('O funil desta marca não possui uma etapa de perda configurada.');
      const reason = (input.lossReason ?? '').trim();
      if (!reason) {
        throw new ValidationError('Informe o motivo de perda para marcar o lead como perdido.');
      }
      stageChanged = lostStage.id !== lead.stageId;
      targetStageName = lostStage.name;
      patch.stageId = lostStage.id;
      patch.status = 'LOST';
      patch.lossReason = reason;
      lossReasonForEvent = reason;
    } else if (input.status === 'WON') {
      throw new ValidationError('Mova o lead para a etapa de ganho do funil.');
    } else if (input.lossReason !== undefined) {
      patch.lossReason = input.lossReason?.trim() || null;
    }

    let assigneeName: string | null | undefined;
    if (input.assignedUserId !== undefined) {
      if (input.assignedUserId !== null) {
        const user = await this.userRepository.findById(input.assignedUserId);
        if (!user || !user.isActive || user.role === 'PARTNER') {
          throw new ValidationError('Responsável inválido.');
        }
        if (user.role !== 'SUPER_ADMIN' && !user.brandIds.includes(lead.brandId)) {
          throw new ValidationError('O responsável escolhido não tem acesso a esta marca.');
        }
        assigneeName = user.name;
      } else {
        assigneeName = null;
      }
      patch.assignedUserId = input.assignedUserId;
    }

    if (input.estimatedValue !== undefined) {
      if (!Number.isFinite(input.estimatedValue) || input.estimatedValue < 0) {
        throw new ValidationError('O valor estimado não pode ser negativo.');
      }
      patch.estimatedValue = input.estimatedValue;
    }

    await this.leadRepository.updateLead(lead.id, patch);
    const updated = await this.leadRepository.findLeadById(lead.id);
    if (!updated) throw new NotFoundError('Lead não encontrado.');

    if (stageChanged) {
      const eventType =
        updated.status === 'LOST' ? 'LEAD_LOST' : updated.status === 'WON' ? 'LEAD_WON' : 'STAGE_CHANGED';
      const description =
        updated.status === 'LOST'
          ? `Lead marcado como perdido (${updated.stageName}): ${lossReasonForEvent}`
          : updated.status === 'WON'
            ? `Lead convertido em Ganho (${updated.stageName})`
            : `Etapa alterada de "${lead.stageName}" para "${updated.stageName}"`;
      await this.leadRepository.addEvent({
        brandId: lead.brandId,
        leadId: lead.id,
        userId: ctx.userId,
        eventType,
        description,
        payload: {
          fromStageId: lead.stageId,
          toStageId: updated.stageId,
          fromStatus: lead.status,
          toStatus: updated.status,
          ...(lossReasonForEvent ? { lossReason: lossReasonForEvent } : {}),
        },
      });
    } else if (patch.lossReason !== undefined && updated.status === 'LOST') {
      await this.leadRepository.addEvent({
        brandId: lead.brandId,
        leadId: lead.id,
        userId: ctx.userId,
        eventType: 'LOSS_REASON_UPDATED',
        description: `Motivo de perda atualizado: ${updated.lossReason}`,
        payload: { lossReason: updated.lossReason },
      });
    }

    if (patch.assignedUserId !== undefined) {
      await this.leadRepository.addEvent({
        brandId: lead.brandId,
        leadId: lead.id,
        userId: ctx.userId,
        eventType: 'ASSIGNED',
        description: assigneeName ? `Lead atribuído a ${assigneeName}` : 'Lead devolvido para a fila geral',
        payload: { assignedUserId: patch.assignedUserId },
      });
    }

    this.realtime.emitLeadUpdated({ brandId: lead.brandId, lead: updated });

    await this.auditRepository.record({
      brandId: lead.brandId,
      userId: ctx.userId,
      action: 'LEAD_UPDATED',
      entityType: 'lead',
      entityId: lead.id,
      payload: {
        ...(patch.stageId ? { fromStage: lead.stageName, toStage: updated.stageName } : {}),
        ...(patch.status ? { status: updated.status } : {}),
        ...(patch.lossReason ? { lossReason: updated.lossReason } : {}),
      },
      ip,
    });

    return updated;
  }
}
