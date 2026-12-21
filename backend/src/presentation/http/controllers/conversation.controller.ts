import type { Request, Response } from 'express';
import type { ListConversationsUseCase } from '../../../application/use-cases/conversations/list-conversations.use-case';
import type { GetConversationUseCase } from '../../../application/use-cases/conversations/get-conversation.use-case';
import type { SendMessageDto, SendMessageUseCase } from '../../../application/use-cases/conversations/send-message.use-case';
import type {
  UpdateConversationDto,
  UpdateConversationUseCase,
} from '../../../application/use-cases/conversations/update-conversation.use-case';
import type { MarkConversationReadUseCase } from '../../../application/use-cases/conversations/mark-conversation-read.use-case';

export class ConversationController {
  constructor(
    private readonly listConversationsUseCase: ListConversationsUseCase,
    private readonly getConversationUseCase: GetConversationUseCase,
    private readonly sendMessageUseCase: SendMessageUseCase,
    private readonly updateConversationUseCase: UpdateConversationUseCase,
    private readonly markConversationReadUseCase: MarkConversationReadUseCase,
  ) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const query = (req.validated?.query ?? {}) as { brandId?: string };
    const conversations = await this.listConversationsUseCase.execute(req.auth!, { brandId: query.brandId });
    res.status(200).json({ conversations });
  };

  get = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const workspace = await this.getConversationUseCase.execute(req.auth!, id);
    res.status(200).json(workspace);
  };

  send = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const message = await this.sendMessageUseCase.execute(
      req.auth!,
      id,
      req.validated?.body as SendMessageDto,
      req.ip,
    );
    res.status(201).json({ message });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const conversation = await this.updateConversationUseCase.execute(
      req.auth!,
      id,
      req.validated?.body as UpdateConversationDto,
      req.ip,
    );
    res.status(200).json({ conversation });
  };

  markRead = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const result = await this.markConversationReadUseCase.execute(req.auth!, id);
    res.status(200).json(result);
  };
}
