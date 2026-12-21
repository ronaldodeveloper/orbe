import type { Request, Response } from 'express';
import type { ListTeamUsersUseCase } from '../../../application/use-cases/team/list-team-users.use-case';
import type { CreateTeamUserDto, CreateTeamUserUseCase } from '../../../application/use-cases/team/create-team-user.use-case';
import type { UpdateTeamUserDto, UpdateTeamUserUseCase } from '../../../application/use-cases/team/update-team-user.use-case';
import type { DeleteTeamUserUseCase } from '../../../application/use-cases/team/delete-team-user.use-case';

export class TeamController {
  constructor(
    private readonly listTeamUsersUseCase: ListTeamUsersUseCase,
    private readonly createTeamUserUseCase: CreateTeamUserUseCase,
    private readonly updateTeamUserUseCase: UpdateTeamUserUseCase,
    private readonly deleteTeamUserUseCase: DeleteTeamUserUseCase,
  ) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const users = await this.listTeamUsersUseCase.execute(req.auth!);
    res.status(200).json({ users });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const user = await this.createTeamUserUseCase.execute(
      req.auth!,
      req.validated?.body as CreateTeamUserDto,
      req.ip,
    );
    res.status(201).json({ user });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    const user = await this.updateTeamUserUseCase.execute(
      req.auth!,
      id,
      req.validated?.body as UpdateTeamUserDto,
      req.ip,
    );
    res.status(200).json({ user });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const { id } = req.validated?.params as { id: string };
    await this.deleteTeamUserUseCase.execute(req.auth!, id, req.ip);
    res.status(204).send();
  };
}
