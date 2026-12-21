import type { ChannelPublic } from '../../../domain/entities/channel';
import type { AccessContext } from '../../../domain/entities/identity';
import type { ChannelRepository } from '../../../domain/repositories/channel.repository';
import { assertBrandInternalAccess, assertInternal } from '../../services/access';

export class ListChannelsUseCase {
  constructor(private readonly channelRepository: ChannelRepository) {}

  async execute(ctx: AccessContext, brandId?: string): Promise<ChannelPublic[]> {
    assertInternal(ctx);
    if (brandId) {
      assertBrandInternalAccess(ctx, brandId);
      return this.channelRepository.listPublicByBrands([brandId]);
    }
    return this.channelRepository.listPublicByBrands(ctx.brandIds);
  }
}
