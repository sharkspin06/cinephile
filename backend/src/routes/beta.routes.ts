import { Router } from 'express';
import { joinBeta } from '../controllers/beta.controller';
import { limits } from '../middleware/rate-limit.middleware';

const router = Router();

router.post('/signup', limits.betaPerIp, joinBeta);

export default router;
