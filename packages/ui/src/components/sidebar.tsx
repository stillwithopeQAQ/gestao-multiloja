"use client"

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ComponentProps,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { IconMenu2, IconX } from "@tabler/icons-react"
import { Dialog } from "radix-ui"
import { cn } from "@workspace/ui/lib/utils"

interface SidebarContextProps {
  open: boolean
  setOpen: Dispatch<SetStateAction<boolean>>
  animate: boolean
  dismiss?: () => void
}

interface SidebarProps {
  children: ReactNode
  open?: boolean
  setOpen?: Dispatch<SetStateAction<boolean>>
  animate?: boolean
}

const SidebarContext = createContext<SidebarContextProps | undefined>(undefined)

export function useSidebar() {
  const context = useContext(SidebarContext)
  if (!context)
    throw new Error("useSidebar must be used within a SidebarProvider")
  return context
}

export function SidebarProvider({
  children,
  open: controlledOpen,
  setOpen: controlledSetOpen,
  animate = true,
}: SidebarProps) {
  const [open, setOpen] = useState(false)
  return (
    <SidebarContext.Provider
      value={{
        open: controlledOpen ?? open,
        setOpen: controlledSetOpen ?? setOpen,
        animate,
      }}
    >
      {children}
    </SidebarContext.Provider>
  )
}

export function Sidebar(props: SidebarProps) {
  return <SidebarProvider {...props} />
}

export function SidebarBody({
  children,
  className,
  ...props
}: Omit<ComponentProps<typeof motion.div>, "children"> & {
  children?: ReactNode
}) {
  return (
    <>
      <DesktopSidebar className={className} {...props}>
        {children}
      </DesktopSidebar>
      <MobileSidebar className={className}>{children}</MobileSidebar>
    </>
  )
}

export function DesktopSidebar({
  children,
  className,
  ...props
}: ComponentProps<typeof motion.div>) {
  const { open, setOpen, animate } = useSidebar()
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      {...props}
      className={cn(
        "sticky top-0 hidden h-svh shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar px-3 py-4 text-sidebar-foreground md:flex",
        className,
      )}
      initial={false}
      animate={{ width: animate && !open ? 64 : 248 }}
      transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      {children}
    </motion.div>
  )
}

export function MobileSidebar({
  children,
  className,
  ...props
}: ComponentProps<"div">) {
  const [open, setOpen] = useState(false)
  const { animate } = useSidebar()
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)")
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false)
    }
    desktop.addEventListener("change", closeOnDesktop)
    return () => desktop.removeEventListener("change", closeOnDesktop)
  }, [])

  return (
    <div
      {...props}
      className="sticky top-0 z-20 flex items-center gap-2 border-b border-sidebar-border bg-sidebar px-4 py-2 text-sidebar-foreground md:hidden"
    >
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <button
            type="button"
            aria-label="Abrir menu"
            className="grid size-10 place-items-center rounded-lg hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <IconMenu2 size={22} aria-hidden="true" />
          </button>
        </Dialog.Trigger>
        <span className="text-sm font-medium">Menu</span>
        <AnimatePresence>
          {open && (
            <Dialog.Portal forceMount>
              <Dialog.Overlay asChild>
                <motion.div
                  className="fixed inset-0 z-40 bg-black/50 md:hidden"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: animate && !reduceMotion ? 0.22 : 0 }}
                />
              </Dialog.Overlay>
              <Dialog.Content asChild aria-describedby={undefined}>
                <motion.div
                  className={cn(
                    "fixed inset-y-0 left-0 z-50 flex w-[min(20rem,calc(100%-2rem))] flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground outline-none md:hidden",
                    className,
                  )}
                  initial={{ x: "-100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "-100%" }}
                  transition={{
                    duration: animate && !reduceMotion ? 0.22 : 0,
                    ease: "easeInOut",
                  }}
                >
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <Dialog.Title className="font-heading text-sm font-bold">
                      Navegação
                    </Dialog.Title>
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        aria-label="Fechar menu"
                        className="grid size-10 place-items-center rounded-lg hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                      >
                        <IconX size={21} aria-hidden="true" />
                      </button>
                    </Dialog.Close>
                  </div>
                  <SidebarContext.Provider
                    value={{
                      open: true,
                      setOpen,
                      animate: false,
                      dismiss: () => setOpen(false),
                    }}
                  >
                    {children}
                  </SidebarContext.Provider>
                </motion.div>
              </Dialog.Content>
            </Dialog.Portal>
          )}
        </AnimatePresence>
      </Dialog.Root>
    </div>
  )
}

interface SidebarLinkProps extends Omit<
  ComponentProps<"a">,
  "href" | "children"
> {
  link: { label: string; href: string; icon: ReactNode }
  onNavigate?: () => void
}

export function SidebarLink({
  link,
  className,
  onClick,
  onNavigate,
  ...props
}: SidebarLinkProps) {
  const { open, animate, dismiss } = useSidebar()
  const reduceMotion = useReducedMotion()

  return (
    <a
      {...props}
      href={link.href}
      aria-label={link.label}
      className={cn(
        "flex min-h-10 items-center gap-3 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        if (onNavigate) {
          event.preventDefault()
          onNavigate()
        }
        dismiss?.()
      }}
    >
      <span
        aria-hidden="true"
        className="flex size-5 shrink-0 items-center justify-center"
      >
        {link.icon}
      </span>
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ opacity: animate && !open ? 0 : 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.13 }}
      >
        {link.label}
      </motion.span>
    </a>
  )
}
