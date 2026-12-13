import { useId, useState } from 'react'
import { cx } from '../../ui/index.tsx'

export interface ChartPoint {
  label: string
  value: number
  prev?: number
}

/** MailCheap-style responsive interactive SVG chart (area with optional comparison overlay, or rounded bars). */
export function Chart({
  label,
  points,
  kind = 'line',
  compare = false,
  tone = 'emerald',
  height = 180,
}: {
  label: string
  points: ChartPoint[]
  kind?: 'line' | 'bar'
  compare?: boolean
  tone?: 'emerald' | 'neutral' | 'sky'
  height?: number
}) {
  const gradId = useId()
  const [hover, setHover] = useState<number | null>(null)
  if (!points.length) return <p className="py-8 text-center text-sm text-muted-foreground">No data in this period yet.</p>

  const w = 640
  const h = height
  const padX = 8
  const padTop = 14
  const padBot = 24
  const innerW = w - padX * 2
  const innerH = h - padTop - padBot

  const allVals = points.flatMap((p) => (compare && p.prev !== undefined ? [p.value, p.prev] : [p.value]))
  const maxVal = Math.max(1, ...allVals)
  const minVal = kind === 'line' ? Math.min(0, ...allVals) : 0
  const span = Math.max(1, maxVal - minVal)

  const xOf = (i: number) => (points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * innerW)
  const yOf = (v: number) => padTop + innerH - ((v - minVal) / span) * innerH

  const strokeColor = tone === 'emerald' ? '#10b981' : tone === 'sky' ? '#0ea5e9' : 'currentColor'
  const activePoint = hover !== null ? points[hover] : null

  const tickIndices = points.length <= 4 ? points.map((_, i) => i) : [0, Math.floor((points.length - 1) / 2), points.length - 1]

  return (
    <div className="relative select-none" onMouseLeave={() => setHover(null)}>
      {activePoint && hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-lg bg-popover px-2.5 py-1.5 text-xs shadow-md ring-1 ring-foreground/10"
          style={{
            left: `${Math.min(78, Math.max(6, (hover / Math.max(1, points.length - 1)) * 100))}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <p className="font-medium text-foreground">{activePoint.label}</p>
          <p className="text-muted-foreground tabular-nums">
            <span className="font-semibold text-foreground">{activePoint.value.toLocaleString()}</span>
            {compare && activePoint.prev !== undefined && <span className="ml-2 text-muted-foreground">prev {activePoint.prev.toLocaleString()}</span>}
          </p>
        </div>
      )}

      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${w} ${h}`}
        className="h-auto w-full overflow-visible text-foreground"
        style={{ maxHeight: height + 12 }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((t) => {
          const y = padTop + t * innerH
          return <line key={t} x1={padX} x2={w - padX} y1={y} y2={y} className="stroke-border/50" strokeDasharray={t === 1 ? undefined : '3 3'} strokeWidth={1} />
        })}

        {kind === 'line' ? (
          <>
            {compare && points.some((p) => p.prev !== undefined) && (
              <path
                fill="none"
                className="stroke-muted-foreground/45"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                d={points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.prev ?? 0).toFixed(1)}`).join(' ')}
              />
            )}
            <path
              fill={`url(#${gradId})`}
              d={`${points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.value).toFixed(1)}`).join(' ')} L${xOf(points.length - 1).toFixed(1)},${(padTop + innerH).toFixed(1)} L${xOf(0).toFixed(1)},${(padTop + innerH).toFixed(1)} Z`}
            />
            <path
              fill="none"
              stroke={strokeColor}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              d={points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.value).toFixed(1)}`).join(' ')}
            />
            {hover !== null && (
              <>
                <line x1={xOf(hover)} x2={xOf(hover)} y1={padTop} y2={padTop + innerH} className="stroke-border" strokeWidth={1} />
                <circle cx={xOf(hover)} cy={yOf(points[hover]!.value)} r={4} fill={strokeColor} className="stroke-background" strokeWidth={2} />
              </>
            )}
          </>
        ) : (
          points.map((p, i) => {
            const slotW = innerW / Math.max(1, points.length)
            const barW = Math.max(3, Math.min(18, slotW * 0.65))
            const x = padX + i * slotW + (slotW - barW) / 2
            const barH = Math.max(p.value > 0 ? 2 : 0, ((p.value - minVal) / span) * innerH)
            const y = padTop + innerH - barH
            return (
              <rect
                key={p.label + i}
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={Math.min(3, barW / 2)}
                className={cx('transition-opacity', hover === i ? 'fill-foreground' : 'fill-foreground/75')}
              />
            )
          })
        )}

        {points.map((p, i) => {
          const slotW = innerW / Math.max(1, points.length)
          const x = kind === 'bar' ? padX + i * slotW : xOf(i) - slotW / 2
          return (
            <rect
              key={`hit-${i}`}
              x={Math.max(0, x)}
              y={0}
              width={Math.max(6, slotW)}
              height={h}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          )
        })}

        {tickIndices.map((idx) => (
          <text
            key={`tick-${idx}`}
            x={xOf(idx)}
            y={h - 4}
            textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
            className="fill-muted-foreground text-[11px]"
          >
            {points[idx]?.label}
          </text>
        ))}
      </svg>
    </div>
  )
}
