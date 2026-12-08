import { API_URL } from './config';

class ApiClient {
  private getHeaders(): HeadersInit {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    };
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...options.headers,
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Request failed' }));
      // Keep the server's machine-readable fields (e.g. code, retryAfter) on the error
      throw Object.assign(new Error(error.error || 'Request failed'), {
        status: response.status,
        code: error.code,
        retryAfter: error.retryAfter,
      });
    }

    return response.json();
  }

  /** Website beta waitlist (no account needed) */
  async joinBeta(name: string, email: string, device: 'android' | 'ios') {
    return this.request<{ joined: boolean }>('/api/beta/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, device }),
    });
  }

  /** How many people have joined the beta, and how many slots there are */
  async getBetaCount() {
    return this.request<{ count: number; limit: number }>('/api/beta/count');
  }

  // Auth
  /** Emails a sign-up code; the address must not be registered yet */
  async sendSignupCode(email: string) {
    return this.request<{ sent: boolean; codeLength: number; expiresInSeconds: number; resendInSeconds: number }>(
      '/api/auth/signup-code',
      { method: 'POST', body: JSON.stringify({ email }) }
    );
  }

  /** Returns the token that register() needs to prove the email was verified */
  async verifySignupCode(email: string, code: string) {
    return this.request<{ verified: boolean; emailVerificationToken: string }>('/api/auth/signup-code/verify', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
  }

  async register(data: {
    email: string;
    password: string;
    name: string;
    birthday: string;
    gender: string;
    emailVerificationToken: string;
  }) {
    return this.request<{ token: string; user: any }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Forgot password: email a code -> check it -> set the new password
  async sendPasswordResetCode(email: string) {
    return this.request<{ sent: boolean; codeLength: number; expiresInSeconds: number; resendInSeconds: number }>(
      '/api/auth/password-reset/code',
      { method: 'POST', body: JSON.stringify({ email }) }
    );
  }

  async verifyPasswordResetCode(email: string, code: string) {
    return this.request<{ verified: boolean; resetToken: string }>('/api/auth/password-reset/verify', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
  }

  async resetPassword(resetToken: string, newPassword: string) {
    return this.request<{ success: boolean }>('/api/auth/password-reset', {
      method: 'POST',
      body: JSON.stringify({ resetToken, newPassword }),
    });
  }

  async login(email: string, password: string) {
    return this.request<{ token: string; user: any }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  // Profile
  async updateProfile(data: any) {
    return this.request<any>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  addPhoto(file: File) {
    return this.sendPhoto('/api/profile/photos', file);
  }

  /** Removes one of your extra photos (not the profile picture); returns the photos left */
  removePhoto(photoUrl: string) {
    return this.request<{ photos: string[] }>('/api/profile/photos', {
      method: 'DELETE',
      body: JSON.stringify({ photoUrl }),
    });
  }

  private async sendPhoto(endpoint: string, file: File) {
    const formData = new FormData();
    formData.append('photo', file);

    const token = localStorage.getItem('token');
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw Object.assign(new Error(error.error || 'Failed to upload photo'), { code: error.code });
    }

    return response.json();
  }

  /**
   * Whether a photo would be accepted as a profile picture (it has to show a face).
   * Works before sign-up. If the check can't be reached it says yes; the upload checks again anyway.
   */
  async checkFace(file: File): Promise<{ ok: boolean; error?: string }> {
    const formData = new FormData();
    formData.append('photo', file);
    try {
      const response = await fetch(`${API_URL}/api/profile/face-check`, { method: 'POST', body: formData });
      const data = await response.json().catch(() => ({}));
      if (response.ok) return { ok: data.ok !== false, error: data.error };
      return { ok: false, error: data.error || 'Couldn’t check that photo. Please try another.' };
    } catch {
      return { ok: true };
    }
  }

}

export const api = new ApiClient();
