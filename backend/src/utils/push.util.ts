import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { initializeApp, cert, getApps, type App } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

const prisma = new PrismaClient();

/**
 * Push notifications through Firebase Cloud Messaging, so phones get likes, matches and messages
 * even when the app is closed.
 *
 * Needs a Firebase service account key (Firebase console → Project settings → Service accounts →
 * Generate new private key), given to the server in one of two ways:
 *   FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json   (a file next to package.json)
 *   FIREBASE_SERVICE_ACCOUNT={"type":"service_account",...}         (the whole JSON, e.g. on a host)
 * Without it, push is switched off and everything else keeps working.
 */
let app: App | null | undefined;

function firebase(): App | null {
  if (app !== undefined) return app;
  try {
    const inline = process.env.FIREBASE_SERVICE_ACCOUNT;
    const file = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    const json = inline || (file ? fs.readFileSync(path.resolve(file), 'utf8') : '');
    if (!json) {
      console.warn('[Push] No Firebase service account set (FIREBASE_SERVICE_ACCOUNT_PATH); push notifications are off.');
      app = null;
      return app;
    }
    app = getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(json)) });
  } catch (error) {
    console.error('[Push] Could not start Firebase; push notifications are off:', error);
    app = null;
  }
  return app;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Screen to open when the notification is tapped, e.g. /liked-you */
  url: string;
  /** Notifications with the same tag replace each other (e.g. one per chat) instead of piling up */
  tag?: string;
}

/** A chat message as a push: "💬 Name" with the text (or "📷 Sent a photo"), one notification per chat */
export async function sendMessagePush(
  toUserId: string,
  message: { senderId: string; content?: string | null; imageUrl?: string | null; sender?: { profile?: { name?: string | null } | null } | null }
) {
  const text = message.content?.trim() || (message.imageUrl ? '📷 Sent a photo' : 'New message');
  await sendPush(toUserId, {
    title: `💬 ${message.sender?.profile?.name || 'Someone'}`,
    body: text.length > 150 ? `${text.slice(0, 147)}…` : text,
    url: `/messages/chat?userId=${message.senderId}`,
    tag: `message-${message.senderId}`,
  });
}

/** Sends a push to every phone the user is signed in on. Never throws: a failed push never breaks the request. */
export async function sendPush(userId: string, message: PushMessage) {
  const firebaseApp = firebase();
  if (!firebaseApp) return;

  try {
    const rows = await prisma.pushToken.findMany({ where: { userId }, select: { token: true } });
    if (rows.length === 0) return;
    const tokens = rows.map((r) => r.token);

    const result = await getMessaging(firebaseApp).sendEachForMulticast({
      tokens,
      notification: { title: message.title, body: message.body },
      data: { url: message.url },
      android: {
        priority: 'high',
        notification: { tag: message.tag, channelId: 'default', color: '#1f2937' },
      },
    });

    // Phones that uninstalled the app or reset their token: forget them
    const dead = result.responses
      .map((r, i) => (!r.success && ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(r.error?.code ?? '') ? tokens[i] : null))
      .filter((t): t is string => Boolean(t));
    if (dead.length) await prisma.pushToken.deleteMany({ where: { token: { in: dead } } });
  } catch (error) {
    console.error('[Push] Send failed:', error);
  }
}
