"use client"

import { useState } from "react"
import {
  RiBarChartBoxLine,
  RiEyeLine,
  RiFolder3Line,
  RiMoonLine,
  RiStackLine,
  RiSunLine,
  RiTeamLine,
} from "@remixicon/react"
import { useTheme } from "next-themes"
import { Button } from "@workspace/ui/components/button"

const periods = {
  week: {
    label: "7 dias",
    buckets: ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"],
    visits: [210, 302, 276, 340, 386, 458, 508],
    previous: [180, 255, 230, 289, 318, 420, 450],
    active: 164,
    reports: 8,
    projects: 4,
  },
  month: {
    label: "30 dias",
    buckets: ["01–07", "08–14", "15–21", "22–28", "29–30"],
    visits: [1810, 2350, 2680, 3050, 950],
    previous: [1600, 1830, 2070, 2520, 780],
    active: 528,
    reports: 24,
    projects: 4,
  },
}

const activity = [
  {
    icon: RiBarChartBoxLine,
    title: "Relatório semanal",
    detail: "Resumo de desempenho",
    time: "Hoje, 10:42",
  },
  {
    icon: RiFolder3Line,
    title: "Projeto Aurora",
    detail: "Configurações revisadas",
    time: "Ontem, 16:35",
  },
  {
    icon: RiTeamLine,
    title: "Equipe do estúdio",
    detail: "Revisão de acessos",
    time: "Ontem, 11:20",
  },
]

const number = new Intl.NumberFormat("pt-BR")
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "always",
})
const panel = "min-w-0 rounded-xl border border-border bg-card dark:bg-[#222]"

export function StudioOverview() {
  const [period, setPeriod] = useState<keyof typeof periods>("week")
  const { resolvedTheme, setTheme } = useTheme()
  const data = periods[period]
  const visits = data.visits.reduce((total, value) => total + value, 0)
  const previous = data.previous.reduce((total, value) => total + value, 0)
  const ceiling =
    Math.ceil(Math.max(...data.visits, ...data.previous) / 400) * 400
  const stats = [
    {
      label: "Visitas",
      value: visits,
      icon: RiEyeLine,
      change: percent.format((visits - previous) / previous),
    },
    { label: "Usuários ativos", value: data.active, icon: RiTeamLine },
    { label: "Relatórios", value: data.reports, icon: RiBarChartBoxLine },
    { label: "Projetos", value: data.projects, icon: RiFolder3Line },
  ]

  return (
    <main className="px-4 py-6 sm:px-8 lg:px-10 lg:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
            <RiStackLine size={14} aria-hidden="true" /> Calvin Cell
          </p>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight">
            Visão geral
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            aria-label="Período dos indicadores"
            role="group"
            className="flex gap-1 rounded-lg border bg-muted/35 p-1"
          >
            {(["week", "month"] as const).map((option) => (
              <Button
                key={option}
                size="sm"
                variant={period === option ? "secondary" : "ghost"}
                aria-pressed={period === option}
                onClick={() => setPeriod(option)}
              >
                {periods[option].label}
              </Button>
            ))}
          </div>
          <Button
            variant="outline"
            size="icon"
            aria-label="Alternar tema"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
          >
            <RiSunLine className="hidden dark:block" aria-hidden="true" />
            <RiMoonLine className="dark:hidden" aria-hidden="true" />
          </Button>
        </div>
      </header>

      <section
        aria-label="Indicadores"
        className="grid grid-cols-2 gap-2 xl:grid-cols-4"
      >
        {stats.map(({ label, value, icon: Icon, change }) => (
          <div
            key={label}
            className={`${panel} flex min-h-24 flex-col justify-between gap-2 p-4 sm:p-4`}
          >
            <div className="flex items-center justify-between gap-1.5 text-xs text-muted-foreground sm:text-sm">
              <h2>{label}</h2>
              <Icon size={16} className="shrink-0" aria-hidden="true" />
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {number.format(value)}
              </p>
              {change && (
                <span className="text-xs text-emerald-700 tabular-nums dark:text-emerald-300">
                  {change}
                </span>
              )}
            </div>
          </div>
        ))}
      </section>

      <div className="mt-2 grid gap-2 lg:grid-cols-2">
        <section
          className={`${panel} flex min-h-[24rem] flex-col p-4 sm:p-6`}
          aria-labelledby="visitas-title"
        >
          <h2 id="visitas-title" className="font-heading text-base font-bold">
            Visitas ao estúdio
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Comparação com o período anterior
          </p>
          <figure className="mt-8 flex flex-1 flex-col">
            <div
              role="img"
              aria-label={`Visitas por período. ${data.buckets.map((label, index) => `${label}: ${data.visits[index]} atuais e ${data.previous[index]} anteriores`).join("; ")}`}
              className="flex min-h-52 flex-1 gap-2"
            >
              <div
                aria-hidden="true"
                className="mb-6 flex w-10 shrink-0 flex-col justify-between text-right text-[10px] text-muted-foreground tabular-nums"
              >
                {[1, 0.75, 0.5, 0.25, 0].map((ratio) => (
                  <span key={ratio}>{number.format(ceiling * ratio)}</span>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="relative flex min-w-0 flex-1 flex-col"
              >
                <div className="pointer-events-none absolute inset-x-0 top-1.5 bottom-6 flex flex-col justify-between">
                  {[0, 1, 2, 3, 4].map((line) => (
                    <div key={line} className="border-t border-border" />
                  ))}
                </div>
                <div className="relative flex flex-1 gap-1 sm:gap-2">
                  {data.buckets.map((label, index) => (
                    <div key={label} className="flex min-w-0 flex-1 flex-col">
                      <div className="flex flex-1 items-end justify-center gap-[3px]">
                        <span
                          className="w-[27%] max-w-5 rounded-t-sm bg-neutral-400 dark:bg-neutral-600"
                          style={{
                            height: `${((data.previous[index] ?? 0) / ceiling) * 100}%`,
                          }}
                        />
                        <span
                          className="w-[27%] max-w-5 rounded-t-sm bg-chart-4 dark:bg-chart-3"
                          style={{
                            height: `${((data.visits[index] ?? 0) / ceiling) * 100}%`,
                          }}
                        />
                      </div>
                      <span className="h-6 pt-1.5 text-center text-[10px] whitespace-nowrap text-muted-foreground">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <figcaption className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-chart-4 dark:bg-chart-3" />{" "}
                Período atual
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-neutral-400 dark:bg-neutral-600" />{" "}
                Anterior
              </span>
            </figcaption>
          </figure>
        </section>

        <section
          className={`${panel} flex min-h-[24rem] flex-col p-4 sm:p-6`}
          aria-labelledby="atividade-title"
        >
          <h2 id="atividade-title" className="font-heading text-base font-bold">
            Atividade recente
          </h2>
          <ul className="mt-4 divide-y divide-border">
            {activity.map(({ icon: Icon, title, detail, time }) => (
              <li
                key={title}
                className="flex items-center gap-2.5 py-4 sm:gap-4"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Icon size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{title}</p>
                  <p className="text-xs text-muted-foreground">{detail}</p>
                </div>
                <span className="text-right text-[11px] whitespace-nowrap text-muted-foreground">
                  {time}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Dados de demonstração
      </p>
    </main>
  )
}
