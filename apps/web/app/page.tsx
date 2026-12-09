import type { Metadata } from "next"
import { SystemWorkspace } from "@/components/system-workspace"

export const metadata: Metadata = {
  title: "Calvin Cell",
  description: "Acesso ao sistema de logística da Calvin Cell.",
}

export default function Page() {
  return <SystemWorkspace />
}
