import { Request, Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';

/**
 * Simple in-memory rate limits: at most `max` requests per `windowMs` for each key (an IP address,
 * an email, or a signed-in account). Over the limit, the request gets a 429 with `retryAfter` in
 * seconds, which the app already shows as a countdown on the code screens.
 *
 * Kept in this server's memory, so the counts reset on a restart and aren't shared between several
 * servers. That's fine while there's one server; with more, move this to Redis.
 *
 * IP limits are generous on purpose: mobile networks put many people behind one address. The
 * tight limits are per email or per account, which is what attacks actually target.
 */
interface Options {
  /** Keeps each limit's counts apart */
  name: string;
  windowMs: number;
  max: number;
  /** What to count by. Return null to skip limiting this request (e.g. no email given). */
  key: (req: Request) => string | null | undefined;
  /** Only count failed requests (status 400+), e.g. wrong passwords but not successful logins */
  failuresOnly?: boolean;
  message?: string;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
// Most keys are seen once; never keep more than this many in memory
const MAX_KEYS = 50_000;

// Drop expired counts every few minutes so memory stays small
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
}, 5 * 60 * 1000).unref();

const formatWait = (seconds: number) =>
  seconds < 60 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} minute${Math.ceil(seconds / 60) === 1 ? '' : 's'}`;

export const rateLimit = ({ name, windowMs, max, key, failuresOnly = false, message }: Options) =>
  (req: Request, res: Response, next: NextFunction) => {
    const id = key(req);
    if (!id) return next();

    const bucketKey = `${name}:${id}`;
    const now = Date.now();
    let bucket = buckets.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= MAX_KEYS) buckets.clear();
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(bucketKey, bucket);
    }

    if (bucket.count >= max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: message ?? `Too many tries. Please wait ${formatWait(retryAfter)} and try again.`,
        code: 'RATE_LIMITED',
        retryAfter,
      });
    }

    bucket.count += 1;
    if (failuresOnly) {
      const counted = bucket;
      res.on('finish', () => {
        if (res.statusCode < 400 && counted.count > 0) counted.count -= 1;
      });
    }
    next();
  };

// What to count by
export const byIp = (req: Request) => req.ip || req.socket.remoteAddress || 'unknown';
export const byEmail = (req: Request) => {
  const email = req.body?.email ?? req.query?.email;
  return typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null;
};
export const byUser = (req: Request) => (req as AuthRequest).userId ?? null;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** The limits used across the API, in one place so they're easy to tune */
export const limits = {
  // Guessing passwords: wrong attempts only, so people who log in fine are never slowed down
  loginPerEmail: rateLimit({ name: 'login-email', windowMs: 15 * MINUTE, max: 8, key: byEmail, failuresOnly: true,
    message: 'Too many wrong passwords for this account. Please wait 15 minutes, or reset your password.' }),
  loginPerIp: rateLimit({ name: 'login-ip', windowMs: 15 * MINUTE, max: 50, key: byIp, failuresOnly: true }),

  // Sending codes costs an email each: stop one person spraying codes at many addresses
  // (each address also has its own 60-second resend wait in the controller)
  codePerEmail: rateLimit({ name: 'code-email', windowMs: HOUR, max: 6, key: byEmail,
    message: 'Too many codes sent to this email. Please wait a while and try again.' }),
  codePerIp: rateLimit({ name: 'code-ip', windowMs: HOUR, max: 25, key: byIp }),
  // Each code also allows only 5 wrong tries (in the controller)
  verifyPerIp: rateLimit({ name: 'verify-ip', windowMs: 15 * MINUTE, max: 40, key: byIp }),

  passwordResetPerIp: rateLimit({ name: 'reset-ip', windowMs: 15 * MINUTE, max: 15, key: byIp }),
  registerPerIp: rateLimit({ name: 'register-ip', windowMs: HOUR, max: 20, key: byIp }),
  // Stops someone checking a long list of emails to see who has an account
  checkEmailPerIp: rateLimit({ name: 'check-email-ip', windowMs: 15 * MINUTE, max: 60, key: byIp }),
  betaPerIp: rateLimit({ name: 'beta-ip', windowMs: HOUR, max: 10, key: byIp }),
  // Each one sends an email to the team
  betaFeedbackPerIp: rateLimit({ name: 'beta-feedback-ip', windowMs: HOUR, max: 5, key: byIp,
    message: 'Too many feedback forms sent. Please wait a while and try again.' }),

  // Each check runs the face detector
  faceCheckPerIp: rateLimit({ name: 'face-check-ip', windowMs: 10 * MINUTE, max: 30, key: byIp,
    message: 'Too many photos checked. Please wait a few minutes and try again.' }),

  // Signed-in actions, per account (use after authMiddleware)
  selfiePerUser: rateLimit({ name: 'selfie-user', windowMs: HOUR, max: 10, key: byUser,
    message: 'Too many selfies sent. Please wait an hour and try again.' }),
  posePerUser: rateLimit({ name: 'pose-user', windowMs: HOUR, max: 30, key: byUser }),
  reportPerUser: rateLimit({ name: 'report-user', windowMs: HOUR, max: 20, key: byUser }),
  photoUploadPerUser: rateLimit({ name: 'photo-user', windowMs: HOUR, max: 60, key: byUser }),
};
