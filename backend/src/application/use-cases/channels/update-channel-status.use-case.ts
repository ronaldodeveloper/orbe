import type { ChannelPublic, ChannelStatus } from '../../../domain/entities/channel';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError } from '../../../domain/errors/domain-error';
import type { ChannelRepository } from '../../../domain/repositories/channel.repository';
import type { RealtimeGateway } from '../../../domain/gateways/realtime.gateway';
import type { AuditRepository } from '../../../domain/repositories/report.repository';
import { assertBrandInternalAccess, assertRole } from '../../services/access';

export class UpdateChannelStatusUseCase {
  constructor(
    private readonly channelRepository: ChannelRepository,
    private readonly auditRepository: AuditRepository,
    private readonly realtime: RealtimeGateway,
  ) {}

  async execute(
    ctx: AccessContext,
    channelId: string,
    status: ChannelStatus,
    ip?: string,
  ): Promise<ChannelPublic> {
    assertRole(ctx, 'SUPER_ADMIN');
    const channel = await this.channelRepository.findById(channelId);
    if (!channel) throw new NotFoundError('Canal não encontrado.');
    assertBrandInternalAccess(ctx, channel.brandId);

    const updated = await this.channelRepository.updateStatus(channelId, status);
    if (!updated) throw new NotFoundError('Canal não encontrado.');

    const channelPublic = (await this.channelRepository.listPublicByBrands([updated.brandId])).find(
      (item) => item.id === channelId,
    );
    if (!channelPublic) throw new NotFoundError('Canal não encontrado.');

    this.realtime.emitChannelUpdated({ brandId: updated.brandId, channel: channelPublic });

    await this.auditRepository.record({
      brandId: updated.brandId,
      userId: ctx.userId,
      action: 'CHANNEL_STATUS_UPDATED',
      entityType: 'channel',
      entityId: channelId,
      payload: { from: channel.status, to: status, channel: channel.name },
      ip,
    });

    return channelPublic;
  }
}
