import { Button } from '@workspace/ui/components/button'
import { Card } from '@workspace/ui/components/card'
import type { ReactNode } from 'react'

export function Spot04({ label = 'Visitors', value = '18,204', period = 'This week', children }: {
  label?: string
  value?: string
  period?: string
  children?: ReactNode
} = {}) {
  return (
    <Card className="w-full max-w-64 min-w-0 gap-4 p-4 shadow-sm">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1 break-words">
            <span className="text-muted-foreground text-xs">{label}</span>
          <span className="text-xl font-semibold tracking-tight tabular-nums">
              {value}
          </span>
        </div>
        {children ? <span className="min-w-0 break-words text-xs text-muted-foreground">{period}</span> : <Button variant="outline" size="xs">{period}</Button>}
      </div>

      {children ?? <svg
        viewBox="0 0 240 60"
        className="h-14 w-full"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id="spot-04-fill" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              className="text-primary"
              stopColor="currentColor"
              stopOpacity="0.22"
            />
            <stop
              offset="100%"
              className="text-primary"
              stopColor="currentColor"
              stopOpacity="0"
            />
          </linearGradient>
        </defs>
        <path
          d="M0 44 C 30 40, 45 20, 70 24 S 120 12, 150 28 S 205 8, 240 16 L 240 60 L 0 60 Z"
          fill="url(#spot-04-fill)"
        />
        <path
          d="M0 44 C 30 40, 45 20, 70 24 S 120 12, 150 28 S 205 8, 240 16"
          className="text-primary stroke-current"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      </svg>}
    </Card>
  )
}
