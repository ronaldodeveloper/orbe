import type { AccessContext } from '../domain/entities/identity';

declare global {
  namespace Express {
    interface Request {
      auth?: AccessContext;
      validated?: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      };
      rawBody?: Buffer;
    }
  }
}

export {};
