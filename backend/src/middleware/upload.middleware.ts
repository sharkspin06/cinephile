import multer from 'multer';
import path from 'path';
import { Request } from 'express';

const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
) => {
  const allowedTypes = /jpeg|jpg|png|gif|webp/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'));
  }
};

// Files are held in memory until the controller uploads them to storage
export const upload = multer({
  storage: multer.memoryStorage(),
  // Phone cameras often save 5-12 MB photos; they're shrunk to a few hundred KB before storing (photo-storage.util.ts)
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter,
});
