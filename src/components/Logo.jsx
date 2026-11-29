export default function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="logo-svg" aria-label="Netspac logo">
      <rect width="40" height="40" rx="10" fill="#e8f1fc" />
      <path d="M11 19.5 V25 q9 5 18 0 V19.5 l-9 4.2z" fill="#0b2a5b" />
      <polygon points="20,9 35,16 20,23 5,16" fill="#0b2a5b" />
      <line x1="33" y1="17" x2="33" y2="27" stroke="#1f9d55" strokeWidth="2" strokeLinecap="round" />
      <circle cx="33" cy="28" r="2" fill="#1f9d55" />
    </svg>
  )
}