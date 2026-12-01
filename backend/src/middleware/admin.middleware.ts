import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';
import { prisma } from '../lib/prisma';

/**
 * Only accounts whose email is listed in ADMIN_EMAILS (comma-separated, in .env / on the host) get through.
 * Use after authMiddleware. With ADMIN_EMAILS unset, nobody is an admin.
 */
export const isAdminEmail = (email: string) =>
  (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.userId ? await prisma.user.findUnique({ where: { id: req.userId }, select: { email: true } }) : null;
    if (!user || !isAdminEmail(user.email)) {
      return res.status(403).json({ error: 'Admins only' });
    }
    next();
  } catch (error) {
    console.error('Admin check error:', error);
    res.status(500).json({ error: 'Something went wrong' });
  }
};
