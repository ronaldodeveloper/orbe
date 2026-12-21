import type { Request, Response } from 'express';
import type { CreateTaskDto, CreateTaskUseCase } from '../../../application/use-cases/tasks/create-task.use-case';
import type { UpdateTaskDto, UpdateTaskUseCase } from '../../../application/use-cases/tasks/update-task.use-case';

export class TaskController {
  constructor(
    private readonly createTaskUseCase: CreateTaskUseCase,
    private readonly updateTaskUseCase: UpdateTaskUseCase,
  ) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const task = await this.createTaskUseCase.execute(req.auth!, req.validated?.body as CreateTaskDto, req.ip);
    res.status(201).json({ task });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const task = await this.updateTaskUseCase.execute(req.auth!, id, req.validated?.body as UpdateTaskDto, req.ip);
    res.status(200).json({ task });
  };
}
