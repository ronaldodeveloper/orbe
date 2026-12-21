import type { ContactRecord } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError } from '../../../domain/errors/domain-error';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { assertBrandInternalAccess } from '../../services/access';

export interface UpdateContactDto {
  name?: string;
  email?: string | null;
  document?: string | null;
  customData?: Record<string, unknown>;
  tags?: string[];
}

export class UpdateContactUseCase {
  constructor(
    private readonly leadRepository: LeadRepository,
    private readonly auditRepository: AuditRepository,
  ) {}

  async execute(
    ctx: AccessContext,
    contactId: string,
    input: UpdateContactDto,
    ip?: string,
  ): Promise<ContactRecord> {
    const existing = await this.leadRepository.findContactById(contactId);
    if (!existing) throw new NotFoundError('Contato não encontrado.');
    assertBrandInternalAccess(ctx, existing.brandId);

    const mergedCustomData =
      input.customData !== undefined
        ? { ...existing.customData, ...input.customData }
        : undefined;

    const updated = await this.leadRepository.updateContact(contactId, existing.brandId, {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.email !== undefined ? { email: input.email?.trim() || null } : {}),
      ...(input.document !== undefined ? { document: input.document?.trim() || null } : {}),
      ...(mergedCustomData !== undefined ? { customData: mergedCustomData } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
    });
    if (!updated) throw new NotFoundError('Contato não encontrado.');

    await this.auditRepository.record({
      brandId: existing.brandId,
      userId: ctx.userId,
      action: 'CONTACT_UPDATED',
      entityType: 'contact',
      entityId: contactId,
      payload: {
        fields: Object.keys(input),
        ...(mergedCustomData ? { customFieldKeys: Object.keys(input.customData ?? {}) } : {}),
      },
      ip,
    });

    return updated;
  }
}
