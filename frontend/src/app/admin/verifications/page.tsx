'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, RefreshCw, X } from 'lucide-react';
import { API_URL } from '@/lib/config';
import { getPendingVerifications, reviewVerification, type PendingVerification } from '@/lib/verification';

// Quick reasons a reviewer can pick when rejecting (the person sees the reason)
const REJECT_REASONS = [
  'Your face in the selfie doesn’t match your profile photos.',
  'The pose wasn’t copied. Please try again with the new pose.',
  'Your face wasn’t clearly visible. Try again in better light, with nothing covering it.',
];

const photoUrl = (path: string) => (path.startsWith('http') ? path : `${API_URL}${path}`);

/**
 * Review queue for verification selfies. Only accounts listed in ADMIN_EMAILS on the server can load it.
 * Each selfie is shown next to the person's profile photos; approving or rejecting deletes the selfie.
 */
export default function VerificationReviewPage() {
  const [items, setItems] = useState<PendingVerification[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState(REJECT_REASONS[0]);

  const load = useCallback(async () => {
    setError('');
    try {
      setItems(await getPendingVerifications());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the queue');
      setItems([]);
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('token')) {
      setError('Please sign in with an admin account first.');
      setItems([]);
      return;
    }
    load();
  }, [load]);

  const decide = async (id: string, decision: 'approve' | 'reject') => {
    setBusyId(id);
    try {
      await reviewVerification(id, decision, decision === 'reject' ? reason : undefined);
      setItems((current) => (current ?? []).filter((item) => item.id !== id));
      setRejecting(null);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Verification selfies</h1>
            <p className="text-sm text-gray-500">
              Approve if the selfie shows the same person as the profile photos, copying the requested pose.
            </p>
          </div>
          <button onClick={load} className="h-10 px-4 inline-flex items-center gap-2 rounded-full bg-white ring-1 ring-gray-200 text-sm font-semibold hover:bg-gray-100">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>

        {error && (
          <div className="mt-6 rounded-2xl bg-red-50 ring-1 ring-red-200 p-4 text-sm text-red-700">
            {error}{' '}
            {error.toLowerCase().includes('sign in') && (
              <Link href="/login" className="font-semibold underline">Sign in</Link>
            )}
          </div>
        )}

        {items === null && <p className="mt-10 text-center text-sm text-gray-500">Loading…</p>}
        {items?.length === 0 && !error && (
          <p className="mt-10 text-center text-sm text-gray-500">Nothing to review right now. 🎉</p>
        )}

        <div className="mt-6 space-y-5">
          {items?.map((item) => (
            <div key={item.id} className="rounded-3xl bg-white ring-1 ring-gray-200 p-5 shadow-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold">
                  {item.name}
                  {item.age ? <span className="font-normal text-gray-500">, {item.age}</span> : null}
                  <span className="ml-2 text-xs font-normal text-gray-400">{item.email}</span>
                </p>
                <p className="text-xs text-gray-400">Sent {new Date(item.submittedAt).toLocaleString()}</p>
              </div>
              <p className="mt-1 text-sm">
                Asked to: <span className="font-semibold">{item.pose}</span>
              </p>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4">
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400">Selfie</p>
                  {item.selfieUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.selfieUrl} alt={`${item.name}'s selfie`} className="w-full aspect-[3/4] object-cover rounded-2xl bg-gray-100" />
                  ) : (
                    <div className="w-full aspect-[3/4] rounded-2xl bg-gray-100 flex items-center justify-center text-sm text-gray-400">Selfie missing</div>
                  )}
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400">Profile photos</p>
                  <div className="grid grid-cols-2 gap-2">
                    {item.photos.map((p) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={p} src={photoUrl(p)} alt="" className="w-full aspect-square object-cover rounded-xl bg-gray-100" />
                    ))}
                    {item.photos.length === 0 && <p className="text-sm text-gray-400">No photos</p>}
                  </div>
                </div>
              </div>

              {rejecting === item.id ? (
                <div className="mt-4 rounded-2xl bg-gray-50 p-4">
                  <p className="text-sm font-semibold">Why? (they&apos;ll see this)</p>
                  <div className="mt-2 space-y-1.5">
                    {REJECT_REASONS.map((r) => (
                      <label key={r} className="flex items-start gap-2 text-sm">
                        <input type="radio" name={`reason-${item.id}`} checked={reason === r} onChange={() => setReason(r)} className="mt-1" />
                        {r}
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => decide(item.id, 'reject')} disabled={busyId === item.id} className="h-10 px-5 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-60">
                      {busyId === item.id ? 'Rejecting…' : 'Reject'}
                    </button>
                    <button onClick={() => setRejecting(null)} className="h-10 px-5 rounded-full bg-white ring-1 ring-gray-200 text-sm font-semibold">Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex gap-2">
                  <button onClick={() => decide(item.id, 'approve')} disabled={busyId === item.id} className="h-10 px-5 inline-flex items-center gap-1.5 rounded-full bg-[#1f2937] hover:bg-[#111827] text-white text-sm font-semibold disabled:opacity-60">
                    <Check className="w-4 h-4" /> {busyId === item.id ? 'Approving…' : 'Approve'}
                  </button>
                  <button
                    onClick={() => {
                      setReason(REJECT_REASONS[0]);
                      setRejecting(item.id);
                    }}
                    className="h-10 px-5 inline-flex items-center gap-1.5 rounded-full bg-white ring-1 ring-gray-200 text-sm font-semibold hover:bg-gray-100"
                  >
                    <X className="w-4 h-4" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
