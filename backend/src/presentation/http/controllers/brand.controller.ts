import type { Request, Response } from 'express';
import type { ListBrandsUseCase } from '../../../application/use-cases/brands/list-brands.use-case';
import type { CreateBrandUseCase, CreateBrandDto } from '../../../application/use-cases/brands/create-brand.use-case';
import type { UpdateBrandDto, UpdateBrandUseCase } from '../../../application/use-cases/brands/update-brand.use-case';
import type { UpdateAiConfigUseCase } from '../../../application/use-cases/brands/update-ai-config.use-case';
import type { AiConfig } from '../../../domain/entities/brand';

export class BrandController {
  constructor(
    private readonly listBrandsUseCase: ListBrandsUseCase,
    private readonly createBrandUseCase: CreateBrandUseCase,
    private readonly updateBrandUseCase: UpdateBrandUseCase,
    private readonly updateAiConfigUseCase: UpdateAiConfigUseCase,
  ) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const brands = await this.listBrandsUseCase.execute(req.auth!);
    res.status(200).json({ brands });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const brand = await this.createBrandUseCase.execute(
      req.auth!,
      req.validated?.body as CreateBrandDto,
      req.ip,
    );
    res.status(201).json({ brand });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const brand = await this.updateBrandUseCase.execute(
      req.auth!,
      id,
      req.validated?.body as UpdateBrandDto,
      req.ip,
    );
    res.status(200).json({ brand });
  };

  updateAiConfig = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const brand = await this.updateAiConfigUseCase.execute(
      req.auth!,
      id,
      req.validated?.body as AiConfig,
      req.ip,
    );
    res.status(200).json({ brand });
  };
}
