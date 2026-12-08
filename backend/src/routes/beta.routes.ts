import { Router } from 'express';
import { getBetaCount, joinBeta, submitFeedback } from '../controllers/beta.controller';
import { limits } from '../middleware/rate-limit.middleware';

const router = Router();

router.get('/count', getBetaCount);
router.post('/signup', limits.betaPerIp, joinBeta);
router.post('/feedback', limits.betaFeedbackPerIp, submitFeedback);

export default router;
