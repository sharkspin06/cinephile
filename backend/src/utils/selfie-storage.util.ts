import supabase from '../config/supabase.config';
import { shrinkPhoto } from './photo-storage.util';

/**
 * Verification selfies live in their own PRIVATE bucket: no public links. Reviewers see them through
 * short-lived signed links, and each selfie is deleted as soon as it has been reviewed.
 */
const SELFIE_BUCKET = 'verification';
// How long a reviewer's link to a selfie keeps working
const SIGNED_URL_SECONDS = 10 * 60;

let bucketReady: Promise<void> | null = null;

/** Creates the private bucket the first time it's needed (safe to call again) */
const ensureBucket = () => {
  bucketReady ??= (async () => {
    const { data } = await supabase.storage.getBucket(SELFIE_BUCKET);
    if (data) return;
    const { error } = await supabase.storage.createBucket(SELFIE_BUCKET, { public: false });
    if (error && !/already exists/i.test(error.message)) {
      bucketReady = null;
      throw error;
    }
  })();
  return bucketReady;
};

/** Stores a selfie (shrunk, upright, hidden details removed) and returns its private path */
export const saveSelfie = async (userId: string, file: Express.Multer.File): Promise<string> => {
  await ensureBucket();
  const photo = await shrinkPhoto(file);
  const path = `${userId}/${Date.now()}${photo.extension}`;
  const { error } = await supabase.storage.from(SELFIE_BUCKET).upload(path, photo.buffer, {
    contentType: photo.contentType,
    upsert: true,
  });
  if (error) throw error;
  return path;
};

/** A link to the selfie that stops working after a few minutes, for the review page */
export const signedSelfieUrl = async (path: string): Promise<string | null> => {
  const { data, error } = await supabase.storage.from(SELFIE_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) {
    console.error('Could not create a link to a selfie:', error);
    return null;
  }
  return data.signedUrl;
};

/** Deletes a selfie. A failure is only logged, so it can't block the review or account deletion. */
export const removeSelfie = async (path: string | null | undefined) => {
  if (!path) return;
  const { error } = await supabase.storage.from(SELFIE_BUCKET).remove([path]);
  if (error) console.error('Failed to delete a verification selfie:', error);
};
