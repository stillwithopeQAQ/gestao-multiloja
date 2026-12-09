import type { NextConfig } from "next"

const publicar = process.env.NEXT_PUBLIC_CALVIN_PRODUCAO === "1"

const nextConfig: NextConfig = {
  devIndicators: false,
  transpilePackages: ["@workspace/ui"],
  ...(publicar ? { output: "export", trailingSlash: true } : {}),
}

export default nextConfig
