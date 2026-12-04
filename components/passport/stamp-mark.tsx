export const STAMP_COLORS = ['#5eead4', '#ff7a59', '#ffc83d', '#c4b5fd', '#67e8f9'] as const

export function stampColor (index: number): string {
  return STAMP_COLORS[(index - 1) % STAMP_COLORS.length] ?? STAMP_COLORS[0]
}

export function StampMark ({
  index,
  city,
  track,
  color,
  size = 210,
}: {
  index: number
  city: string | null
  track: string
  color: string
  size?: number
}) {
  const pathId = `stamp-ring-${index}-${size}`
  const label = `${(city ?? 'EVENT').toUpperCase()} · ${track.toUpperCase()} · `
  const padded = (label + label).slice(0, 48)
  const radius = 68
  const fontSize = size * 0.064
  const numberSize = size * 0.19

  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" className="overflow-visible">
      <defs>
        <path id={pathId} d="M100,100 m-68,0 a68,68 0 1,1 136,0 a68,68 0 1,1 -136,0" />
      </defs>
      <circle cx="100" cy="100" r="86" fill="none" stroke={color} strokeWidth="2.2" strokeDasharray="7 6" opacity="0.85" />
      <circle cx="100" cy="100" r="76" fill="none" stroke={color} strokeWidth="1.4" opacity="0.55" />
      <circle cx="100" cy="100" r="58" fill="none" stroke={color} strokeWidth="1.6" />
      <text fill={color} stroke="none" fontFamily="var(--font-passport-mono), ui-monospace, monospace" fontWeight="600" fontSize={fontSize} letterSpacing="2.2">
        <textPath href={`#${pathId}`} textLength={Math.round(2 * Math.PI * radius * 0.98)}>{padded}</textPath>
      </text>
      <text x="100" y="78" fill={color} textAnchor="middle" fontFamily="var(--font-passport-mono), ui-monospace, monospace" fontWeight="600" fontSize="9" letterSpacing="1.6">STAMP</text>
      <text x="100" y="118" fill={color} textAnchor="middle" fontFamily="var(--font-passport-display), ui-sans-serif, sans-serif" fontWeight="700" fontSize={numberSize}>
        {String(index).padStart(2, '0')}
      </text>
    </svg>
  )
}
