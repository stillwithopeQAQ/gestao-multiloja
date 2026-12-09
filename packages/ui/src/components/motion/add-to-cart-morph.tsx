"use client"

import { useEffect, useState } from "react"
import { ShoppingCart } from "lucide-react"
import { StatefulButton, type ButtonState } from "./button"

export function AddToCartMorph({ onAdd }: { onAdd: () => Promise<boolean> }) {
  const [state, setState] = useState<ButtonState>("idle")

  useEffect(() => {
    if (state !== "success" && state !== "error") return
    const timer = window.setTimeout(() => setState("idle"), 1400)
    return () => window.clearTimeout(timer)
  }, [state])

  async function addItem() {
    setState("loading")
    try {
      setState(await onAdd() ? "success" : "error")
    } catch {
      setState("error")
    }
  }

  return (
    <StatefulButton
      type="button"
      state={state}
      size="sm"
      variant="outline"
      className="max-w-full rounded-xl"
      icon={<ShoppingCart aria-hidden="true" size={16} />}
      loadingText="Adicionando…"
      successText="No carrinho"
      errorText="Revisar produto"
      onClick={addItem}
    >
      Adicionar ao carrinho
    </StatefulButton>
  )
}
