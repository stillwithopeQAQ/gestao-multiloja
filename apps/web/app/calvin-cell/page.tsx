import type { Metadata } from "next"
import { CalvinLogistics } from "@/components/calvin-logistics"
import { StudioShell } from "@/components/studio-shell"

export const metadata: Metadata = {
  title: "Logística | Calvin Cell",
  description: "Painel de pedidos e estoque da Calvin Cell.",
}

export default function Page() {
  return (
    <StudioShell active="/calvin-cell">
      <CalvinLogistics />
    </StudioShell>
  )
}
