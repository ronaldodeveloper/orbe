import type { Lead } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError, ValidationError } from '../../../domain/errors/domain-error';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import type { UserRepository } from '../../../domain/repositories/user.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import type { RealtimeGateway } from '../../../domain/gateways/realtime.gateway';
import { assertBrandInternalAccess } from '../../services/access';

export interface CreateLeadDto {
  brandId: string;
  name: string;
  phone: string;
  email?: string | null;
  document?: string | null;
  estimatedValue?: number;
  stageId?: string;
  assignedUserId?: string | null;
  tags?: string[];
}

export class CreateLeadUseCase {
  constructor(
    private readonly leadRepository: LeadRepository,
    private readonly userRepository: UserRepository,
    private readonly realtime: RealtimeGateway,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(ctx: AccessContext, input: CreateLeadDto, ip?: string): Promise<Lead> {
    assertBrandInternalAccess(ctx, input.brandId);

    const phone = input.phone.replace(/\D/g, '');
    if (phone.length < 10) throw new ValidationError('Informe um WhatsApp válido com DDD.');
    if (input.estimatedValue !== undefined && input.estimatedValue < 0) {
      throw new ValidationError('O valor estimado não pode ser negativo.');
    }

    const pipeline = await this.leadRepository.findDefaultPipeline(input.brandId);
    if (!pipeline) throw new NotFoundError('Nenhum funil configurado para esta marca.');

    let stage = await this.leadRepository.findFirstStage(pipeline.id);
    if (input.stageId) {
      const requested = await this.leadRepository.findStageById(input.stageId);
      if (!requested || requested.brandId !== input.brandId || requested.pipelineId !== pipeline.id) {
        throw new ValidationError('Etapa inválida para esta marca.');
      }
      if (requested.isLost) throw new ValidationError('Novos leads não podem nascer na etapa de perda.');
      stage = requested;
    }
    if (!stage) throw new NotFoundError('O funil desta marca ainda não possui etapas.');

    if (input.assignedUserId) {
      const user = await this.userRepository.findById(input.assignedUserId);
      if (!user || !user.isActive || user.role === 'PARTNER') {
        throw new ValidationError('Responsável inválido.');
      }
      if (user.role !== 'SUPER_ADMIN' && !user.brandIds.includes(input.brandId)) {
        throw new ValidationError('O responsável escolhido não tem acesso a esta marca.');
      }
    }

    const contact = await this.leadRepository.upsertContact({
      brandId: input.brandId,
      name: input.name.trim(),
      phone,
      email: input.email?.trim() || null,
      document: input.document?.trim() || null,
      tags: input.tags?.length ? input.tags : ['Novo lead'],
    });

    const status = stage.isWon ? 'WON' : 'OPEN';
    const lead = await this.leadRepository.createLead({
      brandId: input.brandId,
      contactId: contact.id,
      pipelineId: pipeline.id,
      stageId: stage.id,
      assignedUserId: input.assignedUserId ?? null,
      estimatedValue: input.estimatedValue ?? 0,
    });

    await this.leadRepository.addEvent({
      brandId: input.brandId,
      leadId: lead.id,
      userId: ctx.userId,
      eventType: 'LEAD_CREATED',
      description: `Lead cadastrado manualmente na etapa "${stage.name}"`,
      payload: { stageId: stage.id, source: 'manual' },
    });

    this.realtime.emitLeadUpdated({ brandId: input.brandId, lead });
    await this.auditRepository.record({
      brandId: input.brandId,
      userId: ctx.userId,
      action: 'LEAD_CREATED',
      entityType: 'lead',
      entityId: lead.id,
      payload: { name: lead.contactName, estimatedValue: lead.estimatedValue, stage: stage.name, status },
      ip,
    });

    return lead;
  }
}
