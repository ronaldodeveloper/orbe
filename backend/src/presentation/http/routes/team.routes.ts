import { Router } from 'express';
import type { AppContainer } from '../../container';
import { requireRoles } from '../middlewares/rbac.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createTeamUserBodySchema,
  teamUserIdParamSchema,
  updateTeamUserBodySchema,
} from '../schemas/team.schema';

export function createTeamRoutes(container: AppContainer): Router {
  const router = Router();

  router.get('/', requireRoles('SUPER_ADMIN'), container.teamController.list);
  router.post(
    '/',
    requireRoles('SUPER_ADMIN'),
    validate({ body: createTeamUserBodySchema }),
    container.teamController.create,
  );
  router.patch(
    '/:id',
    requireRoles('SUPER_ADMIN'),
    validate({ params: teamUserIdParamSchema, body: updateTeamUserBodySchema }),
    container.teamController.update,
  );
  router.delete(
    '/:id',
    requireRoles('SUPER_ADMIN'),
    validate({ params: teamUserIdParamSchema }),
    container.teamController.remove,
  );

  return router;
}
