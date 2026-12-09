import type { Metadata } from "next"
import { SystemWorkspace } from "@/components/system-workspace"

export const metadata: Metadata = {
  title: "Calvin Cell",
  description: "Módulos da demonstração completa do sistema Calvin Cell.",
}

export default function SystemPage() {
  return <SystemWorkspace />
}
