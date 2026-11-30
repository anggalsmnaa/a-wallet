interface TallyoLogoProps {
  className?: string;
  variant?: 'emerald' | 'glass';
}

export function TallyoLogo({ className = 'h-10 w-10', variant = 'emerald' }: TallyoLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1024 1024"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="tallyo-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="52%" stopColor="#047857" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
        <linearGradient id="tallyo-card-back" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D1FAE5" />
          <stop offset="100%" stopColor="#A7F3D0" />
        </linearGradient>
        <linearGradient id="tallyo-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F5CA3D" />
          <stop offset="100%" stopColor="#DEB223" />
        </linearGradient>
      </defs>

      {variant === 'emerald' ? (
        <rect width="1024" height="1024" rx="256" fill="url(#tallyo-bg)" />
      ) : (
        <rect width="1024" height="1024" rx="256" fill="#FFFFFF" fillOpacity="0.16" />
      )}

      <rect
        x="256"
        y="218"
        width="440"
        height="120"
        rx="34"
        fill="url(#tallyo-card-back)"
        transform="rotate(-4 476 278)"
      />
      <path
        d="M424 388 H600 V744 C600 778 572 806 538 806 H486 C452 806 424 778 424 744 Z"
        fill="#FFFFFF"
      />
      <path
        d="M232 288 C232 254 260 226 294 226 H730 C764 226 792 254 792 288 V382 C792 416 764 444 730 444 H294 C260 444 232 416 232 382 Z"
        fill="#FFFFFF"
      />
      <line
        x1="296"
        y1="274"
        x2="640"
        y2="274"
        stroke="#E8F5EF"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <rect x="654" y="300" width="96" height="72" rx="36" fill="#047857" opacity="0.12" />
      <circle cx="702" cy="336" r="34" fill="url(#tallyo-gold)" />
    </svg>
  );
}
