import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Camera, RotateCcw, ShieldCheck } from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';
import { useTheme } from '@/contexts/ThemeContext';
import { getPose, sendSelfie, type PoseChallenge } from '@/lib/verification';

interface VerifyDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called once the selfie is sent and waiting for review */
  onSent: () => void;
}

type Step = 'intro' | 'pose' | 'preview' | 'sent';

/**
 * Get verified: copy a random pose, take a selfie with the front camera, send it for review.
 * The pose comes from the server and is only valid for a few minutes, which shows the selfie is new.
 */
export default function VerifyDialog({ open, onClose, onSent }: VerifyDialogProps) {
  const { isDarkMode } = useTheme();
  const [step, setStep] = useState<Step>('intro');
  const [challenge, setChallenge] = useState<PoseChallenge | null>(null);
  const [selfie, setSelfie] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const camera = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep('intro');
    setChallenge(null);
    setError('');
    setSelfie(null);
  }, [open]);

  // Free the preview image when it's replaced or the dialog closes
  useEffect(() => () => {
    if (selfie) URL.revokeObjectURL(selfie.url);
  }, [selfie]);

  if (!open) return null;

  const startPose = async () => {
    setBusy(true);
    setError('');
    try {
      setChallenge(await getPose());
      setSelfie(null);
      setStep('pose');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const onPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSelfie({ file, url: URL.createObjectURL(file) });
    setError('');
    setStep('preview');
  };

  const send = async () => {
    if (!selfie || !challenge) return;
    setBusy(true);
    setError('');
    try {
      await sendSelfie(selfie.file, challenge.poseToken);
      setStep('sent');
      onSent();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t send your selfie. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const title = isDarkMode ? 'text-white' : 'text-gray-900';
  const muted = isDarkMode ? 'text-gray-400' : 'text-gray-500';
  const primary = `h-12 w-full rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 ${
    isDarkMode ? 'bg-gray-100 hover:bg-white text-gray-900' : 'bg-[#1f2937] hover:bg-[#111827] text-white'
  }`;
  const secondary = `h-12 w-full rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 ${
    isDarkMode ? 'bg-gray-800 hover:bg-gray-700 text-gray-100' : 'bg-gray-100 hover:bg-gray-200 text-gray-900'
  }`;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn"
        onClick={() => !busy && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="verify-title"
          onClick={(e) => e.stopPropagation()}
          className={`w-full max-w-sm rounded-[28px] p-6 pt-7 shadow-2xl animate-sheetUp ${isDarkMode ? 'bg-gray-900 ring-1 ring-gray-800' : 'bg-white'}`}
        >
          {/* Front camera only: opens the camera straight away on phones */}
          <input ref={camera} type="file" accept="image/*" capture="user" onChange={onPicked} className="hidden" />

          {step === 'intro' && (
            <>
              <span className="mx-auto mb-4 w-14 h-14 rounded-2xl flex items-center justify-center bg-sky-50 text-sky-600">
                <ShieldCheck className="w-7 h-7" />
              </span>
              <h2 id="verify-title" className={`text-lg font-bold text-center ${title}`}>Get verified</h2>
              <p className={`mt-1.5 text-sm text-center ${muted}`}>
                Show people you&apos;re really you. Take a quick selfie copying a pose, and we&apos;ll check it matches your photos.
              </p>
              <ul className={`mt-4 space-y-2 text-sm ${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                <li>✓ A blue badge on your profile once approved</li>
                <li>✓ Your selfie is only seen by our review team</li>
                <li>✓ It&apos;s deleted as soon as it&apos;s been checked</li>
              </ul>
              <p className={`mt-4 text-xs ${muted}`}>
                By continuing, you agree that we use this selfie only to check it matches your profile photos.
              </p>
              {error && <p className="mt-3 text-sm text-red-500 text-center">{error}</p>}
              <div className="mt-5 flex flex-col gap-2.5">
                <button onClick={startPose} disabled={busy} className={primary}>
                  {busy ? 'Getting your pose…' : 'Start'}
                </button>
                <button onClick={onClose} disabled={busy} className={secondary}>Not now</button>
              </div>
            </>
          )}

          {step === 'pose' && challenge && (
            <>
              <p className={`text-xs font-semibold uppercase tracking-wider text-center ${muted}`}>Copy this pose</p>
              <div className="mt-3 mx-auto w-28 h-28 rounded-full flex items-center justify-center text-6xl bg-sky-50 dark:bg-sky-500/10" aria-hidden>
                {challenge.pose.emoji}
              </div>
              <h2 id="verify-title" className={`mt-4 text-lg font-bold text-center ${title}`}>{challenge.pose.text}</h2>
              <p className={`mt-1.5 text-sm text-center ${muted}`}>
                Make sure your face is clear and well lit, with nothing covering it. Take it within {challenge.expiresInMinutes} minutes.
              </p>
              {error && <p className="mt-3 text-sm text-red-500 text-center">{error}</p>}
              <div className="mt-6 flex flex-col gap-2.5">
                <button onClick={() => camera.current?.click()} className={primary}>
                  <Camera className="w-4 h-4" /> Take selfie
                </button>
                <button onClick={onClose} className={secondary}>Cancel</button>
              </div>
            </>
          )}

          {step === 'preview' && selfie && challenge && (
            <>
              <h2 id="verify-title" className={`text-lg font-bold text-center ${title}`}>Does it look right?</h2>
              <p className={`mt-1 text-sm text-center ${muted}`}>
                {challenge.pose.emoji} {challenge.pose.text}
              </p>
              <img src={selfie.url} alt="Your selfie" className="mt-4 w-full max-h-[45vh] object-cover rounded-2xl" />
              {error && <p className="mt-3 text-sm text-red-500 text-center">{error}</p>}
              <div className="mt-5 flex flex-col gap-2.5">
                <button onClick={send} disabled={busy} className={primary}>
                  {busy ? 'Sending…' : 'Send for review'}
                </button>
                {error.includes('expired') ? (
                  <button onClick={startPose} disabled={busy} className={secondary}>
                    <RotateCcw className="w-4 h-4" /> Get a new pose
                  </button>
                ) : (
                  <button onClick={() => camera.current?.click()} disabled={busy} className={secondary}>
                    <RotateCcw className="w-4 h-4" /> Retake
                  </button>
                )}
              </div>
            </>
          )}

          {step === 'sent' && (
            <>
              <span className="mx-auto mb-4 w-14 h-14 rounded-2xl flex items-center justify-center bg-sky-50 text-sky-600">
                <BadgeCheck className="w-7 h-7" />
              </span>
              <h2 id="verify-title" className={`text-lg font-bold text-center ${title}`}>Sent for review</h2>
              <p className={`mt-1.5 text-sm text-center ${muted}`}>
                We&apos;ll check your selfie soon and let you know. Your badge appears as soon as it&apos;s approved.
              </p>
              <button onClick={onClose} className={`mt-6 ${primary}`}>Done</button>
            </>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
