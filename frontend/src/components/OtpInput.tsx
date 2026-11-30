import { useEffect, useRef } from 'react';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Runs once the whole code is typed */
  onComplete?: (value: string) => void;
  length?: number;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}

/** One plain field for the emailed code; only digits are kept, and it submits itself once the code is complete */
export default function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  invalid = false,
  autoFocus = false,
}: OtpInputProps) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  // Ready to type again when the code is cleared (e.g. after a wrong code)
  useEffect(() => {
    if (value === '' && !disabled) input.current?.focus();
  }, [value, disabled]);

  const handleChange = (raw: string) => {
    // Pasted codes and the keyboard's code suggestion may include spaces or dashes
    const clean = raw.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length && clean !== value) onComplete?.(clean);
  };

  return (
    <input
      ref={input}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      aria-label={`${length}-digit code`}
      aria-invalid={invalid || undefined}
      placeholder={`Enter ${length}-digit code`}
      value={value}
      disabled={disabled}
      onChange={(e) => handleChange(e.target.value)}
      className={`w-full h-14 px-5 rounded-full border bg-[#f1f2f4] hover:bg-[#e9ebee] focus:bg-[#e5e7eb] text-center text-xl font-semibold tracking-[0.3em] text-[#111827] placeholder:text-[#6b7280] placeholder:text-base placeholder:font-normal placeholder:tracking-normal outline-none transition-colors duration-200 ease-out disabled:opacity-60 ${
        invalid ? 'border-red-400' : 'border-transparent'
      }`}
    />
  );
}
