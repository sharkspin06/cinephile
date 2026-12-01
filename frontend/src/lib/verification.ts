import { API_URL } from './config';

/** Selfie verification (see backend verification.controller.ts) */
export type VerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';
export interface VerificationState {
  status: VerificationStatus;
  rejectReason: string | null;
  hasPhotos: boolean;
}
export interface PoseChallenge {
  pose: { text: string; emoji: string };
  poseToken: string;
  expiresInMinutes: number;
}

const authHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { ...init, headers: { ...authHeaders(), ...(init.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data as T;
}

export const getVerification = () => call<VerificationState>('/api/verification');

export const getPose = () => call<PoseChallenge>('/api/verification/pose', { method: 'POST' });

export const sendSelfie = (selfie: File, poseToken: string) => {
  const form = new FormData();
  form.append('selfie', selfie);
  form.append('poseToken', poseToken);
  return call<{ status: VerificationStatus }>('/api/verification', { method: 'POST', body: form });
};

// Admin review queue
export interface PendingVerification {
  id: string;
  name: string;
  age: number | null;
  email: string;
  photos: string[];
  pose: string;
  submittedAt: string;
  selfieUrl: string | null;
}

export const getPendingVerifications = () => call<PendingVerification[]>('/api/admin/verifications');

export const reviewVerification = (id: string, decision: 'approve' | 'reject', reason?: string) =>
  call<{ ok: true }>(`/api/admin/verifications/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, reason }),
  });
