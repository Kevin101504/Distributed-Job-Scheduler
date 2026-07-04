import express, { type NextFunction, type Request, type Response } from 'express';
import apiRoutes from './routes/index.js';
import { ApiError } from './common/errors/api-error.js';

function isSyntaxError(value: unknown): value is SyntaxError & { status?: number; body?: unknown } {
  return value instanceof SyntaxError;
}

function mapPrismaError(error: unknown): ApiError | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }

  const code = (error as { code?: string }).code;

  if (code === 'P2002') {
    return new ApiError(409, 'A record with this value already exists', 'unique_constraint_violation');
  }

  if (code === 'P2025') {
    return new ApiError(404, 'Requested resource was not found', 'resource_not_found');
  }

  return null;
}

function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      error: {
        message: error.message,
        code: error.code,
        details: error.details ?? null
      }
    });
    return;
  }

  if (isSyntaxError(error)) {
    const statusCode = (error.status && Number.isInteger(error.status) ? error.status : 400) as number;

    res.status(statusCode).json({
      error: {
        message: 'Invalid JSON payload',
        code: 'invalid_json'
      }
    });
    return;
  }

  const mappedPrismaError = mapPrismaError(error);

  if (mappedPrismaError) {
    res.status(mappedPrismaError.statusCode).json({
      error: {
        message: mappedPrismaError.message,
        code: mappedPrismaError.code,
        details: mappedPrismaError.details ?? null
      }
    });
    return;
  }

  res.status(500).json({
    error: {
      message: 'Internal server error',
      code: 'internal_server_error'
    }
  });
}

export const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/api/v1', apiRoutes);

app.use((_req, _res, next) => {
  next(new ApiError(404, 'Route not found', 'not_found'));
});

app.use(errorHandler);