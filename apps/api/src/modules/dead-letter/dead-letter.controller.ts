import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import { deadLetterService } from './dead-letter.service.js';
import { validateDeadLetterParams, validateDeadLetterQuery } from './dead-letter.validation.js';

function getUserId(req: Request): string {
  const authenticatedRequest = req as AuthenticatedRequest;

  if (!authenticatedRequest.auth) {
    throw new ApiError(401, 'Authentication is required', 'missing_token');
  }

  return authenticatedRequest.auth.userId;
}

export async function listDeadLetters(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const query = validateDeadLetterQuery(req.query);
    const result = await deadLetterService.getDeadLetters(userId, query);

    res.status(200).json({ data: result.data, pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getDeadLetterById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { deadLetterId } = validateDeadLetterParams(req.params);
    const deadLetter = await deadLetterService.getDeadLetterById(userId, deadLetterId);

    res.status(200).json({ data: { deadLetter } });
  } catch (error) {
    next(error);
  }
}

export async function retryDeadLetter(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { deadLetterId } = validateDeadLetterParams(req.params);
    const result = await deadLetterService.retryDeadLetter(userId, deadLetterId);

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

export async function deleteDeadLetter(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { deadLetterId } = validateDeadLetterParams(req.params);
    await deadLetterService.deleteDeadLetter(userId, deadLetterId);

    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export const deadLetterController = {
  listDeadLetters,
  getDeadLetterById,
  retryDeadLetter,
  deleteDeadLetter
};
