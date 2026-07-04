import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import { queueService } from './queue.service.js';
import {
  validateCreateQueueBody,
  validateProjectParams,
  validateQueueParams,
  validateQueueQuery,
  validateUpdateQueueBody
} from './queue.validation.js';

function getUserId(req: Request): string {
  const authenticatedRequest = req as AuthenticatedRequest;

  if (!authenticatedRequest.auth) {
    throw new ApiError(401, 'Authentication is required', 'missing_token');
  }

  return authenticatedRequest.auth.userId;
}

export async function createQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const payload = validateCreateQueueBody(req.body);
    const queue = await queueService.createQueue(userId, projectId, payload);

    res.status(201).json({ data: { queue } });
  } catch (error) {
    next(error);
  }
}

export async function getQueues(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const query = validateQueueQuery(req.query);
    const result = await queueService.getQueues(userId, projectId, query);

    res.status(200).json({ data: result.data, pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getQueueById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const { queueId } = validateQueueParams(req.params);
    const queue = await queueService.getQueueById(userId, projectId, queueId);

    res.status(200).json({ data: { queue } });
  } catch (error) {
    next(error);
  }
}

export async function updateQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const { queueId } = validateQueueParams(req.params);
    const payload = validateUpdateQueueBody(req.body);
    const queue = await queueService.updateQueue(userId, projectId, queueId, payload);

    res.status(200).json({ data: { queue } });
  } catch (error) {
    next(error);
  }
}

export async function deleteQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const { queueId } = validateQueueParams(req.params);
    await queueService.deleteQueue(userId, projectId, queueId);

    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function pauseQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const { queueId } = validateQueueParams(req.params);
    const queue = await queueService.pauseQueue(userId, projectId, queueId);

    res.status(200).json({ data: { queue } });
  } catch (error) {
    next(error);
  }
}

export async function resumeQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const { queueId } = validateQueueParams(req.params);
    const queue = await queueService.resumeQueue(userId, projectId, queueId);

    res.status(200).json({ data: { queue } });
  } catch (error) {
    next(error);
  }
}

export async function getQueueStats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const { queueId } = validateQueueParams(req.params);
    const stats = await queueService.getQueueStats(userId, projectId, queueId);

    res.status(200).json({ data: { stats } });
  } catch (error) {
    next(error);
  }
}

export const queueController = {
  createQueue,
  getQueues,
  getQueueById,
  updateQueue,
  deleteQueue,
  pauseQueue,
  resumeQueue,
  getQueueStats
};
