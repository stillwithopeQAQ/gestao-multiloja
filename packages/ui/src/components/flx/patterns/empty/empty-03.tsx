import { SearchIcon } from 'lucide-react'

import { Button } from '@workspace/ui/components/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@workspace/ui/components/empty'

export function Empty03({
  title = 'No results found',
  description = 'No matches for “quarterly report”. Try a different term or clear the filters.',
  clearLabel = 'Clear filters',
  onClear,
  className = 'w-full max-w-md',
}: { title?: string; description?: string; clearLabel?: string; onClear?: () => void; className?: string } = {}) {
  return (
    <Empty className={className}>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="sm" onClick={onClear}>
          {clearLabel}
        </Button>
      </EmptyContent>
    </Empty>
  )
}
