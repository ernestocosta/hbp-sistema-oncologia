import { Request, Response, NextFunction, RequestHandler } from 'express';

type AnyAsync = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

export const asyncHandler = (fn: AnyAsync): RequestHandler => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
