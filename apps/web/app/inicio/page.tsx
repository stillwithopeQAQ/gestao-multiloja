import type { Metadata } from "next"
import { StudioOverview } from "@/components/studio-overview"
import { StudioShell } from "@/components/studio-shell"

export const metadata: Metadata = {
  title: "Calvin Cell",
  description: "Indicadores e atividade recente da Calvin Cell.",
}

export default function Page() {
  return (
    <StudioShell active="/inicio">
      <StudioOverview />
    </StudioShell>
  )
}
