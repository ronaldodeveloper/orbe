import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '../../../domain/errors/domain-error';

interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const validated: NonNullable<Request['validated']> = {};
    const details: Array<{ path: string; message: string }> = [];

    const run = (source: 'body' | 'query' | 'params', schema: ZodType | undefined) => {
      if (!schema) return;
      const result = schema.safeParse(req[source]);
      if (result.success) {
        validated[source] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ path: `${source}.${issue.path.join('.')}`, message: issue.message });
        }
      }
    };

    run('params', schemas.params);
    run('query', schemas.query);
    run('body', schemas.body);

    if (details.length > 0) {
      return next(new ValidationError('Alguns campos precisam de atenção.', details));
    }

    req.validated = validated;
    return next();
  };
}
