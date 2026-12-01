import { BadgeCheck } from 'lucide-react';

/** The ✓ shown next to the name of someone whose selfie matched their photos (manual review) */
export default function VerifiedBadge({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <span title="Verified: their selfie matched their photos" className="inline-flex align-middle">
      <BadgeCheck
        aria-label="Verified"
        className={`${className} shrink-0 text-white fill-sky-500`}
        strokeWidth={2.25}
      />
    </span>
  );
}
