"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  RiArrowRightUpLine,
  RiEyeLine,
  RiEyeOffLine,
  RiFlashlightLine,
  RiMailLine,
  RiStackLine,
} from "@remixicon/react"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { FluidTabs } from "@workspace/ui/components/watermelon/fluid-tabs"

const demoEmail = "demo@aurora.example"
const demoPassword = "aurora-demo"
const studioHome = "/calvin-cell"
const modes = [
  {
    id: "email",
    label: "Com e-mail",
    icon: <RiMailLine size={17} aria-hidden="true" />,
  },
  {
    id: "demo",
    label: "Conta demo",
    icon: <RiFlashlightLine size={17} aria-hidden="true" />,
  },
]

export function Login() {
  const router = useRouter()
  const [mode, setMode] = useState("email")
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState("")

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const email = String(fields.get("email")).trim().toLowerCase()
    if (email !== demoEmail || fields.get("password") !== demoPassword) {
      setError(
        "E-mail ou senha incorretos. Consulte os dados na opção Conta demo.",
      )
      return
    }
    router.push(studioHome)
  }

  return (
    <main className="dark grid min-h-svh place-items-center bg-[#0c0c0c] px-4 py-6 text-[#f6f3ef] sm:px-8 lg:py-10">
      <div className="w-full max-w-5xl rounded-[30px] border border-white/10 p-1.5 sm:p-2">
        <div className="grid overflow-hidden rounded-[24px] border border-white/10 bg-[#141414] lg:min-h-[610px] lg:grid-cols-[1.12fr_1fr]">
          <section
            className="flex min-w-0 flex-col px-6 py-8 sm:px-14 lg:px-16 lg:py-11"
            aria-labelledby="login-title"
          >
            <div className="mb-8 flex items-center gap-4 sm:mb-10">
              <span className="grid size-10 place-items-center rounded-[13px] border border-white/10 bg-white/5 text-[#ffad73]">
                <RiStackLine className="size-5" aria-hidden="true" />
              </span>
              <span className="font-heading text-sm font-extrabold">
                Calvin Cell
              </span>
            </div>

            <h1
              id="login-title"
              className="font-heading text-[clamp(2rem,5vw,3.15rem)] leading-[1.05] font-extrabold tracking-[-0.06em]"
            >
              Entre no estúdio
            </h1>
            <p className="mt-4 text-sm text-[#aaa5a0]">
                Acesse a central de logística da Calvin Cell.
            </p>

            <div className="mt-6">
              <FluidTabs
                tabs={modes}
                label="Método de acesso"
                onChange={(nextMode) => {
                  setMode(nextMode)
                  setError("")
                  setShowPassword(false)
                }}
              />
            </div>

            {mode === "email" ? (
              <form
                method="post"
                onSubmit={submit}
                onChange={() => setError("")}
                className="mt-6 grid gap-4"
              >
                <div className="grid gap-2">
                  <Label htmlFor="login-email">E-mail</Label>
                  <Input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="voce@exemplo.com"
                    required
                    className="h-12 rounded-[13px] border-white/10 bg-black/15 px-3.5 text-[#f6f3ef] placeholder:text-[#8b8580]"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="login-password">Senha</Label>
                  <div className="relative">
                    <Input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Digite sua senha"
                      required
                      className="h-12 rounded-[13px] border-white/10 bg-black/15 px-3.5 pr-12 text-[#f6f3ef] placeholder:text-[#8b8580]"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute inset-y-0 right-2 my-auto"
                      aria-label={
                        showPassword ? "Ocultar senha" : "Mostrar senha"
                      }
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? (
                        <RiEyeOffLine aria-hidden="true" />
                      ) : (
                        <RiEyeLine aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                </div>
                {error && (
                  <p role="alert" className="text-sm text-[#ffaaa6]">
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  className="mt-1 h-12 rounded-[13px] bg-[#f4f0eb] font-semibold text-[#161311] hover:bg-[#e8dfd5]"
                >
                  Entrar <RiArrowRightUpLine aria-hidden="true" />
                </Button>
              </form>
            ) : (
              <div className="mt-6 grid gap-4">
                <dl className="grid gap-4 rounded-[13px] border border-white/10 bg-black/15 p-4 text-sm">
                  <div>
                    <dt className="text-[#aaa5a0]">E-mail de teste</dt>
                    <dd className="select-all font-mono">{demoEmail}</dd>
                  </div>
                  <div>
                    <dt className="text-[#aaa5a0]">Senha de teste</dt>
                    <dd className="select-all font-mono">{demoPassword}</dd>
                  </div>
                </dl>
                <Button
                  asChild
                  className="h-12 rounded-[13px] bg-[#f4f0eb] font-semibold text-[#161311] hover:bg-[#e8dfd5]"
                >
                  <Link href={studioHome}>
                    Entrar na demonstração{" "}
                    <RiArrowRightUpLine aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            )}
            <p className="mt-6 text-xs text-[#aaa5a0]">
              Ambiente de demonstração. Use apenas os dados de teste.
            </p>
          </section>

          <aside
            aria-hidden="true"
            className="relative hidden min-w-0 place-items-center overflow-hidden border-l border-white/10 bg-[#1a1817] lg:grid"
          >
            <div className="absolute inset-0 [background-image:linear-gradient(to_right,#ffffff09_1px,transparent_1px),linear-gradient(to_bottom,#ffffff09_1px,transparent_1px),radial-gradient(ellipse_at_center,#6b361e55,transparent_72%)] [background-size:28px_28px,28px_28px,100%_100%]" />
            <div className="relative grid aspect-square w-[76%] place-items-center rounded-[22%] border border-[#9d694b]/25 bg-[#1a1411]/40">
              <div className="absolute inset-[12%] rotate-[-12deg] rounded-[27%] border border-[#b36d48]/30 bg-[#9d4a21]/10" />
              <div className="absolute inset-[19%] rotate-12 rounded-[28%] border border-[#f6a56c]/30 bg-[#9d4a21]/15 shadow-[0_0_52px_#c3653222]" />
              <div className="relative grid aspect-square w-[34%] place-items-center rounded-[28%] border border-[#ffba88]/50 bg-gradient-to-br from-[#f6ae77] to-[#bc562e] text-[#30160b] shadow-[0_12px_60px_#ca5e3a55]">
                <RiStackLine className="size-12" />
              </div>
              <div className="absolute inset-x-0 bottom-[-3.25rem] mx-auto h-1 w-16 rounded-full bg-[#f6ae77]/70" />
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
