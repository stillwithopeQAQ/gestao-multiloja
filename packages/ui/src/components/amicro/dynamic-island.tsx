"use client"

// Adapted from Amicro's Dynamic Island. See the accompanying LICENSE.
import { motion, useReducedMotion } from "motion/react"
import type { ReactNode } from "react"
import { cn } from "@workspace/ui/lib/utils"

export function DynamicIsland({ active = true, children, className }: {
  active?: boolean
  children?: ReactNode
  className?: string
}) {
  const reduce = useReducedMotion()
  const pulse = active && !reduce

  return (
    <motion.span
      layout={children && !reduce ? "size" : false}
      className={cn("inline-flex min-h-8 items-center justify-center gap-2 rounded-full px-4 py-2", !children && "bg-zinc-900 text-white", className)}
      animate={!children ? { width: pulse ? [80, 110, 80] : 80 } : undefined}
      transition={!children && pulse ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" } : { duration: reduce ? 0 : 0.22 }}
    >
      {children}
      {active && (
        <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-2">
          <motion.span
            className="size-1.5 rounded-full bg-emerald-500"
            animate={{ opacity: pulse ? [0.4, 1, 0.4] : 1 }}
            transition={pulse ? { duration: 1.1, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }}
          />
          <span className="flex h-2 items-center gap-1">
            {[0, 1, 2].map(index => (
              <motion.span
                key={index}
                className="w-0.5 rounded-full bg-current"
                animate={{ height: pulse ? [3, 8, 3] : 4 }}
                transition={pulse ? { duration: 0.8, repeat: Infinity, ease: "easeInOut", delay: index * 0.15 } : { duration: 0 }}
              />
            ))}
          </span>
        </span>
      )}
    </motion.span>
  )
}
