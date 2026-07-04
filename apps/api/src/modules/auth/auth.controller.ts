import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import { getCurrentUser, login, refresh, register, type AuthSession, type LoginInput, type RegisterInput } from './auth.service.js';
import type { AuthenticatedRequest } from './auth.middleware.js';

function sendAuthSession(res: Response, statusCode: number, session: AuthSession): Response {
  return res.status(statusCode).json({
    data: {
      user: session.user,
      tokens: {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        tokenType: 'Bearer',
        accessTokenExpiresIn: session.accessTokenExpiresIn,
        refreshTokenExpiresIn: session.refreshTokenExpiresIn
      }
    }
  });
}

export async function registerUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await register(req.body as RegisterInput);
    void sendAuthSession(res, 201, session);
  } catch (error) {
    next(error);
  }
}

export async function loginUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await login(req.body as LoginInput);
    void sendAuthSession(res, 200, session);
  } catch (error) {
    next(error);
  }
}

export async function refreshSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await refresh((req.body as { refreshToken: string }).refreshToken);
    void sendAuthSession(res, 200, session);
  } catch (error) {
    next(error);
  }
}

export async function getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authenticatedRequest = req as AuthenticatedRequest;

    if (!authenticatedRequest.auth) {
      throw new ApiError(401, 'Authentication is required', 'missing_token');
    }

    const user = await getCurrentUser(authenticatedRequest.auth.userId);

    res.status(200).json({
      data: {
        user
      }
    });
  } catch (error) {
    next(error);
  }
}

export const authController = {
  registerUser,
  loginUser,
  refreshSession,
  getProfile
};