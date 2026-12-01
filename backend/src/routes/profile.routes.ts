import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';
import { limits } from '../middleware/rate-limit.middleware';
import {
  getProfile,
  updateProfile,
  uploadPhoto,
  addPhoto,
  removePhoto,
  checkFace,
} from '../controllers/profile.controller';

const router = Router();

router.get('/', authMiddleware, getProfile);
router.put('/', authMiddleware, updateProfile);
router.post('/photo', authMiddleware, limits.photoUploadPerUser, upload.single('photo'), uploadPhoto);
router.post('/photos', authMiddleware, limits.photoUploadPerUser, upload.single('photo'), addPhoto);
router.delete('/photos', authMiddleware, removePhoto);
// No sign-in needed: used on sign-up's photo step, before the account exists (rate limited)
router.post('/face-check', limits.faceCheckPerIp, upload.single('photo'), checkFace);

export default router;
