import type { Channel, ChannelStatus } from '@/types';
import { apiFetch } from './api';

export const channelsService = {
  async list(brandId?: string): Promise<Channel[]> {
    const query = brandId ? `?brandId=${encodeURIComponent(brandId)}` : '';
    const payload = await apiFetch<{ channels: Channel[] }>(`/channels${query}`);
    return payload.channels;
  },

  async updateStatus(id: string, status: ChannelStatus): Promise<Channel> {
    const payload = await apiFetch<{ channel: Channel }>(`/channels/${id}/status`, {
      method: 'PATCH',
      body: { status },
    });
    return payload.channel;
  },
};
