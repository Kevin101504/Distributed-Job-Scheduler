import { Router } from 'express';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { queueController } from './queue.controller.js';

const router = Router({ mergeParams: true });

router.use(authenticateRequest);

router.post('/', queueController.createQueue);
router.get('/', queueController.getQueues);
router.get('/:queueId', queueController.getQueueById);
router.patch('/:queueId', queueController.updateQueue);
router.delete('/:queueId', queueController.deleteQueue);
router.post('/:queueId/pause', queueController.pauseQueue);
router.post('/:queueId/resume', queueController.resumeQueue);
router.get('/:queueId/stats', queueController.getQueueStats);

export default router;
