import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/auth.middleware';

const prisma = new PrismaClient();
const router = Router();

const PLATFORMS = ['android', 'ios'];

/** The app reports this phone's push address after sign-in. The same phone signing in as someone else moves it. */
router.post('/token', authMiddleware, async (req: AuthRequest, res: Response) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  const platform = PLATFORMS.includes(req.body?.platform) ? req.body.platform : 'android';
  if (!token || token.length > 4096) return res.status(400).json({ error: 'Missing push token' });

  try {
    await prisma.pushToken.upsert({
      where: { token },
      create: { token, userId: req.userId!, platform },
      update: { userId: req.userId!, platform },
    });
    res.json({ saved: true });
  } catch (error) {
    console.error('Save push token error:', error);
    res.status(500).json({ error: 'Failed to save push token' });
  }
});

/** Signing out: this phone stops getting the user's notifications */
router.delete('/token', authMiddleware, async (req: AuthRequest, res: Response) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  // Only this phone: the user's other phones keep getting notifications
  if (!token) return res.status(400).json({ error: 'Missing push token' });
  try {
    await prisma.pushToken.deleteMany({ where: { userId: req.userId!, token } });
    res.json({ removed: true });
  } catch (error) {
    console.error('Remove push token error:', error);
    res.status(500).json({ error: 'Failed to remove push token' });
  }
});

export default router;
