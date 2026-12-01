import { Response } from 'express';
import jwt from 'jsonwebtoken';
import { AuthRequest } from '../middleware/auth.middleware';
import { prisma } from '../lib/prisma';
import { isRealImage } from '../utils/photo-storage.util';
import { saveSelfie, signedSelfieUrl, removeSelfie } from '../utils/selfie-storage.util';
import { sendEmail } from '../utils/mailer.util';
import { sendPush } from '../utils/push.util';

/**
 * Selfie verification with manual review.
 *
 * 1. The app asks for a pose. The server picks one at random and returns it with a signed "pose token",
 *    so the pose can't be chosen or reused by the person (a real-time pose proves the selfie is new).
 * 2. The person takes a selfie copying the pose; it's stored privately and an admin is emailed.
 * 3. An admin compares the selfie with the profile photos and approves or rejects it. The selfie is
 *    deleted right away either way, and the person is told (push + live update).
 */
const POSES = [
  { id: 'peace', text: 'Make a peace sign next to your face', emoji: '✌️' },
  { id: 'thumbs-up', text: 'Give a thumbs up next to your face', emoji: '👍' },
  { id: 'touch-nose', text: 'Touch your nose with one finger', emoji: '☝️' },
  { id: 'wave', text: 'Wave with an open hand next to your face', emoji: '👋' },
  { id: 'ok', text: 'Make an OK sign next to your face', emoji: '👌' },
  { id: 'hand-on-head', text: 'Put one hand on top of your head', emoji: '🙆' },
  { id: 'chin', text: 'Rest your chin on your fist', emoji: '🤔' },
] as const;
type Pose = (typeof POSES)[number];

const POSE_TOKEN_MINUTES = 10;
const MAX_REJECT_REASON = 300;
const APP_URL = () => process.env.APP_URL || 'https://www.cinephileph.com';

const signPoseToken = (userId: string, poseId: string) =>
  jwt.sign({ purpose: 'verification-pose', poseId }, process.env.JWT_SECRET!, { subject: userId, expiresIn: `${POSE_TOKEN_MINUTES}m` });

/** The pose this token was issued for, if it's this person's, unexpired and genuine */
const poseFromToken = (token: unknown, userId: string): Pose | null => {
  if (typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!, { subject: userId }) as { purpose?: string; poseId?: string };
    if (payload.purpose !== 'verification-pose') return null;
    return POSES.find((p) => p.id === payload.poseId) ?? null;
  } catch {
    return null;
  }
};

/** Where someone stands: not started, waiting for review, verified, or not approved (with the reason) */
const statusFor = async (userId: string) => {
  const [profile, request] = await Promise.all([
    prisma.profile.findUnique({ where: { userId }, select: { verified: true, photos: true } }),
    prisma.verificationRequest.findUnique({ where: { userId } }),
  ]);
  const status = profile?.verified ? 'approved' : request?.status === 'pending' ? 'pending' : request?.status === 'rejected' ? 'rejected' : 'none';
  return {
    status,
    rejectReason: status === 'rejected' ? request?.rejectReason ?? null : null,
    hasPhotos: (profile?.photos.length ?? 0) > 0,
  };
};

/** @route GET /api/verification */
export const getVerificationStatus = async (req: AuthRequest, res: Response) => {
  try {
    res.json(await statusFor(req.userId!));
  } catch (error) {
    console.error('Verification status error:', error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

/** @route POST /api/verification/pose — a fresh random pose to copy */
export const getPose = async (req: AuthRequest, res: Response) => {
  try {
    const current = await statusFor(req.userId!);
    if (current.status === 'approved') return res.status(400).json({ error: 'You’re already verified.' });
    if (!current.hasPhotos) return res.status(400).json({ error: 'Add a profile photo first, so we have something to compare with.' });

    const pose = POSES[Math.floor(Math.random() * POSES.length)];
    res.json({ pose: { text: pose.text, emoji: pose.emoji }, poseToken: signPoseToken(req.userId!, pose.id), expiresInMinutes: POSE_TOKEN_MINUTES });
  } catch (error) {
    console.error('Verification pose error:', error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

/** Emails the admins that a selfie is waiting. Never throws. */
const notifyAdmins = async (name: string) => {
  const admins = (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim()).filter(Boolean);
  if (admins.length === 0) return;
  const pending = await prisma.verificationRequest.count({ where: { status: 'pending' } });
  const url = `${APP_URL()}/admin/verifications`;
  await Promise.all(
    admins.map((to) =>
      sendEmail({
        to,
        subject: `Selfie to review: ${name}`,
        text: `${name} sent a verification selfie.\n\nWaiting for review: ${pending}\n\nReview them at ${url}`,
        html: `<p>${name.replace(/[<>&]/g, '')} sent a verification selfie.</p><p>Waiting for review: ${pending}</p><p><a href="${url}">Review selfies</a></p>`,
      }).catch((error) => console.error('Could not email admins about a selfie:', error))
    )
  );
};

/** @route POST /api/verification  multipart: selfie (image), poseToken */
export const submitSelfie = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    if (!req.file) return res.status(400).json({ error: 'Please take a selfie.' });
    if (!isRealImage(req.file.buffer)) return res.status(400).json({ error: 'That file isn’t a photo. Please take a selfie.' });

    const pose = poseFromToken(req.body?.poseToken, userId);
    if (!pose) return res.status(400).json({ error: 'That pose has expired. Please start again for a new one.' });

    const current = await statusFor(userId);
    if (current.status === 'approved') return res.status(400).json({ error: 'You’re already verified.' });

    const selfiePath = await saveSelfie(userId, req.file);
    // A new attempt replaces any earlier one, and its selfie is deleted
    const previous = await prisma.verificationRequest.findUnique({ where: { userId }, select: { selfiePath: true } });
    await prisma.verificationRequest.upsert({
      where: { userId },
      create: { userId, pose: `${pose.emoji} ${pose.text}`, selfiePath, status: 'pending' },
      update: { pose: `${pose.emoji} ${pose.text}`, selfiePath, status: 'pending', rejectReason: null, reviewedAt: null, createdAt: new Date() },
    });
    if (previous?.selfiePath && previous.selfiePath !== selfiePath) await removeSelfie(previous.selfiePath);

    res.json({ status: 'pending' });

    const profile = await prisma.profile.findUnique({ where: { userId }, select: { name: true } });
    await notifyAdmins(profile?.name || 'Someone');
  } catch (error) {
    console.error('Submit selfie error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'Couldn’t send your selfie. Please try again.' });
  }
};

/** @route GET /api/admin/verifications — selfies waiting for review, oldest first */
export const listPendingVerifications = async (_req: AuthRequest, res: Response) => {
  try {
    const requests = await prisma.verificationRequest.findMany({
      where: { status: 'pending' },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { email: true, profile: { select: { name: true, age: true, photos: true } } } } },
    });
    const items = await Promise.all(
      requests.map(async (r) => ({
        id: r.id,
        name: r.user.profile?.name ?? 'Unknown',
        age: r.user.profile?.age ?? null,
        email: r.user.email,
        photos: r.user.profile?.photos ?? [],
        pose: r.pose,
        submittedAt: r.createdAt,
        selfieUrl: r.selfiePath ? await signedSelfieUrl(r.selfiePath) : null,
      }))
    );
    res.json(items);
  } catch (error) {
    console.error('List verifications error:', error);
    res.status(500).json({ error: 'Something went wrong' });
  }
};

/** @route POST /api/admin/verifications/:id  { decision: 'approve' | 'reject', reason? } */
export const reviewVerification = async (req: AuthRequest, res: Response) => {
  try {
    const decision = req.body?.decision;
    if (decision !== 'approve' && decision !== 'reject') return res.status(400).json({ error: 'Choose approve or reject' });
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, MAX_REJECT_REASON) : '';

    const request = await prisma.verificationRequest.findUnique({ where: { id: req.params.id } });
    if (!request || request.status !== 'pending') return res.status(404).json({ error: 'Already reviewed, or not found' });

    const approved = decision === 'approve';
    await prisma.$transaction([
      prisma.verificationRequest.update({
        where: { id: request.id },
        data: { status: approved ? 'approved' : 'rejected', rejectReason: approved ? null : reason || null, reviewedAt: new Date(), selfiePath: null },
      }),
      prisma.profile.update({
        where: { userId: request.userId },
        data: approved ? { verified: true, verifiedAt: new Date() } : { verified: false, verifiedAt: null },
      }),
    ]);
    // Reviewed: the selfie is no longer needed
    await removeSelfie(request.selfiePath);

    res.json({ ok: true });

    // Tell them straight away: live if the app is open, push if it's closed
    req.app.get('io')?.to(`user:${request.userId}`).emit('verification_updated', { status: approved ? 'approved' : 'rejected' });
    await sendPush(request.userId, approved
      ? { title: '✓ You’re verified!', body: 'Your profile now shows the verified badge.', url: '/home', tag: 'verification' }
      : { title: 'Verification not approved', body: reason || 'Your selfie didn’t match your photos. You can try again.', url: '/home', tag: 'verification' });
  } catch (error) {
    console.error('Review verification error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'Something went wrong' });
  }
};
