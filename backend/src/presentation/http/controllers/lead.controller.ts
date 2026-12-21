import type { Request, Response } from 'express';
import type { GetPipelineBoardUseCase } from '../../../application/use-cases/leads/get-pipeline-board.use-case';
import type { UpdateLeadDto, UpdateLeadUseCase } from '../../../application/use-cases/leads/update-lead.use-case';
import type { CreateLeadDto, CreateLeadUseCase } from '../../../application/use-cases/leads/create-lead.use-case';
import type { ListContactsUseCase } from '../../../application/use-cases/leads/list-contacts.use-case';
import type { UpdateContactDto, UpdateContactUseCase } from '../../../application/use-cases/leads/update-contact.use-case';

export class LeadController {
  constructor(
    private readonly getPipelineBoardUseCase: GetPipelineBoardUseCase,
    private readonly updateLeadUseCase: UpdateLeadUseCase,
    private readonly createLeadUseCase: CreateLeadUseCase,
    private readonly listContactsUseCase: ListContactsUseCase,
    private readonly updateContactUseCase: UpdateContactUseCase,
  ) {}

  board = async (req: Request, res: Response): Promise<void> => {
    const { brandId } = req.validated?.query as { brandId: string };
    const board = await this.getPipelineBoardUseCase.execute(req.auth!, brandId);
    res.status(200).json({ board });
  };

  updateLead = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const lead = await this.updateLeadUseCase.execute(req.auth!, id, req.validated?.body as UpdateLeadDto, req.ip);
    res.status(200).json({ lead });
  };

  createLead = async (req: Request, res: Response): Promise<void> => {
    const lead = await this.createLeadUseCase.execute(req.auth!, req.validated?.body as CreateLeadDto, req.ip);
    res.status(201).json({ lead });
  };

  listContacts = async (req: Request, res: Response): Promise<void> => {
    const query = (req.validated?.query ?? {}) as { brandId?: string; search?: string };
    const contacts = await this.listContactsUseCase.execute(req.auth!, query);
    res.status(200).json({ contacts });
  };

  updateContact = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const contact = await this.updateContactUseCase.execute(
      req.auth!,
      id,
      req.validated?.body as UpdateContactDto,
      req.ip,
    );
    res.status(200).json({ contact });
  };
}
