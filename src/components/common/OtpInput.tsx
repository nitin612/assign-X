import React, { useEffect, useRef } from 'react';

export interface OtpInputProps {
  value: string;
  onChange: (next: string) => void;
  onComplete: (code: string) => void;
  disabled?: boolean;
  locked?: boolean;
  hasError?: boolean;
  errorShakeKey?: number;
  describedBy?: string;
}

/**
 * Six-box OTP input (PRD 8.7):
 * - Auto-advance on digit entry
 * - Paste support for 6 digits
 * - Auto-submit on 6th digit
 * - Clears, shakes, and refocuses box 0 when errorShakeKey increments
 */
export const OtpInput: React.FC<OtpInputProps> = ({
  value,
  onChange,
  onComplete,
  disabled = false,
  locked = false,
  hasError = false,
  errorShakeKey = 0,
  describedBy,
}) => {
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const lastSubmittedRef = useRef<string>('');
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (errorShakeKey > 0) {
      lastSubmittedRef.current = '';
      inputsRef.current[0]?.focus();
    }
  }, [errorShakeKey]);

  const setDigitAt = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const nextArr = [...digits];
      nextArr[index] = '';
      onChange(nextArr.join(''));
      return;
    }

    if (clean.length > 1) {
      const sliced = clean.slice(0, 6);
      onChange(sliced);
      const focusIdx = Math.min(sliced.length, 5);
      inputsRef.current[focusIdx]?.focus();
      if (sliced.length === 6 && sliced !== lastSubmittedRef.current) {
        lastSubmittedRef.current = sliced;
        onComplete(sliced);
      }
      return;
    }

    const nextArr = [...digits];
    nextArr[index] = clean;
    const joined = nextArr.join('');
    onChange(joined);

    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
    if (joined.length === 6 && !joined.includes('') && joined !== lastSubmittedRef.current) {
      lastSubmittedRef.current = joined;
      onComplete(joined);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const nextArr = [...digits];
        nextArr[index] = '';
        onChange(nextArr.join(''));
      } else if (index > 0) {
        const nextArr = [...digits];
        nextArr[index - 1] = '';
        onChange(nextArr.join(''));
        inputsRef.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputsRef.current[index + 1]?.focus();
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(pasted.length, 5);
    inputsRef.current[focusIdx]?.focus();
    if (pasted.length === 6 && pasted !== lastSubmittedRef.current) {
      lastSubmittedRef.current = pasted;
      onComplete(pasted);
    }
  };

  return (
    <div
      key={errorShakeKey}
      className={`grid grid-cols-6 gap-2 sm:gap-2.5 ${errorShakeKey > 0 ? 'animate-otp-shake' : ''}`}
      role="group"
      aria-label="6-digit verification code"
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          disabled={disabled || locked}
          value={digit}
          aria-label={`Digit ${idx + 1} of 6`}
          aria-invalid={hasError ? 'true' : undefined}
          aria-describedby={describedBy}
          onChange={(e) => setDigitAt(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          className={`min-h-[48px] w-full text-center text-lg sm:text-xl font-mono font-bold rounded-xl border transition-colors bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 ${
            hasError
              ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 dark:border-white/15 focus:border-[#EE6B50] focus:ring-[#EE6B50]/20'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        />
      ))}
    </div>
  );
};
