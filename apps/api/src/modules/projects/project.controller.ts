import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import { projectService } from './project.service.js';
import {
  validateCreateProjectBody,
  validateProjectParams,
  validateProjectQuery,
  validateUpdateProjectBody
} from './project.validation.js';

function getUserId(req: Request): string {
  const authenticatedRequest = req as AuthenticatedRequest;

  if (!authenticatedRequest.auth) {
    throw new ApiError(401, 'Authentication is required', 'missing_token');
  }

  return authenticatedRequest.auth.userId;
}

export async function createProject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const payload = validateCreateProjectBody(req.body);
    const project = await projectService.createProject(userId, payload);

    res.status(201).json({ data: { project } });
  } catch (error) {
    next(error);
  }
}

export async function getProjects(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const query = validateProjectQuery(req.query);
    const result = await projectService.getProjects(userId, query);

    res.status(200).json({ data: result.data, pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getProjectById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const project = await projectService.getProjectById(userId, projectId);

    res.status(200).json({ data: { project } });
  } catch (error) {
    next(error);
  }
}

export async function updateProject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    const payload = validateUpdateProjectBody(req.body);
    const project = await projectService.updateProject(userId, projectId, payload);

    res.status(200).json({ data: { project } });
  } catch (error) {
    next(error);
  }
}

export async function deleteProject(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { projectId } = validateProjectParams(req.params);
    await projectService.deleteProject(userId, projectId);

    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export const projectController = {
  createProject,
  getProjects,
  getProjectById,
  updateProject,
  deleteProject
};
