import { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import ApiError from '../utils/ApiError';

export const errorMiddleware: ErrorRequestHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const errorObj = err as {
    message?: string;
    stack?: string;
    statusCode?: number;
    type?: string;
    code?: string;
    details?: unknown;
  };

  if (process.env.NODE_ENV !== 'test') {
    console.error(`❌ [${req.method} ${req.originalUrl}]`, errorObj?.message || err);
    if ((errorObj?.statusCode ?? 500) >= 500) {
      console.error(errorObj?.stack);
    }
  }

  // Erreur métier connue (ApiError)
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details !== undefined && err.details !== null ? { errors: err.details } : {}),
    });
    return;
  }

  // Erreur de syntaxe JSON (body mal formé)
  if (errorObj?.type === 'entity.parse.failed') {
    res.status(400).json({
      success: false,
      message: 'Le corps de la requête contient du JSON invalide',
    });
    return;
  }

  // Erreur PostgreSQL : violation de contrainte unique
  if (errorObj?.code === '23505') {
    res.status(409).json({
      success: false,
      message: 'Un enregistrement avec ces données existe déjà',
    });
    return;
  }

  // Erreur inattendue
  res.status(500).json({
    success: false,
    message: 'Erreur interne du serveur',
  });
};

export default errorMiddleware;

