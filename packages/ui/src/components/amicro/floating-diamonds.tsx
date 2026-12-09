"use client"

// Adapted from Amicro's Floating Diamonds. See the accompanying LICENSE.
import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"

export function FloatingDiamonds({ className }: { className?: string }) {
  const reducedMotion = useReducedMotion()

  return (
    <span aria-hidden="true" className={cn("inline-flex min-h-6 shrink-0 items-end gap-2 text-primary", className)}>
      {[0, 1, 2].map(index => (
        <motion.span
          key={index}
          className="size-2.5 rounded-sm bg-current"
          style={{ rotate: 45 }}
          animate={reducedMotion ? { y: 0 } : { y: [0, -10, 0] }}
          transition={reducedMotion ? { duration: 0 } : { duration: 1, repeat: Infinity, delay: index * 0.2, ease: "easeInOut" }}
        />
      ))}
    </span>
  )
}
