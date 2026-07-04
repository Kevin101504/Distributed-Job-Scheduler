import { Router } from 'express';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { deadLetterController } from './dead-letter.controller.js';

const router = Router();

router.use(authenticateRequest);

router.get('/', deadLetterController.listDeadLetters);
router.get('/:deadLetterId', deadLetterController.getDeadLetterById);
router.post('/:deadLetterId/retry', deadLetterController.retryDeadLetter);
router.delete('/:deadLetterId', deadLetterController.deleteDeadLetter);

export default router;
