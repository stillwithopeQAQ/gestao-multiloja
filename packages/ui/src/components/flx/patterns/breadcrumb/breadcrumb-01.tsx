import { Fragment } from 'react'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@workspace/ui/components/breadcrumb'

export function Breadcrumb01({ segments, current = 'Breadcrumb' }: {
  segments?: { label: string; href?: string }[]
  current?: string
} = {}) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {(segments ?? [{ label: 'Home', href: '#' }, { label: 'Documentation', href: '#' }]).map(({ label, href }) => (
          <Fragment key={label}>
            <BreadcrumbItem>{href ? <BreadcrumbLink href={href}>{label}</BreadcrumbLink> : label}</BreadcrumbItem>
            <BreadcrumbSeparator />
          </Fragment>
        ))}
        <BreadcrumbItem>
          <BreadcrumbPage>{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}
