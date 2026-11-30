import { Request, Response, NextFunction } from 'express';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import type { AppRole } from '../types';

/**
 * Exige que o usuário tenha pelo menos um dos papéis listados.
 * Admin sempre passa por todos os checks.
 */
export function requireRole(...roles: AppRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) return next(new UnauthorizedError());
    const userRoles = req.auth.roles ?? [];
    if (userRoles.includes('admin')) return next();
    const ok = roles.some((r) => userRoles.includes(r));
    if (!ok) return next(new ForbiddenError(`Permissão insuficiente. Requer: ${roles.join(' ou ')}.`));
    next();
  };
}

/** Acesso restrito a admins. */
export const requireAdmin = requireRole('admin');
