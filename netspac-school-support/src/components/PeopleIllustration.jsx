export default function PeopleIllustration() {
  const kids = [
    { x: 70, skin: '#8d5524', shirt: '#2f6fd0' },
    { x: 130, skin: '#c68642', shirt: '#e0a31f' },
    { x: 190, skin: '#5c3a1e', shirt: '#1f9d55' },
    { x: 250, skin: '#e0ac69', shirt: '#d9534f' },
  ]
  return (
    <svg viewBox="0 0 400 240" className="people-art" role="img" aria-label="Teachers and students learning together">
      <rect width="400" height="240" rx="18" fill="#e8f1fc" />
      <circle cx="350" cy="44" r="20" fill="#fde68a" />
      <rect y="196" width="400" height="44" fill="#c9dcf5" />

      <g>
        <rect x="318" y="118" width="40" height="80" rx="14" fill="#0b2a5b" />
        <circle cx="338" cy="96" r="20" fill="#8d5524" />
        <path d="M318 92 q20 -26 40 0 q-7 -8 -20 -8 q-13 0 -20 8z" fill="#1c2733" />
        <rect x="324" y="196" width="10" height="26" rx="4" fill="#1c2733" />
        <rect x="342" y="196" width="10" height="26" rx="4" fill="#1c2733" />
      </g>
      <g>
        <rect x="14" y="124" width="40" height="74" rx="14" fill="#1f9d55" />
        <circle cx="34" cy="102" r="19" fill="#c68642" />
        <path d="M15 98 q19 -26 38 0 q-7 -8 -19 -8 q-12 0 -19 8z" fill="#1c2733" />
        <rect x="20" y="196" width="10" height="26" rx="4" fill="#1c2733" />
        <rect x="38" y="196" width="10" height="26" rx="4" fill="#1c2733" />
      </g>

      {kids.map((k) => (
        <g key={k.x}>
          <rect x={k.x - 15} y="140" width="30" height="46" rx="11" fill={k.shirt} />
          <circle cx={k.x} cy="120" r="17" fill={k.skin} />
          <circle cx={k.x - 6} cy="118" r="2" fill="#1c2733" />
          <circle cx={k.x + 6} cy="118" r="2" fill="#1c2733" />
          <path d={`M${k.x - 6} 126 q6 6 12 0`} stroke="#1c2733" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x={k.x - 14} y="186" width="10" height="28" rx="4" fill="#1c2733" />
          <rect x={k.x + 4} y="186" width="10" height="28" rx="4" fill="#1c2733" />
        </g>
      ))}

      <rect x="296" y="164" width="22" height="30" rx="3" fill="#fff" stroke="#0b2a5b" strokeWidth="2" />
      <line x1="300" y1="172" x2="314" y2="172" stroke="#9db8e0" strokeWidth="2" />
      <line x1="300" y1="178" x2="314" y2="178" stroke="#9db8e0" strokeWidth="2" />
    </svg>
  )
}