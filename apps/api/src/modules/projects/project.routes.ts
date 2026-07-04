import { Router } from 'express';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { projectController } from './project.controller.js';

const router = Router();

router.use(authenticateRequest);

router.post('/', projectController.createProject);
router.get('/', projectController.getProjects);
router.get('/:projectId', projectController.getProjectById);
router.patch('/:projectId', projectController.updateProject);
router.delete('/:projectId', projectController.deleteProject);

export default router;
