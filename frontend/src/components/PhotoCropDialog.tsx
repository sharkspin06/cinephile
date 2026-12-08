import { useCallback, useEffect, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { ZoomIn, ZoomOut } from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';

interface PhotoCropDialogProps {
  /** The picked photo, or null when closed */
  file: File | null;
  onCancel: () => void;
  /** Gets the cropped photo as a new JPEG file */
  onConfirm: (cropped: File) => void;
  /** Follow the app's dark mode (Edit profile); sign-up is always light */
  themed?: boolean;
}

// Same shape as photo cards and the profile viewer
const ASPECT = 3 / 4;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
// Longest side of the saved photo: sharp on any phone, well under the upload limit
const MAX_OUTPUT_SIDE = 1600;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });

/** Draws the chosen area of the photo onto a canvas and returns it as a JPEG file */
async function cropToFile(src: string, area: Area, name: string): Promise<File> {
  const image = await loadImage(src);
  const scale = Math.min(1, MAX_OUTPUT_SIDE / Math.max(area.width, area.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  // Transparent PNGs would turn black as JPEG; give them a white background
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new Error('Could not crop the photo');
  const base = name.replace(/\.[^.]+$/, '') || 'photo';
  return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
}

/** Lets someone drag and zoom a new profile picture into a 3:4 frame before it's used */
export default function PhotoCropDialog({ file, onCancel, onConfirm, themed = false }: PhotoCropDialogProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Fresh start for each photo
  useEffect(() => {
    if (!file) {
      setSrc(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setSrc(url);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
    setBusy(false);
    setError('');
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, busy, onCancel]);

  const onCropComplete = useCallback((_: Area, pixels: Area) => setArea(pixels), []);

  const handleConfirm = async () => {
    if (!file || !src || !area) return;
    setBusy(true);
    setError('');
    try {
      onConfirm(await cropToFile(src, area, file.name));
    } catch {
      setBusy(false);
      setError('Couldn’t crop that photo. Please try another one.');
    }
  };

  if (!file || !src) return null;

  const stepZoom = (delta: number) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z + delta)));

  return (
    <ModalPortal>
      <div className={`${themed ? 'theme-surface ' : ''}fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn`}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="crop-photo-title"
          className="w-full max-w-sm rounded-[28px] p-5 pt-6 shadow-2xl animate-sheetUp bg-white"
        >
          <h2 id="crop-photo-title" className="text-lg font-bold text-gray-900 text-center">Adjust your photo</h2>
          <p className="mt-1 text-sm text-gray-500 text-center">Drag to move, pinch or use the slider to zoom.</p>

          <div className="relative mt-4 mx-auto w-full max-w-[260px] aspect-[3/4] rounded-2xl overflow-hidden bg-black">
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              aspect={ASPECT}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
              showGrid={false}
              objectFit="cover"
            />
          </div>

          <div className="mt-4 flex items-center gap-3 px-1">
            <button
              type="button"
              onClick={() => stepZoom(-0.25)}
              disabled={busy || zoom <= MIN_ZOOM}
              aria-label="Zoom out"
              className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-40"
            >
              <ZoomOut className="w-5 h-5" />
            </button>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              disabled={busy}
              aria-label="Zoom"
              className="flex-1 accent-[#1f2937]"
            />
            <button
              type="button"
              onClick={() => stepZoom(0.25)}
              disabled={busy || zoom >= MAX_ZOOM}
              aria-label="Zoom in"
              className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-gray-600 hover:bg-gray-100 disabled:opacity-40"
            >
              <ZoomIn className="w-5 h-5" />
            </button>
          </div>

          {error && <p className="mt-2 text-sm text-red-500 text-center">{error}</p>}

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              onClick={handleConfirm}
              disabled={busy || !area}
              autoFocus
              className="h-12 rounded-full text-sm font-semibold bg-[#1f2937] hover:bg-[#111827] text-white disabled:opacity-60"
            >
              {busy ? 'Cropping…' : 'Use photo'}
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
    </ModalPortal>
  );
}
