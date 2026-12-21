import type { Request, Response } from 'express';
import type { ListChannelsUseCase } from '../../../application/use-cases/channels/list-channels.use-case';
import type { UpdateChannelStatusUseCase } from '../../../application/use-cases/channels/update-channel-status.use-case';
import type { ChannelStatus } from '../../../domain/entities/channel';

export class ChannelController {
  constructor(
    private readonly listChannelsUseCase: ListChannelsUseCase,
    private readonly updateChannelStatusUseCase: UpdateChannelStatusUseCase,
  ) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const query = (req.validated?.query ?? {}) as { brandId?: string };
    const channels = await this.listChannelsUseCase.execute(req.auth!, query.brandId);
    res.status(200).json({ channels });
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const { status } = req.validated?.body as { status: ChannelStatus };
    const channel = await this.updateChannelStatusUseCase.execute(req.auth!, id, status, req.ip);
    res.status(200).json({ channel });
  };
}
