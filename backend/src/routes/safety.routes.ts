import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import { blockUser, reportUser } from '../controllers/safety.controller';
import { limits } from '../middleware/rate-limit.middleware';

const router = Router();

router.post('/block/:userId', authMiddleware, blockUser);
router.post('/report/:userId', authMiddleware, limits.reportPerUser, reportUser);

export default router;
