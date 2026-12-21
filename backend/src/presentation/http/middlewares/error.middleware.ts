import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../../../domain/errors/domain-error';
import { logger } from '../../../infrastructure/logging/logger';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: { code: 'ROUTE_NOT_FOUND', message: `Rota não encontrada: ${req.method} ${req.originalUrl}` },
  });
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) => {
  if (res.headersSent) return;

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Alguns campos precisam de atenção.',
        details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    });
    return;
  }

  if (error instanceof MulterError) {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? 'O arquivo excede o limite de 10 MB.'
        : 'Não foi possível processar o upload enviado.';
    res.status(413).json({ error: { code: 'UPLOAD_ERROR', message } });
    return;
  }

  const pgError = error as { code?: string; type?: string; status?: number };
  if (pgError?.type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Corpo da requisição em JSON inválido.' } });
    return;
  }
  if (pgError?.code === '22P02') {
    res.status(400).json({ error: { code: 'INVALID_IDENTIFIER', message: 'Identificador inválido.' } });
    return;
  }
  if (pgError?.code === '23505') {
    res.status(409).json({ error: { code: 'CONFLICT', message: 'Já existe um registro com estes dados.' } });
    return;
  }
  if (pgError?.code === '23503') {
    res.status(409).json({ error: { code: 'REFERENCE_ERROR', message: 'Este registro está vinculado a outros dados.' } });
    return;
  }
  if (pgError?.status === 413 || pgError?.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Requisição muito grande.' } });
    return;
  }

  logger.error('Erro não tratado', {
    error,
    method: req.method,
    path: req.originalUrl,
    userId: req.auth?.userId,
  });

  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Tivemos um imprevisto por aqui. Tente novamente em instantes.' },
  });
};
