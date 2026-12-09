"use client"

import { motion, useReducedMotion } from "motion/react"

const letters = new Intl.Segmenter("pt-BR", { granularity: "grapheme" })

export function BlurUpChar({ text }: { text: string }) {
  const reduce = useReducedMotion()
  if (reduce) return <span>{text}</span>

  let delay = 0

  return (
    <span>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.split(/(\s+)/).map((word, wordIndex) => /^\s+$/.test(word) ? word : (
          <span key={wordIndex} className="inline-block">
            {Array.from(letters.segment(word), (entry, index) => {
              const start = delay
              delay = Math.min(0.45, start + 0.025)
              return (
                <motion.span
                  key={index}
                  className="inline-block"
                  initial={{ y: 6, opacity: 0, filter: "blur(4px)" }}
                  animate={{ y: 0, opacity: 1, filter: "blur(0)" }}
                  transition={{ duration: 0.24, delay: start }}
                >{entry.segment}</motion.span>
              )
            })}
          </span>
        ))}
      </span>
    </span>
  )
}
