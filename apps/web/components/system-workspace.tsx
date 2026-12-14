"use client"

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react"
import { createPortal } from "react-dom"
import { useTheme } from "next-themes"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"
import {
  Activity, Archive, ArrowLeftRight, BarChart3, Beer, CalendarDays, ClipboardList, Command as CommandIcon,
  HardDrive, History, House, LogOut, Package, Receipt, RotateCcw, Search,
  ShoppingCart, Store, Truck, Users, Wallet, Wrench,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@workspace/ui/components/avatar"
import { DynamicIsland } from "@workspace/ui/components/amicro/dynamic-island"
import { FloatingDiamonds } from "@workspace/ui/components/amicro/floating-diamonds"
import { TextReveal } from "@workspace/ui/components/amicro/text-reveal"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@workspace/ui/components/chart"
import { CommandGroup, CommandItem } from "@workspace/ui/components/command"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@workspace/ui/components/dialog"
import { Field } from "@workspace/ui/components/field"
import { Label } from "@workspace/ui/components/label"
import { Sidebar, SidebarBody, SidebarLink } from "@workspace/ui/components/sidebar"
import { Switch } from "@workspace/ui/components/switch"
import { Toggle } from "@workspace/ui/components/toggle"
import { Sparkline } from "@workspace/ui/components/charts/sparkline"
import { Dashboard01 } from "@workspace/ui/components/flx/compositions/dashboard/dashboard-01"
import { Scene01 } from "@workspace/ui/components/flx/illustrations/scene/scene-01"
import { Spot01 } from "@workspace/ui/components/flx/illustrations/spot/spot-01"
import { Spot04 } from "@workspace/ui/components/flx/illustrations/spot/spot-04"
import { Badge06 } from "@workspace/ui/components/flx/patterns/badge/badge-06"
import { Breadcrumb01 } from "@workspace/ui/components/flx/patterns/breadcrumb/breadcrumb-01"
import { Command03 } from "@workspace/ui/components/flx/patterns/command/command-03"
import { Empty03 } from "@workspace/ui/components/flx/patterns/empty/empty-03"
import { Popover13 } from "@workspace/ui/components/flx/patterns/popover/popover-13"
import { Switch06 } from "@workspace/ui/components/flx/patterns/switch/switch-06"
import { Table14Pagination } from "@workspace/ui/components/flx/patterns/table/table-14"
import { Tooltip04 } from "@workspace/ui/components/flx/patterns/tooltip/tooltip-04"
import { AddToCartMorph } from "@workspace/ui/components/motion/add-to-cart-morph"
import { MagneticButton } from "@workspace/ui/components/motion/button"
import { CommandPalette } from "@workspace/ui/components/motion/command-palette"
import { Input as AnimatedInput } from "@workspace/ui/components/motion/input"
import { MorphPopover, MorphPopoverContent, MorphPopoverTrigger } from "@workspace/ui/components/motion/popover-morph"
import { FluidTabs } from "@workspace/ui/components/watermelon/fluid-tabs"
import { OnboardingProgress } from "@workspace/ui/components/watermelon/onboarding-screen"
import { CalvinWallet, type CalvinDailyCash, type CalvinWalletAction } from "@/components/calvin-wallet"
import { CashOperations, type CashOperationsActions, type CashOperationsData } from "@/components/cash-operations"

type Entry = { id: string; label: string }
type Report = { periodo: string; pontos: { dia: string; total: number; vendas: number }[] }
type Stock = { consulta: string; loja: string; grupo: string; total: number; vazio: boolean; complementar: boolean; mais: boolean; podeComparar: boolean; repor: boolean }
type Cash = CalvinDailyCash & CashOperationsData & {
  aba: string; abas: Entry[]; lojas: { id: string; name: string }[]; abertura: string
  vendasSemFiado: number; qtdVendasSemFiado: number; fiadoRecebido: number
  podeFiado?: boolean; podeFiadoPosto?: boolean; somenteCaixaBasico?: boolean
  podeCancelarVenda?: boolean; podeReabrirCaixa?: boolean; podeVerHistorico?: boolean
  podeRetiradaDespesa?: boolean; exigeOperadorPosto?: boolean
  operadorVerificado?: { login: string; uid: string } | null
}
type Snapshot = {
  usuario: string; foto: string; loja: string; modulo: string; rotulo: string; modulos: Entry[]
  lojaAlternativa: { id: string; name: string } | null
  escuro: boolean; assistente: boolean; chatAberto: boolean; chatOcupado: boolean; chatMinimizado: boolean
  caixa: Cash | null; relatorio: Report | null; estoque: Stock | null
}
type Calvin = CashOperationsActions & {
  ler: () => Snapshot; ir: (id: string) => void; sair: () => void; mudarTema: (dark: boolean) => void
  periodo: (id: string) => void; caixa: (id: string, valor?: number) => void
  escolherLojaCaixa: (id: string) => void; atalhoCaixa: (action: CalvinWalletAction) => void
  adicionarItemVenda: () => Promise<boolean>
  buscarEstoque: (texto: string) => void; outraLoja: (outra: boolean) => void
  repor: (checked: boolean) => void; limparEstoque: () => void; carregarMais: () => void
  paginarEstoque: (page: number, size: number) => void; abrirAssistente: (shortcut?: string) => void
}
type Frame = { doc: Document; api: Calvin }

const demo = "/sistema-demo"
const demonstracao = process.env.NEXT_PUBLIC_CALVIN_PRODUCAO !== "1"
const caramelo = demo + "/images/caramelo.png"
const logo = demo + "/images/calvin-branco-transparente.png"
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const asMoney = (value: number) => currency.format(value)
const periods = [
  { id: "hoje", label: "Hoje" }, { id: "7", label: "Últimos 7 dias" },
  { id: "30", label: "Últimos 30 dias" }, { id: "todo", label: "Todo o período" },
]
const shortcuts = [
  { id: "assistenteFerramentas", label: "Ferramentas do Caramelo", icon: CommandIcon },
  { id: "assistenteMinhaAgenda", label: "Minha agenda", icon: CalendarDays },
  { id: "assistenteResumoDia", label: "Resumo do dia", icon: ClipboardList },
  { id: "assistenteListaCompleta", label: "Listar todos os produtos", icon: Package },
  { id: "assistenteCadastro", label: "Cadastrar peça", icon: Archive },
]
const cashIcons = { inicio: Wallet, extrato: Receipt, vender: ShoppingCart, despesas: Receipt, fechamento: CalendarDays, fechar: History }
const moduleIcons = {
  painel: House, caixa: Wallet, estoque: Package, fiado: Receipt, devolucoes: RotateCcw,
  consertos: Wrench, pedidos: Archive, entregas: Truck, relatorios: BarChart3,
  funcionarios: Users, backup: HardDrive, atividades: Activity, inicioChopp: House,
  estoqueChopp: Package, vendasChopp: Beer, vendasFeitasChopp: Receipt, clientesChopp: Users,
}
const pageSize = 12

const cashStatus = { aberto: "Aberto", fechado: "Fechado", nao_aberto: "Aguardando abertura" }

function CashStatus({ cash }: { cash: Cash }) {
  return <Badge className="shrink-0" variant={cash.estado === "aberto" ? "default" : "secondary"}>
    {cash.estado === "aberto" && cash.abertura ? `Aberto às ${cash.abertura}` : cashStatus[cash.estado as keyof typeof cashStatus] ?? cash.estado}
  </Badge>
}

function DailyOverview({ cash }: { cash: Cash }) {
  const metrics: { label: string; amount: number; detail?: string }[] = [
    { label: cash.lojaId === "2" && cash.podeFiado ? "Vendas sem fiado" : "Vendas do turno", amount: cash.vendasSemFiado, detail: `${cash.qtdVendasSemFiado} ${cash.qtdVendasSemFiado === 1 ? "venda" : "vendas"}` },
  ]
  if (cash.podeRetiradaDespesa !== false) {
    metrics.push({ label: "Despesas", amount: cash.saidas })
  }
  if (cash.lojaId === "2" && cash.podeFiado) metrics.push(
    { label: "Fiado recebido", amount: cash.fiadoRecebido },
    { label: "Vendas no fiado", amount: cash.pagamentos.fiado },
  )

  return <dl className="painel-resumo" aria-label="Resumo do dia">
    {metrics.map(metric => <div key={metric.label}>
      <dt>{metric.label}</dt>
      <dd>{asMoney(metric.amount)}</dd>
      {metric.detail && <dd className="painel-resumo-detalhe">{metric.detail}</dd>}
    </div>)}
  </dl>
}

function DashboardCash({ cash, api, onOpen }: { cash: Cash; api: Calvin; onOpen: () => void }) {
  return (
    <section className="grid gap-2" aria-labelledby="painel-caixa-titulo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="painel-caixa-titulo" className="font-heading text-lg font-semibold">Caixa da loja</h2>
        {cash.estado === "nao_aberto"
          ? <Button size="sm" onClick={onOpen}>Abrir caixa</Button>
          : <Button size="sm" variant="ghost" onClick={() => api.caixa("fechamento")}>
              {cash.estado === "aberto" ? "Fechar caixa" : "Ver fechamento"}
            </Button>}
      </div>
      <CalvinWallet shops={cash.lojas} shopId={cash.lojaId} cash={cash} onShopChange={api.escolherLojaCaixa} onAction={api.atalhoCaixa} status={<CashStatus cash={cash} />} />
    </section>
  )
}

function CashSummary({ cash, api, onOpen, canReturn, user }: {
  cash: Cash; api: Calvin; onOpen: () => void; canReturn: boolean; user: string
}) {
  const turnKey = JSON.stringify([user, cash.lojaId, cash.dia])
  const action = cash.estado === "nao_aberto" ? "Abrir caixa" : cash.estado === "aberto" ? "Conferir gaveta" : "Ver fechamento"
  const latest = cash.lancamentos[0]
  const walletActions: CalvinWalletAction[] | undefined = cash.somenteCaixaBasico
    ? ["venda"]
    : cash.exigeOperadorPosto
      ? ["venda", "estoque"]
      : canReturn ? undefined : ["venda", "estoque", "despesa"]
  return (
    <section className="calvin-cash-view mx-auto grid w-full max-w-3xl min-w-0 gap-6" aria-label="Caixa da loja">
      {cash.exigeOperadorPosto && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
          <div>
            <strong>PC compartilhado · escolha do operador por ação</strong>
            <p className="text-xs text-muted-foreground">
              Nenhum operador fica fixo na sessão. Ao confirmar caixa, fiado ou estoque, toque em quem está operando (1 clique, sem senha/PIN). Relatórios e faturamento bloqueados.
            </p>
          </div>
        </div>
      )}
      <div className="calvin-cash-navigation flex min-w-0 justify-center">
        <FluidTabs label="Etapas do caixa" active={cash.aba} onChange={id => api.caixa(id)} tabs={cash.abas.map(item => {
          const Icon = cashIcons[item.id as keyof typeof cashIcons] ?? Wallet
          return { ...item, icon: <Icon size={16} /> }
        })} />
      </div>
      {cash.aba === "inicio" && <div className="mx-auto grid w-full max-w-xl gap-4">
        <CalvinWallet shops={cash.lojas} shopId={cash.lojaId} cash={cash} onShopChange={api.escolherLojaCaixa} onAction={api.atalhoCaixa}
          status={<CashStatus cash={cash} />} availableActions={walletActions} />
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => cash.estado === "nao_aberto" ? onOpen() : api.caixa("fechamento")}>{action}</Button>
          {cash.podeFiado && (cash.lojaId === "2" || cash.exigeOperadorPosto) && cash.estado !== "fechado" && <Button variant="outline" onClick={() => api.caixa("receber")}>Receber fiado</Button>}
          {latest?.hora && <span className="text-xs text-muted-foreground sm:ml-auto">Último movimento às {latest.hora}</span>}
        </div>
      </div>}
      <CashOperations key={turnKey} cash={cash} active={cash.aba} api={api} canReturn={canReturn} openCash={onOpen} />
    </section>
  )
}

function ReportSummary({ report }: { report: Report }) {
  const values = report.pontos.map(point => point.total)
  const total = values.reduce((sum, value) => sum + value, 0)
  const salesCount = report.pontos.reduce((sum, point) => sum + point.vendas, 0)
  const period = periods.find(item => item.id === report.periodo)?.label ?? report.periodo
  return (
    <section className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]" aria-label="Resumo Aurora dos relatórios">
      <div className="grid min-w-0 items-center gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <Spot01 label="Vendas no período" value={asMoney(total)} badge={period} data={values.slice(-15)} />
        <Spot04 label="Último dia com vendas" value={values.length ? asMoney(values.at(-1) ?? 0) : "—"} period={report.pontos.at(-1)?.dia ?? ""}>
          <Sparkline data={values} labels={report.pontos.map(point => point.dia)} label="Tendência de vendas" color="var(--chart-1)" variant="area" formatValue={asMoney} interactive />
        </Spot04>
      </div>
      <Dashboard01 summary={{
        title: "Vendas por dia",
        description: period,
        stats: [
          { label: "Total", value: asMoney(total) },
          { label: "Ticket médio", value: salesCount ? asMoney(total / salesCount) : "—" },
          { label: "Média por dia com vendas", value: values.length ? asMoney(total / values.length) : "—" },
        ],
        children: (
          values.length ? (
            <ChartContainer config={{ total: { label: "Vendas", color: "var(--chart-1)" } }} className="h-48 w-full">
              <AreaChart data={report.pontos} margin={{ left: 16, right: 8, top: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="dia" tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis tickLine={false} axisLine={false} tickFormatter={asMoney} width={83} />
                <ChartTooltip content={<ChartTooltipContent formatter={value => asMoney(Number(value))} />} />
                <Area dataKey="total" type="monotone" stroke="var(--color-total)" fill="var(--color-total)" fillOpacity={0.16} />
              </AreaChart>
            </ChartContainer>
          ) : <div className="grid justify-items-center gap-2 py-4">
            <p className="text-sm text-muted-foreground">Sem vendas no período selecionado.</p>
            <div className="w-full max-w-72"><Scene01 empty /></div>
          </div>
        ),
      }} />
    </section>
  )
}

function CashDialog({ open, setOpen, api }: { open: boolean; setOpen: (open: boolean) => void; api?: Calvin }) {
  const [step, setStep] = useState(1)
  const [value, setValue] = useState("")
  const [error, setError] = useState("")
  const amount = Number(value.trim().replace(",", "."))
  function dismiss(next: boolean) {
    if (!next) {
      setStep(1)
      setValue("")
      setError("")
    }
    setOpen(next)
  }
  return (
    <Dialog open={open} onOpenChange={dismiss}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Abrir caixa</DialogTitle>
          <DialogDescription>Etapa {step} de 2 · {step === 1 ? "Troco inicial" : "Conferência da abertura"}</DialogDescription>
        </DialogHeader>
        <OnboardingProgress step={step} total={2} accent="bg-primary" />
        <form className="grid gap-6" onSubmit={event => {
          event.preventDefault()
          if (step === 1) {
            if (!/^[0-9]+([,.][0-9]{1,2})?$/.test(value.trim()) || !Number.isFinite(amount)) {
              setError("Informe um valor válido, como 0 ou 50,00.")
              return
            }
            setStep(2)
            return
          }
          api?.caixa("abrir", amount)
          dismiss(false)
        }}>
          {step === 1
            ? <AnimatedInput label="Troco inicial (R$)" placeholder="0,00" inputMode="decimal" value={value} error={error} onChange={next => { setValue(next); setError("") }} />
            : <p className="rounded-lg bg-muted p-4 text-sm">Troco inicial <strong className="ml-2">{asMoney(amount)}</strong></p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => step === 2 ? setStep(1) : dismiss(false)}>{step === 2 ? "Voltar" : "Cancelar"}</Button>
            <Button type="submit">{step === 2 ? "Confirmar abertura" : "Revisar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function limitarBarra(elemento: HTMLElement, left: number, top: number) {
  const area = window.visualViewport
  const x = area?.offsetLeft ?? 0
  const y = area?.offsetTop ?? 0
  const largura = area?.width ?? document.documentElement.clientWidth
  const altura = area?.height ?? document.documentElement.clientHeight
  const margem = 8
  const limite = (valor: number, inicio: number, espaco: number, tamanho: number) =>
    Math.max(inicio + margem, Math.min(valor, inicio + espaco - tamanho - margem))
  return {
    left: limite(left, x, largura, elemento.offsetWidth),
    top: limite(top, y, altura, elemento.offsetHeight),
  }
}

export function SystemWorkspace() {
  const iframe = useRef<HTMLIFrameElement>(null)
  const connectedDocument = useRef<Document | null>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const gestoBarra = useRef<{ id: number; x: number; y: number; left: number; top: number; moveu: boolean } | null>(null)
  const suprimirToque = useRef(false)
  const [posicaoBarra, setPosicaoBarra] = useState<{ left: number; top: number }>()

  function iniciarGestoBarra(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.pointerType === "mouse" || event.button !== 0) return
    const alvo = event.currentTarget
    const { left, top } = alvo.getBoundingClientRect()
    suprimirToque.current = false
    gestoBarra.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left, top, moveu: false }
    alvo.setPointerCapture(event.pointerId)
  }

  function moverBarra(event: PointerEvent<HTMLButtonElement>) {
    const gesto = gestoBarra.current
    if (gesto?.id !== event.pointerId) return
    const dx = event.clientX - gesto.x
    const dy = event.clientY - gesto.y
    if (!gesto.moveu && Math.hypot(dx, dy) < 8) return
    gesto.moveu = true
    suprimirToque.current = true
    setPosicaoBarra(limitarBarra(event.currentTarget, gesto.left + dx, gesto.top + dy))
  }

  function encerrarGestoBarra(event: PointerEvent<HTMLButtonElement>) {
    if (gestoBarra.current?.id === event.pointerId) gestoBarra.current = null
  }
  const chatInvoker = useRef<HTMLButtonElement>(null)
  const chatWasOpen = useRef(false)
  const [frame, setFrame] = useState<Frame>()
  const [state, setState] = useState<Snapshot>()
  const [search, setSearch] = useState(false)
  const [commands, setCommands] = useState(false)
  const [period, setPeriod] = useState(false)
  const [opening, setOpening] = useState(false)
  const [page, setPage] = useState(0)
  const { resolvedTheme, setTheme } = useTheme()
  const api = frame?.api
  const otherShop = state?.lojaAlternativa
  const home = state?.modulos.find(item => item.id === "painel" || item.id === "inicioChopp") ?? state?.modulos[0]
  const stock = state?.estoque
  const pages = Math.max(1, Math.ceil((stock?.total ?? 0) / pageSize))
  const currentPage = Math.min(page, pages - 1)

  useEffect(() => {
    const barra = launcher.current
    if (!barra) return
    function ajustarPosicao() {
      if (!barra) return
      setPosicaoBarra(posicao => {
        if (!posicao) return posicao
        const ajustada = limitarBarra(barra, posicao.left, posicao.top)
        return ajustada.left === posicao.left && ajustada.top === posicao.top ? posicao : ajustada
      })
    }
    ajustarPosicao()
    const observer = new ResizeObserver(ajustarPosicao)
    observer.observe(barra)
    window.addEventListener("resize", ajustarPosicao)
    window.visualViewport?.addEventListener("resize", ajustarPosicao)
    window.visualViewport?.addEventListener("scroll", ajustarPosicao)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", ajustarPosicao)
      window.visualViewport?.removeEventListener("resize", ajustarPosicao)
      window.visualViewport?.removeEventListener("scroll", ajustarPosicao)
    }
  }, [state?.assistente, state?.chatAberto, state?.usuario])

  useEffect(() => {
    if (chatWasOpen.current && !state?.chatAberto) {
      const trigger = chatInvoker.current
      const target = state?.chatMinimizado || !trigger?.isConnected ? launcher.current : trigger
      target?.focus({ preventScroll: true })
      chatInvoker.current = null
    }
    chatWasOpen.current = Boolean(state?.chatAberto)
  }, [state?.chatAberto, state?.chatMinimizado])

  useEffect(() => {
    if (!frame) return
    const { doc, api } = frame
    let previousStock = ""
    function sync() {
      const next = api.ler()
      doc.documentElement.classList.toggle("dark", next.escuro)
      const stockKey = next.estoque
        ? [next.loja, next.estoque.loja, next.estoque.consulta, next.estoque.grupo].join("\n")
        : ""
      if (stockKey !== previousStock) {
        previousStock = stockKey
        setPage(0)
      }
      setState(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next)
    }
    const showSearch = () => setSearch(true)
    const showCommands = () => setCommands(true)
    sync()
    doc.addEventListener("aurora:estado", sync)
    doc.addEventListener("aurora:busca", showSearch)
    doc.addEventListener("aurora:comandos-assistente", showCommands)
    return () => {
      doc.removeEventListener("aurora:estado", sync)
      doc.removeEventListener("aurora:busca", showSearch)
      doc.removeEventListener("aurora:comandos-assistente", showCommands)
    }
  }, [frame])

  useEffect(() => {
    if (resolvedTheme) api?.mudarTema(resolvedTheme === "dark")
  }, [api, resolvedTheme])

  function changeTheme(dark: boolean) {
    setTheme(dark ? "dark" : "light")
  }

  useEffect(() => {
    if (!state?.usuario) return
    function keydown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setSearch(open => !open)
      }
    }
    window.addEventListener("keydown", keydown)
    return () => window.removeEventListener("keydown", keydown)
  }, [state?.usuario])

  useEffect(() => {
    if (!frame || !stock?.complementar) return
    const paginate = () => frame.api.paginarEstoque(currentPage, pageSize)
    paginate()
    frame.doc.addEventListener("aurora:estado", paginate)
    return () => frame.doc.removeEventListener("aurora:estado", paginate)
  }, [frame, stock?.complementar, currentPage])

  const connect = useCallback(() => {
    const doc = iframe.current?.contentDocument
    const win = iframe.current?.contentWindow as (Window & { calvinAurora?: Calvin }) | null
    if (!doc || !win?.calvinAurora || connectedDocument.current === doc) return
    connectedDocument.current = doc
    doc.documentElement.classList.add("aurora-hospedado")
    document.documentElement.classList.forEach(name => {
      if (name !== "dark" && name !== "light") doc.documentElement.classList.add(name)
    })
    for (const stylesheet of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
      const link = doc.createElement("link")
      link.rel = "stylesheet"
      link.href = stylesheet.href
      doc.head.append(link)
    }
    setFrame({ doc, api: win.calvinAurora })
  }, [])

  useEffect(() => { connect() }, [connect])

  function slot(id: string, content: React.ReactNode) {
    const target = frame?.doc.getElementById("aurora-" + id)
    return target ? createPortal(content, target, id) : null
  }

  return (
    <div className="h-dvh overflow-hidden bg-background dark:bg-[#181818]">
      <main className="flex h-full w-full flex-col bg-background md:flex-row dark:bg-[#181818]">
        {state?.usuario && api && (
          <Sidebar>
            <SidebarBody className="md:h-full">
              <div className="flex min-h-0 flex-1 flex-col gap-4">
                <div className="shrink-0 space-y-1 border-b border-sidebar-border pb-2">
                  {home && <SidebarLink
                    link={{
                      href: "#" + home.id,
                      label: "Calvin Cell",
                      icon: <img src={logo} alt="" width={24} height={24} className="size-6 max-w-none rounded-md" />,
                    }}
                    className="font-heading font-extrabold"
                    onNavigate={() => api.ir(home.id)}
                  />}
                  {otherShop && <SidebarLink
                    link={{ href: "#loja-" + otherShop.id, label: "Trocar para " + otherShop.name, icon: <ArrowLeftRight size={18} /> }}
                    className="text-muted-foreground"
                    onNavigate={() => api.escolherLojaCaixa(otherShop.id)}
                  />}
                </div>
                <nav aria-label="Módulos Calvin Cell" className="min-h-0 flex-1 space-y-1 overflow-y-auto [scrollbar-width:none]">
                  {state.modulos.map(item => {
                    const Icon = moduleIcons[item.id as keyof typeof moduleIcons] ?? Store
                    return <SidebarLink key={item.id} link={{ href: "#" + item.id, label: item.label, icon: <Icon size={18} /> }}
                      aria-current={state.modulo === item.id ? "page" : undefined}
                      className="aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground"
                      onNavigate={() => api.ir(item.id)} />
                  })}
                </nav>
                <nav aria-label="Ações da sessão" className="shrink-0 space-y-1 border-t border-sidebar-border pt-2">
                  <SidebarLink link={{ href: "/", label: "Sair", icon: <LogOut size={18} /> }} onNavigate={api.sair} />
                </nav>
              </div>
            </SidebarBody>
          </Sidebar>
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-2 sm:gap-4 sm:p-4">
          <header className={state?.usuario ? "sr-only" : "flex shrink-0 flex-wrap items-center justify-between gap-2 px-2"}>
            <div className="flex items-baseline gap-4">
              <h1 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">Calvin Cell</h1>
              <span className="font-secondary text-xs text-muted-foreground">Sistema completo</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {demonstracao && <Badge variant="outline">Demonstração</Badge>}
            </div>
          </header>
          {demonstracao && !state?.usuario && <p className="shrink-0 px-2 text-sm text-muted-foreground">Ambiente local de homologação e demonstração.</p>}
          {state?.usuario && api && (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-2 sm:gap-4 sm:p-4">
              <div className="flex min-w-0 items-center gap-4">
                <Avatar className={state.foto ? undefined : "after:hidden"}>
                  <AvatarImage src={state.foto ? new URL(state.foto, frame?.doc.baseURI).href : logo} alt="" />
                  <AvatarFallback>{state.usuario.slice(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <div className="text-sm font-semibold">{state.usuario}</div>
                  <Breadcrumb01 segments={[{ label: state.loja }]} current={state.rotulo} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Command03 open={search} onOpenChange={setSearch} title="Buscar no sistema"
                  description="Encontre módulos e ações da loja atual"
                  placeholder="Buscar módulos ou ações…"
                  empty="Nenhum módulo ou ação encontrado."
                  selectLabel="selecionar" closeLabel="fechar"
                  trigger={<Button variant="outline" size="sm"><Search /> Buscar módulos <kbd className="hidden font-secondary text-xs text-muted-foreground sm:inline">Ctrl K</kbd></Button>}
                  groups={<>
                    <CommandGroup heading="Módulos da loja">
                      {state.modulos.map(item => <CommandItem key={item.id} value={item.label} onSelect={() => { setSearch(false); api.ir(item.id) }}><Store />{item.label}</CommandItem>)}
                    </CommandGroup>
                    {state.assistente && <CommandGroup heading="Assistente">
                      <CommandItem onSelect={() => { setSearch(false); api.abrirAssistente() }}>Abrir Caramelo</CommandItem>
                      <CommandItem onSelect={() => { setSearch(false); setCommands(true) }}>Comandos do Caramelo</CommandItem>
                    </CommandGroup>}
                  </>}
                />
                {state.assistente && (
                  <>
                    <MagneticButton size="sm" variant="outline" className="rounded-full" onClick={event => {
                      chatInvoker.current = event.currentTarget
                      api.abrirAssistente()
                    }}>
                      <img src={caramelo} alt="" className="size-6 object-contain" /> Caramelo
                    </MagneticButton>
                    <Tooltip04 label="Comandos do Caramelo (Ctrl J)" trigger={
                      <Button variant="ghost" size="icon-sm" aria-label="Comandos do Caramelo" onClick={() => setCommands(true)}><CommandIcon /></Button>
                    } />
                  </>
                )}
                {state.relatorio && (
                  <MorphPopover open={period} onOpenChange={setPeriod}>
                    <MorphPopoverTrigger><Button variant="outline" size="sm"><CalendarDays /> Período</Button></MorphPopoverTrigger>
                    <MorphPopoverContent className="grid w-48 gap-1 p-2">
                      {periods.map(item => <Button type="button" key={item.id} variant={item.id === state.relatorio?.periodo ? "secondary" : "ghost"} className="justify-start" onClick={() => { api.periodo(item.id); setPeriod(false) }}>{item.label}</Button>)}
                    </MorphPopoverContent>
                  </MorphPopover>
                )}
                {stock && (
                  <Popover13 label="Filtros" title="Filtrar estoque" description="As opções são aplicadas na lista da loja."
                    count={Number(Boolean(stock.consulta)) + Number(stock.loja !== "atual") + Number(stock.repor)}
                    resetLabel="Limpar filtros" onReset={() => { setPage(0); api.limparEstoque() }}>
                    <div className="grid gap-4">
                      <AnimatedInput label="Nome da peça" value={stock.consulta} onChange={next => { setPage(0); api.buscarEstoque(next) }} />
                      {stock.podeComparar && <Field orientation="horizontal">
                        <Label htmlFor="calvin-outra-loja" className="flex-1">Ver outra loja</Label>
                        <Switch id="calvin-outra-loja" checked={stock.loja === "outra"} onCheckedChange={next => { setPage(0); api.outraLoja(next) }} />
                      </Field>}
                      <Toggle variant="outline" pressed={stock.repor} onPressedChange={next => { setPage(0); api.repor(next) }}>Itens para reposição</Toggle>
                    </div>
                  </Popover13>
                )}
                <Switch06 checked={state.escuro} onCheckedChange={changeTheme} label="Modo escuro" />
              </div>
            </div>
          )}
          <div className="min-h-0 min-w-0 flex-1">
            <iframe
              ref={iframe}
              onLoad={connect}
              title="Sistema multilojas Calvin Cell"
              src={demo + "/index.html"}
              className="block size-full rounded-xl border-0 bg-background"
            />
          </div>
          {api && state?.usuario && (
            <>
              {state.assistente && <CommandPalette open={commands} onOpenChange={setCommands} shortcut="j" placeholder="Buscar comandos do Caramelo…" emptyMessage="Nenhum comando encontrado." items={shortcuts.map(item => ({
                ...item, group: "Assistente de peças", onSelect: () => { setCommands(false); api.abrirAssistente(item.id) },
              }))} />}
              <CashDialog open={opening} setOpen={setOpening} api={api} />
              {state.caixa && state.modulo === "painel" && <>
                {slot("painel-resumo", <DailyOverview cash={state.caixa} />)}
                {slot("painel", <DashboardCash cash={state.caixa} api={api} onOpen={() => setOpening(true)} />)}
              </>}
              {state.caixa && state.modulo === "caixa" &&
                slot("caixa", <CashSummary cash={state.caixa} api={api} onOpen={() => setOpening(true)} user={state.usuario}
                  canReturn={state.modulos.some(item => item.id === "devolucoes")} />)}
              {state.caixa?.aba === "vender" && slot("adicionarVenda", <AddToCartMorph onAdd={api.adicionarItemVenda} />)}
              {state.relatorio && slot("relatorios", <ReportSummary report={state.relatorio} />)}
              {stock?.vazio && slot("estoqueLista", <Empty03 title="Nenhum produto encontrado" description="Tente um nome diferente ou limpe os filtros da loja."
                className="w-full border" clearLabel="Limpar filtros" onClear={() => { setPage(0); api.limparEstoque() }} />)}
              {stock?.complementar && slot("estoqueLista", (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-2 text-sm">
                  <span className="flex items-center gap-2"><Badge06 count={stock.total} label={stock.total + " produtos carregados"} /> Produtos carregados</span>
                  <div className="flex items-center gap-2">
                    <Table14Pagination page={currentPage} pages={pages} onChange={setPage} label="Paginação do estoque" previous="Página anterior" next="Próxima página" />
                    {stock.mais && <Button variant="ghost" size="sm" onClick={api.carregarMais}>Carregar mais</Button>}
                  </div>
                </div>
              ))}
              {state.assistente && !state.chatAberto && (
                <button
                  ref={launcher}
                  type="button"
                  aria-haspopup="dialog"
                  className="calvin-chat-launcher fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 max-w-[calc(100vw-2rem)] cursor-pointer rounded-full text-sm font-semibold text-white focus-visible:ring-2 focus-visible:ring-ring sm:right-6 touch-none select-none"
                  style={posicaoBarra ? { ...posicaoBarra, right: "auto", bottom: "auto" } : undefined}
                  onPointerDown={iniciarGestoBarra}
                  onPointerMove={moverBarra}
                  onPointerUp={encerrarGestoBarra}
                  onPointerCancel={encerrarGestoBarra}
                  onLostPointerCapture={encerrarGestoBarra}
                  onClick={event => {
                    if (event.detail > 0 && suprimirToque.current) {
                      suprimirToque.current = false
                      return
                    }
                    api.abrirAssistente()
                  }}
                >
                  <DynamicIsland active={state.chatMinimizado} className="min-h-12">
                    <img src={caramelo} className="size-6 shrink-0 object-contain" alt="" />
                    <span>{state.chatMinimizado ? "Retomar conversa" : "Abrir Caramelo"}</span>
                    {!state.chatMinimizado && <span aria-hidden="true" className="text-[#edbd96]">↗</span>}
                  </DynamicIsland>
                </button>
              )}
              {state.chatAberto && slot("assistenteSaudacao", <TextReveal text="Como posso ajudar hoje?" duration={0.45} />)}
              {state.chatAberto && state.chatOcupado && slot("assistenteFeed", (
                <div
                  role="status"
                  className="assistente-carregando"
                  ref={node => {
                    const feed = node?.closest("#assistenteFeed")
                    if (feed) feed.scrollTop = feed.scrollHeight
                  }}
                >
                  <img src={caramelo} alt="" width={24} height={24} />
                  <FloatingDiamonds className="assistente-losangos" />
                  <span>Caramelo está preparando a resposta</span>
                </div>
              ))}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
