import { Router } from 'express';
import type { AppContainer } from '../../container';
import { validate } from '../middlewares/validate.middleware';
import { authRateLimiter } from '../middlewares/rate-limit.middleware';
import { loginBodySchema } from '../schemas/auth.schema';

export function createAuthPublicRoutes(container: AppContainer): Router {
  const router = Router();
  router.post('/login', authRateLimiter, validate({ body: loginBodySchema }), container.authController.login);
  router.post('/refresh', authRateLimiter, container.authController.refresh);
  router.post('/logout', container.authController.logout);
  return router;
}
