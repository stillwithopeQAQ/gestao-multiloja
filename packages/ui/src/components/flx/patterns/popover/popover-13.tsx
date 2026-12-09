import { FilterIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Badge } from '@workspace/ui/components/badge'
import { Button } from '@workspace/ui/components/button'
import { Field, FieldGroup, FieldLabel } from '@workspace/ui/components/field'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@workspace/ui/components/popover'
import { Separator } from '@workspace/ui/components/separator'
import { ToggleGroup, ToggleGroupItem } from '@workspace/ui/components/toggle-group'

export function Popover13({
  count = 3, label = 'Filters', title = 'Filters',
  description = 'Narrow results by status and priority.',
  children, resetLabel = 'Reset', onReset,
}: { count?: number; label?: string; title?: string; description?: string; children?: ReactNode; resetLabel?: string; onReset?: () => void } = {}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <FilterIcon data-icon="inline-start" />
          {label}
          {count > 0 && <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">
            {count}
          </Badge>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align={children ? 'end' : 'start'} className="w-80 max-w-[calc(100vw-2rem)]">
        <PopoverHeader>
          <PopoverTitle>{title}</PopoverTitle>
          <PopoverDescription>{description}</PopoverDescription>
        </PopoverHeader>
        {children ?? <FieldGroup className="gap-4">
          <Field>
            <FieldLabel>Status</FieldLabel>
            <ToggleGroup
              type="multiple"
              defaultValue={['open', 'in-progress']}
              variant="outline"
              size="sm"
              className="justify-start"
            >
              <ToggleGroupItem value="open">Open</ToggleGroupItem>
              <ToggleGroupItem value="in-progress">In progress</ToggleGroupItem>
              <ToggleGroupItem value="done">Done</ToggleGroupItem>
            </ToggleGroup>
          </Field>
          <Field>
            <FieldLabel>Priority</FieldLabel>
            <ToggleGroup
              type="multiple"
              defaultValue={['high']}
              variant="outline"
              size="sm"
              className="justify-start"
            >
              <ToggleGroupItem value="low">Low</ToggleGroupItem>
              <ToggleGroupItem value="medium">Medium</ToggleGroupItem>
              <ToggleGroupItem value="high">High</ToggleGroupItem>
              <ToggleGroupItem value="urgent">Urgent</ToggleGroupItem>
            </ToggleGroup>
          </Field>
        </FieldGroup>}
        <Separator />
        <div className="flex justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onReset}>
            {resetLabel}
          </Button>
          {!children && <Button size="sm">Apply</Button>}
        </div>
      </PopoverContent>
    </Popover>
  )
}
