import { Router } from 'express';
import {
  register,
  login,
  checkEmail,
  sendSignupCode,
  verifySignupCode,
  sendPasswordResetCode,
  verifyPasswordResetCode,
  resetPassword,
} from '../controllers/auth.controller';
import { limits } from '../middleware/rate-limit.middleware';

const router = Router();

// Limits are in rate-limit.middleware.ts
router.post('/register', limits.registerPerIp, register);
router.post('/login', limits.loginPerIp, limits.loginPerEmail, login);
router.get('/check-email', limits.checkEmailPerIp, checkEmail);
router.post('/signup-code', limits.codePerIp, limits.codePerEmail, sendSignupCode);
router.post('/signup-code/verify', limits.verifyPerIp, verifySignupCode);
router.post('/password-reset/code', limits.codePerIp, limits.codePerEmail, sendPasswordResetCode);
router.post('/password-reset/verify', limits.verifyPerIp, verifyPasswordResetCode);
router.post('/password-reset', limits.passwordResetPerIp, resetPassword);

export default router;
