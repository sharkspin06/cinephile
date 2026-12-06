import { Router } from 'express';
import { joinBeta, submitFeedback } from '../controllers/beta.controller';
import { limits } from '../middleware/rate-limit.middleware';

const router = Router();

router.post('/signup', limits.betaPerIp, joinBeta);
router.post('/feedback', limits.betaFeedbackPerIp, submitFeedback);

export default router;
