export default function ClassroomIllustration({ className }) {
  const students = [
    { x: 70, skin: '#8d5524', shirt: '#1f9d55', hand: false },
    { x: 150, skin: '#c68642', shirt: '#2f6fd0', hand: true },
    { x: 230, skin: '#e0ac69', shirt: '#e0a31f', hand: false },
    { x: 310, skin: '#8d5524', shirt: '#2f6fd0', hand: false },
  ]

  return (
    <svg
      viewBox="0 0 600 320"
      className={className}
      role="img"
      aria-label="A teacher teaching a class of happy learners"
    >
      <rect width="600" height="320" rx="20" fill="#e8f1fc" />
      <circle cx="540" cy="55" r="26" fill="#fde68a" />
      <rect y="268" width="600" height="52" fill="#c9dcf5" />

      {/* Board */}
      <rect x="40" y="26" width="310" height="144" rx="10" fill="#0b2a5b" />
      <rect x="50" y="36" width="290" height="124" rx="6" fill="#134082" />
      <text x="72" y="84" fill="#ffffff" fontSize="30" fontFamily="Arial, sans-serif" fontWeight="700">
        2 + 3 = 5
      </text>
      <text x="72" y="126" fill="#9fd9b5" fontSize="26" fontFamily="Arial, sans-serif" fontWeight="700">
        A B C
      </text>

      {/* Teacher */}
      <rect x="436" y="226" width="14" height="44" rx="5" fill="#0b2a5b" />
      <rect x="458" y="226" width="14" height="44" rx="5" fill="#0b2a5b" />
      <rect x="430" y="136" width="48" height="94" rx="16" fill="#1f9d55" />
      <circle cx="454" cy="110" r="24" fill="#8d5524" />
      <path d="M430 104 q24 -30 48 0 q-8 -10 -24 -10 q-16 0 -24 10z" fill="#1c2733" />
      <line x1="434" y1="152" x2="372" y2="118" stroke="#8d5524" strokeWidth="10" strokeLinecap="round" />
      <line x1="372" y1="118" x2="320" y2="96" stroke="#d9a441" strokeWidth="4" strokeLinecap="round" />
      <line x1="474" y1="152" x2="494" y2="190" stroke="#8d5524" strokeWidth="10" strokeLinecap="round" />
      <rect x="486" y="184" width="26" height="34" rx="3" fill="#ffffff" stroke="#0b2a5b" strokeWidth="2" />

      {/* Learners at their desks */}
      {students.map((s) => (
        <g key={s.x}>
          <rect x={s.x - 14} y="221" width="28" height="30" rx="10" fill={s.shirt} />
          <circle cx={s.x} cy="203" r="17" fill={s.skin} />
          <circle cx={s.x - 6} cy="201" r="2" fill="#1c2733" />
          <circle cx={s.x + 6} cy="201" r="2" fill="#1c2733" />
          <path d={`M${s.x - 6} 209 q6 6 12 0`} stroke="#1c2733" strokeWidth="2" fill="none" strokeLinecap="round" />
          {s.hand && (
            <line x1={s.x + 12} y1="228" x2={s.x + 22} y2="190" stroke={s.skin} strokeWidth="8" strokeLinecap="round" />
          )}
          <rect x={s.x - 32} y="246" width="64" height="9" rx="3" fill="#ffffff" stroke="#9db8e0" strokeWidth="2" />
          <rect x={s.x - 26} y="255" width="5" height="14" fill="#9db8e0" />
          <rect x={s.x + 21} y="255" width="5" height="14" fill="#9db8e0" />
          <rect x={s.x - 12} y="239" width="24" height="7" rx="1" fill="#1f9d55" />
        </g>
      ))}
    </svg>
  )
}