import { MoonIcon, SunIcon } from 'lucide-react'

import { Switch } from '@workspace/ui/components/switch'

export function Switch06({ checked, onCheckedChange, label = 'Toggle dark mode' }: {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
  label?: string
} = {}) {
  return (
    <div className="flex items-center gap-2.5">
      <SunIcon className="text-muted-foreground size-4" />
      <Switch {...(checked === undefined ? { defaultChecked: true } : { checked })} onCheckedChange={onCheckedChange} aria-label={label} />
      <MoonIcon className="text-muted-foreground size-4" />
    </div>
  )
}
