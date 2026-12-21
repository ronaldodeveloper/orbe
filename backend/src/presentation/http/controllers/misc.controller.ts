import type { Request, Response } from 'express';
import type { GetReportSummaryUseCase } from '../../../application/use-cases/reports/get-report-summary.use-case';
import type { ListAuditLogsUseCase } from '../../../application/use-cases/reports/list-audit-logs.use-case';
import type { LookupCepUseCase } from '../../../application/use-cases/integrations/lookup-cep.use-case';
import type { GetPortalOverviewUseCase } from '../../../application/use-cases/portal/get-portal-overview.use-case';
import type { SuggestReplyUseCase } from '../../../application/use-cases/ai/suggest-reply.use-case';
import { ForbiddenError, ValidationError } from '../../../domain/errors/domain-error';
import { saveUploadedFile } from '../../../infrastructure/uploads/upload.service';

export class ReportController {
  constructor(
    private readonly getReportSummaryUseCase: GetReportSummaryUseCase,
    private readonly listAuditLogsUseCase: ListAuditLogsUseCase,
  ) {}

  summary = async (req: Request, res: Response): Promise<void> => {
    const query = (req.validated?.query ?? {}) as { brandId?: string };
    const report = await this.getReportSummaryUseCase.execute(req.auth!, query.brandId);
    res.status(200).json({ report });
  };

  audit = async (req: Request, res: Response): Promise<void> => {
    const query = (req.validated?.query ?? {}) as { brandId?: string; limit?: number };
    const logs = await this.listAuditLogsUseCase.execute(req.auth!, query);
    res.status(200).json({ logs });
  };
}

export class IntegrationController {
  constructor(private readonly lookupCepUseCase: LookupCepUseCase) {}

  lookupCep = async (req: Request, res: Response): Promise<void> => {
    const { cep } = req.validated?.params as { cep: string };
    const address = await this.lookupCepUseCase.execute(req.auth!, cep);
    res.status(200).json({ address });
  };
}

export class PortalController {
  constructor(private readonly getPortalOverviewUseCase: GetPortalOverviewUseCase) {}

  overview = async (req: Request, res: Response): Promise<void> => {
    const overview = await this.getPortalOverviewUseCase.execute(req.auth!);
    res.status(200).json({ overview });
  };
}

export class AiController {
  constructor(private readonly suggestReplyUseCase: SuggestReplyUseCase) {}

  suggest = async (req: Request, res: Response): Promise<void> => {
    const { conversationId } = req.validated?.params as { conversationId: string };
    const suggestion = await this.suggestReplyUseCase.execute(req.auth!, conversationId);
    res.status(200).json({ suggestion });
  };
}

export class UploadController {
  create = async (req: Request, res: Response): Promise<void> => {
    if (req.auth?.role === 'PARTNER') {
      throw new ForbiddenError('O portal do parceiro não pode enviar arquivos.');
    }
    if (!req.file) throw new ValidationError('Selecione um arquivo para enviar.');
    const file = await saveUploadedFile(req.file);
    res.status(201).json({ file });
  };
}
