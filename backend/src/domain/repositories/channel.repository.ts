import type { Channel, ChannelPublic, ChannelStatus } from '../entities/channel';

export interface ChannelRepository {
  listPublicByBrands(brandIds: string[]): Promise<ChannelPublic[]>;
  findById(id: string): Promise<Channel | null>;
  findByExternalPhoneNumberId(externalPhoneNumberId: string): Promise<Channel | null>;
  updateStatus(id: string, status: ChannelStatus): Promise<Channel | null>;
  findPrimaryForTower(brandId: string): Promise<Channel | null>;
}
