type Props = {
  onClick: () => void;
};

export default function FloatingOrb({ onClick }: Props) {
  return (
    <button
      type="button"
      className="floating-orb"
      aria-label="Skydriver features"
      onClick={onClick}
    >
      <svg viewBox="0 0 80 80" width="52" height="52" aria-hidden="true">
        <defs>
          <radialGradient id="orbGlow" cx="35%" cy="30%" r="60%">
            <stop offset="0%" stopColor="#e9d5ff" />
            <stop offset="40%" stopColor="#a78bfa" />
            <stop offset="100%" stopColor="#7c3aed" />
          </radialGradient>
          <filter id="drop" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <circle cx="40" cy="40" r="30" fill="url(#orbGlow)" />
        <ellipse cx="30" cy="26" rx="8" ry="5" fill="rgba(255,255,255,0.45)" filter="url(#drop)" />
        <circle cx="32" cy="38" r="4.5" fill="#1e1b4b" />
        <circle cx="48" cy="38" r="4.5" fill="#1e1b4b" />
        <circle cx="33.5" cy="36.5" r="1.6" fill="#fff" />
        <circle cx="49.5" cy="36.5" r="1.6" fill="#fff" />
        <path d="M28 48 Q40 58 52 48" stroke="#1e1b4b" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    </button>
  );
}
