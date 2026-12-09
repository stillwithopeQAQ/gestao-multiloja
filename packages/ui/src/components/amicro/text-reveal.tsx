"use client"

// Adapted from Amicro's Text Reveal. See the accompanying LICENSE.
import { motion, useReducedMotion } from "motion/react"
import { cn } from "@workspace/ui/lib/utils"

export function TextReveal({ text, duration = 0.5, staggerDelay = 0.15, className }: {
  text: string
  duration?: number
  staggerDelay?: number
  className?: string
}) {
  const reduce = useReducedMotion()

  return (
    <span className={cn("block", className)}>
      {text.split("\n").map((line, index) => (
        <span key={index} className="block overflow-hidden">
          <motion.span
            initial={reduce ? false : { y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={reduce ? { duration: 0 } : { duration, delay: index * staggerDelay, ease: [0.16, 1, 0.3, 1] }}
            className="block"
          >{line}</motion.span>
        </span>
      ))}
    </span>
  )
}
