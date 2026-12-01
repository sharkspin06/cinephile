import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { authMiddleware } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/admin.middleware';
import { upload } from '../middleware/upload.middleware';
import { limits } from '../middleware/rate-limit.middleware';
import {
  getVerificationStatus,
  getPose,
  submitSelfie,
  listPendingVerifications,
  reviewVerification,
} from '../controllers/verification.controller';

// Upload problems (too big, not an image) come back as a clear 400
const receiveSelfie = (req: Request, res: Response, next: NextFunction) => {
  upload.single('selfie')(req, res, (err: unknown) => {
    if (!err) return next();
    const tooBig = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
    res.status(400).json({ error: tooBig ? 'Photos can be up to 15MB' : 'Please take a selfie with the camera (JPG or PNG).' });
  });
};

/** Mounted at /api/verification: the signed-in person's own verification */
export const verificationRoutes = Router();
verificationRoutes.get('/', authMiddleware, getVerificationStatus);
verificationRoutes.post('/pose', authMiddleware, limits.posePerUser, getPose);
verificationRoutes.post('/', authMiddleware, limits.selfiePerUser, receiveSelfie, submitSelfie);

/** Mounted at /api/admin/verifications: the review queue (ADMIN_EMAILS only) */
export const adminVerificationRoutes = Router();
adminVerificationRoutes.get('/', authMiddleware, requireAdmin, listPendingVerifications);
adminVerificationRoutes.post('/:id', authMiddleware, requireAdmin, reviewVerification);
