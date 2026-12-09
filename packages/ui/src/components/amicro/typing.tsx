"use client"

// Adapted from Amicro's Typing. See the accompanying LICENSE.
import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"

export function Typing({ label = "Preparando", className }: { label?: string; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {label}
      <motion.span
        aria-hidden="true"
        className="inline-block h-4 w-0.5 shrink-0 bg-current"
        animate={{ opacity: reduce ? 1 : [1, 0, 1] }}
        transition={reduce ? { duration: 0 } : { duration: 0.8, repeat: Infinity, ease: "linear" }}
      />
    </span>
  )
}
