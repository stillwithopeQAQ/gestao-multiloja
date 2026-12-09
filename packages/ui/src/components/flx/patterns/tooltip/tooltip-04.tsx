import { BellIcon, SearchIcon, SettingsIcon, TrashIcon } from 'lucide-react'
import type { ReactElement } from 'react'

import { Button } from '@workspace/ui/components/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@workspace/ui/components/tooltip'

const actions = [
  { icon: SearchIcon, label: 'Search' },
  { icon: BellIcon, label: 'Notifications' },
  { icon: SettingsIcon, label: 'Settings' },
  { icon: TrashIcon, label: 'Delete' },
]

export function Tooltip04({ trigger, label }: { trigger?: ReactElement; label?: string } = {}) {
  return (
    <TooltipProvider>
      {trigger ? <Tooltip>
        <TooltipTrigger asChild>{trigger}</TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip> : <div className="flex items-center gap-2">
        {actions.map(({ icon: Icon, label }) => (
          <Tooltip key={label}>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon" aria-label={label}>
                <Icon />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        ))}
      </div>}
    </TooltipProvider>
  )
}
