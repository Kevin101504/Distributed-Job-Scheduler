import { Router } from 'express';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { organizationController } from './organization.controller.js';

const router = Router();

router.use(authenticateRequest);

router.post('/', organizationController.createOrganization);
router.get('/', organizationController.getOrganizations);
router.get('/:organizationId', organizationController.getOrganizationById);

export default router;
