// Notifications for likes, matches and messages: the phone's notification shade in the Android app,
// browser notifications on the website.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

let nextNativeId = Math.floor(Date.now() / 1000) % 1_000_000;

export class NotificationService {
  private static instance: NotificationService;
  private permission: NotificationPermission = 'default';

  private constructor() {
    // Only check permission in browser environment
    if (typeof window !== 'undefined') {
      this.checkPermission();
    }
  }

  static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  private checkPermission() {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      this.permission = Notification.permission;
    }
  }

  async requestPermission(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      console.log('This browser does not support notifications');
      return false;
    }

    // Re-read every time: the person may have changed it in browser/site settings since load
    this.checkPermission();
    if (this.permission === 'granted') {
      return true;
    }

    if (this.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      this.permission = permission;
      return permission === 'granted';
    }

    return false;
  }

  showNotification(title: string, options?: NotificationOptions) {
    if (typeof window === 'undefined') {
      return;
    }

    // The Android app has no browser notifications: post to the phone's notification shade instead.
    // Tapping it opens options.data.url (see LiveUpdates).
    if (Capacitor.isNativePlatform()) {
      // In the background, Firebase push already shows it (lib/push.ts); posting here too would double it
      if (document.visibilityState !== 'visible') return;
      LocalNotifications.checkPermissions()
        .then(({ display }) => {
          if (display !== 'granted') return;
          return LocalNotifications.schedule({
            notifications: [{ id: nextNativeId++, title, body: options?.body || '', extra: { url: options?.data?.url || '/' } }],
          });
        })
        .catch((error) => console.error('Error showing notification:', error));
      return;
    }

    this.checkPermission();
    if (this.permission !== 'granted') {
      console.log('Notification permission not granted');
      return;
    }

    const defaultOptions: NotificationOptions = {
      icon: '/images/mflogo.png',
      badge: '/images/mflogo.png',
      tag: 'matchflix-notification',
      requireInteraction: false,
      ...options,
    };

    try {
      const notification = new Notification(title, defaultOptions);

      // Auto close after 5 seconds
      setTimeout(() => {
        notification.close();
      }, 5000);

      // Handle click
      notification.onclick = (event) => {
        event.preventDefault();
        window.focus();
        notification.close();
        
        // Navigate to the URL if provided in data
        if (options?.data?.url) {
          window.location.href = options.data.url;
        }
      };

      return notification;
    } catch (error) {
      console.error('Error showing notification:', error);
    }
  }

  showMatchNotification(userName: string, userImage: string, userId: string) {
    this.showNotification(`🎉 New Match!`, {
      body: `You matched with ${userName}! Start chatting now.`,
      icon: userImage,
      tag: `match-${userId}`,
      data: {
        url: `/messages/chat?userId=${userId}`,
        type: 'match',
        userId,
      },
    });
  }

  showMessageNotification(userName: string, message: string, userImage: string, userId: string) {
    this.showNotification(`💬 ${userName}`, {
      body: message,
      icon: userImage,
      tag: `message-${userId}`,
      data: {
        url: `/messages/chat?userId=${userId}`,
        type: 'message',
        userId,
      },
    });
  }

  showLikeNotification(userName: string, userImage: string, userId: string) {
    this.showNotification(`❤️ Someone likes you!`, {
      body: `${userName} liked your profile. Check them out!`,
      icon: userImage,
      tag: `like-${userId}`,
      data: {
        url: `/liked-you`,
        type: 'like',
        userId,
      },
    });
  }
}

export const notificationService = NotificationService.getInstance();
