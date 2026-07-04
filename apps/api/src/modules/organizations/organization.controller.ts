import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../../common/errors/api-error.js';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import { organizationService } from './organization.service.js';
import {
  validateCreateOrganizationBody,
  validateOrganizationParams,
  validateOrganizationQuery
} from './organization.validation.js';

function getUserId(req: Request): string {
  const authenticatedRequest = req as AuthenticatedRequest;

  if (!authenticatedRequest.auth) {
    throw new ApiError(401, 'Authentication is required', 'missing_token');
  }

  return authenticatedRequest.auth.userId;
}

export async function createOrganization(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const payload = validateCreateOrganizationBody(req.body);
    const organization = await organizationService.createOrganization(userId, payload);

    res.status(201).json({ data: { organization } });
  } catch (error) {
    next(error);
  }
}

export async function getOrganizations(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const query = validateOrganizationQuery(req.query);
    const result = await organizationService.getOrganizations(userId, query);

    res.status(200).json({ data: result.data, pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getOrganizationById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { organizationId } = validateOrganizationParams(req.params);
    const organization = await organizationService.getOrganizationById(userId, organizationId);

    res.status(200).json({ data: { organization } });
  } catch (error) {
    next(error);
  }
}

export const organizationController = {
  createOrganization,
  getOrganizations,
  getOrganizationById
};
