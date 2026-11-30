import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message, details: err.details });
    return;
  }

  // Erros de chave duplicada do Postgres
  const pgErr = err as Error & { code?: string; detail?: string };
  if (pgErr.code === '23505') {
    res.status(409).json({ error: 'Registro já existe', details: pgErr.detail });
    return;
  }
  if (pgErr.code === '23503') {
    res.status(409).json({ error: 'Há registros vinculados que impedem esta operação' });
    return;
  }

  logger.error('Erro não tratado', {
    msg: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  res.status(500).json({ error: 'Erro interno do servidor' });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: `Rota não encontrada: ${req.method} ${req.path}` });
}
