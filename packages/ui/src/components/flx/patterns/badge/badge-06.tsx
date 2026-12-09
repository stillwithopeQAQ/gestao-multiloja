import { Badge } from '@workspace/ui/components/badge'

export function Badge06({ count, label }: { count?: number; label?: string } = {}) {
  if (count !== undefined) {
    return <Badge aria-label={label} variant="secondary" className="min-w-5 justify-center rounded-full px-1.5 tabular-nums">{count}</Badge>
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge className="min-w-5 justify-center rounded-full px-1 tabular-nums">
        3
      </Badge>
      <Badge
        variant="secondary"
        className="min-w-5 justify-center rounded-full px-1 tabular-nums"
      >
        24
      </Badge>
      <Badge
        variant="destructive"
        className="min-w-5 justify-center rounded-full px-1 tabular-nums"
      >
        99+
      </Badge>
    </div>
  )
}
