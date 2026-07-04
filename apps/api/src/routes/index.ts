import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes.js';
import organizationRoutes from '../modules/organizations/organization.routes.js';
import jobRoutes from '../modules/jobs/job.routes.js';
import deadLetterRoutes from '../modules/dead-letter/dead-letter.routes.js';
import projectRoutes from '../modules/projects/project.routes.js';
import queueRoutes from '../modules/queues/queue.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({
    data: {
      status: 'ok',
      timestamp: new Date().toISOString()
    }
  });
});

router.use('/auth', authRoutes);
router.use('/organizations', organizationRoutes);
router.use('/projects', projectRoutes);
router.use('/projects/:projectId/queues', queueRoutes);
router.use('/projects/:projectId/queues/:queueId/jobs', jobRoutes);
router.use('/dead-letter', deadLetterRoutes);

export default router;
