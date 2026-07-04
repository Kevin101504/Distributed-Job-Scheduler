import type { NextFunction, Request, RequestHandler } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import { verifyAuthToken, type AuthTokenPayload } from './auth.service.js';

export interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader) {
    throw new ApiError(401, 'Missing authorization header', 'missing_token');
  }

  const [scheme, token] = authorizationHeader.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new ApiError(401, 'Authorization header must use Bearer token format', 'invalid_token');
  }

  return token.trim();
}

export const authenticateRequest: RequestHandler = (req, _res, next: NextFunction) => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    (req as AuthenticatedRequest).auth = verifyAuthToken(token, 'access');
    next();
  } catch (error) {
    next(error);
  }
};

export const authMiddleware = {
  authenticateRequest
};