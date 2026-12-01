import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import { getMatches, sendLike, getReceivedLikes, unmatchUser, markMatchCelebrated } from '../controllers/match.controller';

const router = Router();

router.get('/', authMiddleware, getMatches);
router.post('/:userId/celebrated', authMiddleware, markMatchCelebrated);
router.delete('/:userId', authMiddleware, unmatchUser);

// New routes for likes (when mounted at /api/likes)
router.post('/', authMiddleware, sendLike);
router.get('/received', authMiddleware, getReceivedLikes);

export default router;
