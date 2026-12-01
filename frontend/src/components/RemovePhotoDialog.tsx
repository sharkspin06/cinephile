import { useEffect } from 'react';

interface RemovePhotoDialogProps {
  /** The photo to remove, or null when closed */
  photo: string | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** "Remove this photo?" confirmation for Edit Profile, showing the photo being removed */
export default function RemovePhotoDialog({ photo, busy = false, onCancel, onConfirm }: RemovePhotoDialogProps) {
  useEffect(() => {
    if (!photo) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photo, busy, onCancel]);

  if (!photo) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn"
      onClick={() => !busy && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="remove-photo-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-[28px] p-6 pt-7 text-center shadow-2xl animate-sheetUp bg-white"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="" className="mx-auto mb-4 w-20 aspect-[3/4] object-cover rounded-xl shadow-md" />
        <h2 id="remove-photo-title" className="text-lg font-bold text-gray-900">Remove this photo?</h2>
        <p className="mt-1.5 text-sm text-gray-500">It will be deleted from your profile straight away.</p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={onConfirm}
            disabled={busy}
            autoFocus
            className="h-12 rounded-full text-sm font-semibold bg-red-600 hover:bg-red-700 text-white disabled:opacity-60"
          >
            {busy ? 'Removing…' : 'Remove photo'}
          </button>
          <button
            onClick={onCancel}
            disabled={busy}
            className="h-12 rounded-full text-sm font-semibold bg-gray-100 hover:bg-gray-200 text-gray-900"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
