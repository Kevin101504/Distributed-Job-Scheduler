import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import { jobService } from './job.service.js';
import {
  validateBatchJobsBody,
  validateDelayedJobBody,
  validateImmediateJobBody,
  validateJobParams,
  validateJobFiltersQuery,
  validateProjectQueueParams,
  validateRecurringJobBody,
  validateRetryToggleBody,
  validateScheduledJobBody
} from './job.validation.js';

function getUserId(req: Request): string {
  const authenticatedRequest = req as AuthenticatedRequest;

  if (!authenticatedRequest.auth) {
    throw new ApiError(401, 'Authentication is required', 'missing_token');
  }

  return authenticatedRequest.auth.userId;
}

export async function createImmediateJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const payload = validateImmediateJobBody(req.body);
    const job = await jobService.createImmediateJob(userId, projectId, queueId, payload);

    res.status(201).json({ data: { job } });
  } catch (error) {
    next(error);
  }
}

export async function createDelayedJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const payload = validateDelayedJobBody(req.body);
    const job = await jobService.createDelayedJob(userId, projectId, queueId, payload);

    res.status(201).json({ data: { job } });
  } catch (error) {
    next(error);
  }
}

export async function createScheduledJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const payload = validateScheduledJobBody(req.body);
    const job = await jobService.createScheduledJob(userId, projectId, queueId, payload);

    res.status(201).json({ data: { job } });
  } catch (error) {
    next(error);
  }
}

export async function createRecurringJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const payload = validateRecurringJobBody(req.body);
    const job = await jobService.createRecurringJob(userId, projectId, queueId, payload);

    res.status(201).json({ data: { job } });
  } catch (error) {
    next(error);
  }
}

export async function createBatchJobs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const payload = validateBatchJobsBody(req.body);
    const jobs = await jobService.createBatchJobs(userId, projectId, queueId, payload);

    res.status(201).json({ data: { jobs } });
  } catch (error) {
    next(error);
  }
}

export async function listJobs(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const query = validateJobFiltersQuery(req.query);
    const result = await jobService.listJobs(userId, projectId, queueId, query);

    res.status(200).json({ data: result.data, pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getJobById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const { jobId } = validateJobParams(req.params);
    const job = await jobService.getJobById(userId, projectId, queueId, jobId);

    res.status(200).json({ data: { job } });
  } catch (error) {
    next(error);
  }
}

export async function cancelJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const { jobId } = validateJobParams(req.params);
    const job = await jobService.cancelJob(userId, projectId, queueId, jobId);

    res.status(200).json({ data: { job } });
  } catch (error) {
    next(error);
  }
}

export async function retryFailedJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId, queueId } = validateProjectQueueParams(req.params);
    const { jobId } = validateJobParams(req.params);
    validateRetryToggleBody(req.body);
    const job = await jobService.retryFailedJob(userId, projectId, queueId, jobId);

    res.status(200).json({ data: { job } });
  } catch (error) {
    next(error);
  }
}

export const jobController = {
  createImmediateJob,
  createDelayedJob,
  createScheduledJob,
  createRecurringJob,
  createBatchJobs,
  listJobs,
  getJobById,
  cancelJob,
  retryFailedJob
};
