import { DM_Sans, Oxanium } from "next/font/google"

import "../../../packages/ui/src/styles/globals.css"
import { ThemeProvider } from "@/components/theme-provider"

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-sans" })
const oxanium = Oxanium({ subsets: ["latin"], variable: "--aurora-font-secondary" })

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`font-sans antialiased ${dmSans.variable} ${oxanium.variable}`}
    >
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
