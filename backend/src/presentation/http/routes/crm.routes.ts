import { Router } from 'express';
import type { AppContainer } from '../../container';
import { validate } from '../middlewares/validate.middleware';
import {
  contactIdParamSchema,
  contactsQuerySchema,
  createLeadBodySchema,
  leadIdParamSchema,
  pipelineQuerySchema,
  updateContactBodySchema,
  updateLeadBodySchema,
} from '../schemas/lead.schema';
import { createTaskBodySchema, taskIdParamSchema, updateTaskBodySchema } from '../schemas/task.schema';

export function createPipelineRoutes(container: AppContainer): Router {
  const router = Router();
  router.get(
    '/',
    validate({ query: pipelineQuerySchema }),
    container.leadController.board,
  );
  return router;
}

export function createLeadRoutes(container: AppContainer): Router {
  const router = Router();
  router.post('/', validate({ body: createLeadBodySchema }), container.leadController.createLead);
  router.patch(
    '/:id',
    validate({ params: leadIdParamSchema, body: updateLeadBodySchema }),
    container.leadController.updateLead,
  );
  return router;
}

export function createContactRoutes(container: AppContainer): Router {
  const router = Router();
  router.get('/', validate({ query: contactsQuerySchema }), container.leadController.listContacts);
  router.patch(
    '/:id',
    validate({ params: contactIdParamSchema, body: updateContactBodySchema }),
    container.leadController.updateContact,
  );
  return router;
}

export function createTaskRoutes(container: AppContainer): Router {
  const router = Router();
  router.post('/', validate({ body: createTaskBodySchema }), container.taskController.create);
  router.patch(
    '/:id',
    validate({ params: taskIdParamSchema, body: updateTaskBodySchema }),
    container.taskController.update,
  );
  return router;
}
