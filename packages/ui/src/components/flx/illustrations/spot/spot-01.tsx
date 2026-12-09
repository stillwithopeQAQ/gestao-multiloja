import { TrendingUp } from 'lucide-react'

import { Badge } from '@workspace/ui/components/badge'
import { Card } from '@workspace/ui/components/card'
import { cn } from '@workspace/ui/lib/utils'

const sizeStyles = {
  default: {
    shell: 'h-40',
    cardWrap: 'w-full max-w-56 min-w-0',
    backCard:
      'absolute -top-2 right-1 h-28 w-44 max-w-[80%] rotate-3 rounded-2xl opacity-60',
    frontCard: 'rounded-2xl p-4',
    label: 'text-xs',
    headerGap: 'gap-2',
    value: 'mt-2 text-2xl',
    chart: 'mt-4 h-12 gap-1',
  },
  lg: {
    shell: 'h-64 sm:h-72',
    cardWrap: 'w-full max-w-md',
    backCard:
      'absolute -top-5 right-2 h-full w-3/4 rotate-6 rounded-2xl opacity-50 sm:right-0',
    frontCard: 'rounded-2xl p-6',
    label: 'text-sm',
    headerGap: 'gap-2',
    value: 'mt-4 text-3xl',
    chart: 'mt-6 h-20 gap-2',
  },
} as const

const sparkBySize = {
  default: [
    'h-3',
    'h-5',
    'h-4',
    'h-6',
    'h-4',
    'h-7',
    'h-5',
    'h-6',
    'h-4',
    'h-7',
    'h-5',
    'h-6',
  ],
  lg: [
    'h-6',
    'h-10',
    'h-8',
    'h-14',
    'h-9',
    'h-16',
    'h-12',
    'h-20',
    'h-10',
    'h-16',
    'h-14',
    'h-20',
  ],
} as const

export function Spot01({
  size = 'default',
  className,
  label = 'Revenue',
  value = '$48,262',
  badge = '12%',
  data,
}: Readonly<{
  size?: keyof typeof sizeStyles
  className?: string
  label?: string
  value?: string
  badge?: string
  data?: readonly number[]
}>) {
  const vs = sizeStyles[size]
  const spark = sparkBySize[size]
  const max = data ? Math.max(1, ...data) : 1

  return (
    <div
      className={cn(
        'relative flex w-full items-center justify-center',
        vs.shell,
        className,
      )}
    >
      <div className={cn('relative', vs.cardWrap)}>
        <Card className={cn('gap-0 p-0 shadow-sm', vs.backCard)} />

        <Card className={cn('relative gap-0 shadow-sm', vs.frontCard)}>
          <div
            className={cn('flex min-w-0 flex-wrap items-center justify-between', vs.headerGap)}
          >
            <span
              className={cn('min-w-0 break-words text-muted-foreground font-medium', vs.label)}
            >
              {label}
            </span>
            <Badge
              variant="secondary"
              className="max-w-full gap-1 whitespace-normal break-words text-emerald-600 dark:text-emerald-400"
            >
              <TrendingUp className="size-3" />
              {badge}
            </Badge>
          </div>

          <div
            className={cn('break-words font-semibold tracking-tight tabular-nums', vs.value)}
          >
            {value}
          </div>

          <div className={cn('flex w-full items-end', vs.chart)}>
            {data ? data.map((number, index) => (
              <div key={index} className="bg-primary/60 min-w-0 flex-1 rounded-full" style={{ height: `${(number / max) * 100}%` }} />
            )) : spark.map((height, index) => (
              <div
                key={index}
                className={cn(
                  'bg-primary/60 min-w-0 flex-1 rounded-full',
                  height,
                )}
              />
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
