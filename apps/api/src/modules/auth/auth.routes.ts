import { Router } from 'express';
import { authenticateRequest } from './auth.middleware.js';
import { authController } from './auth.controller.js';
import {
  validateLoginRequest,
  validateRefreshTokenRequest,
  validateRegisterRequest
} from './auth.validation.js';

const router = Router();

router.post('/register', validateRegisterRequest, authController.registerUser);
router.post('/login', validateLoginRequest, authController.loginUser);
router.post('/refresh', validateRefreshTokenRequest, authController.refreshSession);
router.get('/me', authenticateRequest, authController.getProfile);

export default router;