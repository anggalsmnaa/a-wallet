import { useRef, useState } from 'react';

interface PinBoxesInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  error?: string;
  helper?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

export function PinBoxesInput({
  id,
  label,
  value,
  onChange,
  error,
  helper,
  disabled = false,
  autoFocus = false,
}: PinBoxesInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  const digits = value.replace(/\D/g, '').slice(0, 6);

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-xs font-bold text-[#111111]">
        {label}
      </label>

      <div
        onClick={() => !disabled && inputRef.current?.focus()}
        className={`relative grid cursor-text grid-cols-6 gap-2 ${disabled ? 'opacity-50' : ''}`}
      >
        <input
          ref={inputRef}
          id={id}
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          maxLength={6}
          disabled={disabled}
          autoFocus={autoFocus}
          value={digits}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="absolute inset-0 h-full w-full opacity-0"
          aria-invalid={Boolean(error)}
        />

        {Array.from({ length: 6 }, (_, idx) => {
          const filled = idx < digits.length;
          const isCurrent = focused && idx === Math.min(digits.length, 5);
          return (
            <div
              key={idx}
              aria-hidden="true"
              className={`flex h-12 items-center justify-center rounded-2xl border-2 transition-colors ${
                error
                  ? 'border-[#C4271B] bg-[#FEF3F2]'
                  : isCurrent
                    ? 'border-[#111111] bg-[#FEF9C3]/40'
                    : filled
                      ? 'border-[#111111] bg-white'
                      : 'border-[#E5E5E0] bg-[#F7F7F5]'
              }`}
            >
              {filled ? (
                <span className="h-3 w-3 rounded-full bg-[#111111]" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-[#D4D4CC]" />
              )}
            </div>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="mt-1.5 text-xs font-semibold text-[#C4271B]">
          {error}
        </p>
      ) : helper ? (
        <p className="mt-1.5 text-[11px] text-[#666666]">{helper}</p>
      ) : null}
    </div>
  );
}
