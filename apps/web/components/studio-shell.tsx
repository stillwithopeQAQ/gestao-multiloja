import type { ReactNode } from "react"
import {
  RiDashboardLine,
  RiBox3Line,
  RiStore2Line,
  RiLogoutBoxRLine,
  RiStackLine,
} from "@remixicon/react"
import {
  Sidebar,
  SidebarBody,
  SidebarLink,
} from "@workspace/ui/components/sidebar"

const links = [
  {
    href: "/inicio",
    label: "Visão geral",
    icon: <RiDashboardLine size={18} />,
  },
  {
    href: "/calvin-cell",
    label: "Logística",
    icon: <RiBox3Line size={18} />,
  },
  {
    href: "/sistema",
    label: "Sistema completo",
    icon: <RiStore2Line size={18} />,
  },
]

export function StudioShell({
  children,
  active,
}: {
  children: ReactNode
  active: (typeof links)[number]["href"]
}) {
  return (
    <div className="min-h-svh bg-neutral-100 p-4 sm:p-4 lg:px-8 dark:bg-[#0c0c0c]">
      <div className="mx-auto flex min-h-[calc(100svh-2rem)] max-w-[90rem] flex-col rounded-xl border border-border bg-background md:flex-row dark:bg-[#181818]">
        <Sidebar>
          <SidebarBody className="rounded-t-xl md:top-4 md:h-[calc(100svh-2rem)] md:rounded-l-xl md:rounded-tr-none dark:bg-[#222]">
            <nav
              aria-label="Navegação do Calvin Cell"
              className="flex flex-1 flex-col gap-1"
            >
              <SidebarLink
                className="mb-6 font-heading font-extrabold"
                link={{
                  href: "/inicio",
                  label: "Calvin Cell",
                  icon: (
                    <span className="grid size-5 place-items-center rounded-[6px] bg-foreground text-background">
                      <RiStackLine size={13} />
                    </span>
                  ),
                }}
              />
              {links.map((link) => (
                <SidebarLink
                  key={link.href}
                  link={link}
                  aria-current={link.href === active ? "page" : undefined}
                  className="aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground"
                />
              ))}
              <SidebarLink
                className="mt-4 text-muted-foreground"
                link={{
                  href: "/",
                  label: "Voltar ao login",
                  icon: <RiLogoutBoxRLine size={18} />,
                }}
              />
            </nav>
          </SidebarBody>
        </Sidebar>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
