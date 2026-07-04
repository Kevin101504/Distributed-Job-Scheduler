import { Router } from 'express';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { jobController } from './job.controller.js';

const router = Router({ mergeParams: true });

router.use(authenticateRequest);

router.post('/immediate', jobController.createImmediateJob);
router.post('/delayed', jobController.createDelayedJob);
router.post('/scheduled', jobController.createScheduledJob);
router.post('/recurring', jobController.createRecurringJob);
router.post('/batch', jobController.createBatchJobs);
router.get('/', jobController.listJobs);
router.get('/:jobId', jobController.getJobById);
router.post('/:jobId/cancel', jobController.cancelJob);
router.post('/:jobId/retry', jobController.retryFailedJob);

export default router;
