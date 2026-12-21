import type { PipelineBoard } from '../../../domain/entities/crm';
import type { AccessContext } from '../../../domain/entities/identity';
import { NotFoundError } from '../../../domain/errors/domain-error';
import type { LeadRepository } from '../../../domain/repositories/lead.repository';
import { assertBrandInternalAccess } from '../../services/access';

export class GetPipelineBoardUseCase {
  constructor(private readonly leadRepository: LeadRepository) {}

  async execute(ctx: AccessContext, brandId: string): Promise<PipelineBoard> {
    assertBrandInternalAccess(ctx, brandId);
    const board = await this.leadRepository.getDefaultBoard(brandId);
    if (!board) throw new NotFoundError('Nenhum funil configurado para esta marca.');
    return board;
  }
}
