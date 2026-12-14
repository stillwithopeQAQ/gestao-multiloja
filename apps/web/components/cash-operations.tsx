"use client"

import { useState, type FormEvent } from "react"
import {
  ArrowDownLeft, ArrowRight, Check, ChevronRight, CreditCard, QrCode, ReceiptText,
  RotateCcw, ShoppingCart, Truck, Wallet,
} from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { cn } from "@workspace/ui/lib/utils"

type MovementKind = "venda" | "despesa" | "devolucao" | "fiado" | "repasse"

type Movement = {
  id: string
  tipo: MovementKind
  titulo: string
  hora: string
  valor: number
  vendaId?: string
  cancelada?: boolean
  operador?: string
  cliente?: string
  forma?: string
  pix?: number
  troca?: boolean
  itens?: { nome: string; quantidade: number; preco: number }[]
  pagamentos?: { forma: string; valor: number }[]
  frete?: number
}

export type CashOperationsData = {
  saldo: number
  dia: string
  lojaId: string
  estado: string
  pendentes: number
  lancamentos: Movement[]
  conferencia: { pix: number; cartao: number }
  fechada: { contado: number; esperado: number; divergencia: number; quando: string } | null
  movimentos: { hora: string; txt: string; valor: number; saldo: number }[]
  podeFiado?: boolean
  podeCancelarVenda?: boolean
  podeReabrirCaixa?: boolean
  podeVerHistorico?: boolean
}

type SaleAction = "recibo" | "desfazer" | "devolver"
export type CashOperationsActions = {
  caixa: (id: string) => void
  fecharTurno: (loja: string, dia: string, valor: number, obs: string, esperado: number) => Promise<boolean>
  acaoVendaCaixa: (id: string, acao: SaleAction) => void
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const money = (value: number) => currency.format(value)
const values = "shrink-0 text-right font-semibold tabular-nums"
const surface = "min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-6"
const icons = { venda: ShoppingCart, despesa: ReceiptText, devolucao: RotateCcw, fiado: ArrowDownLeft, repasse: Truck }
const titles = { venda: "Venda", despesa: "Despesa", devolucao: "Devolução", fiado: "Fiado recebido", repasse: "Repasse" }
const filters = [
  { id: "todas", label: "Todas" }, { id: "venda", label: "Vendas" },
  { id: "saida", label: "Saídas" }, { id: "fiado", label: "Fiado" },
] as const

function CashHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-2">
    <h2 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">{title}</h2>
    {children}
  </div>
}

function CashDifference({ value }: { value: number }) {
  return <Badge variant="outline" className={cn("h-auto rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums",
    value === 0 ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
      : "border-amber-600/35 bg-amber-500/10 text-amber-900 dark:text-amber-200")}>
    {value === 0 ? "Gaveta conferida" : `${value < 0 ? "Faltam" : "Sobram"} ${money(Math.abs(value))}`}
  </Badge>
}

function CloseAmount({ label, value, children }: { label: string; value: number; children?: React.ReactNode }) {
  return <div className="grid h-full min-w-0 content-start gap-3 rounded-xl border bg-muted/50 p-4">
    <dt className="flex items-center gap-2 text-sm font-medium text-muted-foreground">{children}{label}</dt>
    <dd className="text-xl font-semibold tracking-tight wrap-anywhere tabular-nums sm:text-2xl">{money(value)}</dd>
  </div>
}

function RowIcon({ icon: Icon }: { icon: typeof Wallet }) {
  return <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-muted text-primary"><Icon size={16} aria-hidden="true" /></span>
}

function CashStatement({ cash, api, canReturn }: {
  cash: CashOperationsData; api: CashOperationsActions; canReturn: boolean
}) {
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("todas")
  const [page, setPage] = useState(0)
  const visibleFilters = filters.filter(item => item.id !== "fiado" || cash.podeFiado)
  const filtered = cash.lancamentos.filter(item => filter === "todas" || (
    filter === "saida" ? item.valor < 0 || item.tipo === "despesa" || item.tipo === "devolucao" && !item.troca : item.tipo === filter
  ))
  const lastPage = Math.max(0, Math.ceil(filtered.length / 12) - 1)
  const current = Math.min(page, lastPage)
  const rows = filtered.slice(current * 12, current * 12 + 12)

  return <section className="grid gap-4" aria-label="Extrato do turno">
    <CashHeading title="Movimentações do turno"><span className="text-sm text-muted-foreground">{cash.dia}</span></CashHeading>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="group" aria-label="Filtrar movimentações" className="inline-flex max-w-full flex-wrap gap-1 rounded-3xl border bg-card p-1">
        {visibleFilters.map(item => <Button key={item.id} size="sm" className="rounded-full" variant={filter === item.id ? "default" : "ghost"}
          aria-pressed={filter === item.id} onClick={() => { setFilter(item.id); setPage(0) }}>{item.label}</Button>)}
      </div>
      <span className="text-sm text-muted-foreground" aria-live="polite">{filtered.length} {filtered.length === 1 ? "movimentação" : "movimentações"}</span>
    </div>
    <div className={cn(surface, "divide-y px-4 py-0")}>
      {rows.length === 0 && <p className="py-6 text-sm text-muted-foreground">Nenhuma movimentação neste filtro.</p>}
      {rows.map(item => {
        const kind = item.troca ? "Troca" : titles[item.tipo]
        const title = item.titulo === kind ? kind : `${kind} · ${item.titulo}`
        const label = <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 py-3 sm:gap-3">
          <RowIcon icon={icons[item.tipo]} />
          <span className="min-w-0 wrap-anywhere">
            <strong className="font-semibold">{title}</strong>
            <span className="block text-xs text-muted-foreground">{[item.hora, item.operador, item.forma, item.cancelada && "Cancelada"].filter(Boolean).join(" · ")}</span>
          </span>
          <span className={cn(values, item.cancelada && "text-muted-foreground line-through")}>{item.valor > 0 && !item.cancelada ? "+" : ""}{money(item.valor)}</span>
          <ChevronRight aria-hidden="true" size={16} className={item.vendaId ? "text-muted-foreground transition-transform group-open:rotate-90" : "invisible"} />
        </div>
        if (!item.vendaId) return <div key={item.id}>{label}</div>
        const sale = item.vendaId
        return <details key={item.id} className="group">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">{label}</summary>
          <div className="mb-3 grid gap-3 rounded-xl bg-muted/70 p-3 text-sm sm:ml-11">
            {item.cliente && <p className="text-muted-foreground">Cliente · {item.cliente}</p>}
            {item.itens?.map((product, index) => <div key={index} className="flex justify-between gap-3">
              <span className="min-w-0 wrap-anywhere">{product.quantidade} × {product.nome}</span><span className={values}>{money(product.preco * product.quantidade)}</span>
            </div>)}
            {!!item.frete && <div className="flex justify-between gap-3"><span>Frete</span><span className={values}>{money(item.frete)}</span></div>}
            {!!item.pagamentos?.length && <p className="text-muted-foreground">{item.pagamentos.map(payment => `${payment.forma} ${money(payment.valor)}`).join(" · ")}</p>}
            {!item.cancelada && <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => api.acaoVendaCaixa(sale, "recibo")}>Recibo</Button>
              {cash.estado !== "fechado" && <>
                {canReturn && !!item.itens?.length && <Button size="sm" variant="outline" onClick={() => api.acaoVendaCaixa(sale, "devolver")}>Registrar devolução</Button>}
                {cash.podeCancelarVenda !== false && <Button size="sm" variant="ghost" onClick={() => api.acaoVendaCaixa(sale, "desfazer")}>Desfazer venda</Button>}
              </>}
            </div>}
          </div>
        </details>
      })}
    </div>
    {lastPage > 0 && <div className="flex flex-wrap items-center justify-between gap-2">
      <Button size="sm" variant="outline" disabled={current === 0} onClick={() => setPage(current - 1)}>Anterior</Button>
      <span className="text-sm text-muted-foreground">Página {current + 1} de {lastPage + 1}</span>
      <Button size="sm" variant="outline" disabled={current === lastPage} onClick={() => setPage(current + 1)}>Próxima</Button>
    </div>}
  </section>
}

function DrawerStatement({ cash }: { cash: CashOperationsData }) {
  return <details className={surface}>
    <summary className="cursor-pointer font-medium">Extrato da gaveta</summary>
    <div className="mt-3 divide-y text-sm">
      {!cash.movimentos.length && <p className="text-muted-foreground">Nenhuma movimentação em dinheiro.</p>}
      {cash.movimentos.map((row, i) => <div key={i} className="flex justify-between gap-3 py-2">
        <span className="min-w-0 wrap-anywhere">{row.txt}<small className="block text-muted-foreground">{row.hora} · Saldo {money(row.saldo)}</small></span>
        <span className={values}>{money(row.valor)}</span>
      </div>)}
    </div>
  </details>
}

const closeSteps = [
  { label: "Gaveta", icon: Wallet }, { label: "Pix e cartão", icon: CreditCard }, { label: "Confirmação", icon: Check },
]

function GuidedClose({ cash, api, counted, setCounted, amount, difference, openCash }: {
  cash: CashOperationsData; api: CashOperationsActions; counted: string; setCounted: (text: string) => void
  amount: number | null; difference: number | null; openCash: () => void
}) {
  const [step, setStep] = useState(0)
  const [obs, setObs] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const candidates = cash.lancamentos
    .filter(item => !item.cancelada && item.valor !== 0 && (item.tipo === "devolucao" || item.tipo === "despesa" || item.tipo === "repasse"))
    .slice(0, 8)
  const excepcao = difference !== null && Math.abs(difference) >= 0.005
  const [reviewed, setReviewed] = useState<{ saldo: number; pix: number; cartao: number } | null>(null)
  const changed = reviewed && (reviewed.saldo !== cash.saldo || reviewed.pix !== cash.conferencia.pix || reviewed.cartao !== cash.conferencia.cartao)

  async function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (amount === null || busy) return
    setError("")
    if (step === 0) { setStep(1); return }
    if (step === 1) { setReviewed({ saldo: cash.saldo, ...cash.conferencia }); setStep(2); return }
    if (changed) { setStep(0); return }
    setBusy(true)
    try {
      if (await api.fecharTurno(cash.lojaId, cash.dia, amount, obs, cash.saldo)) {
        setCounted("")
        setObs("")
        setStep(0)
      }
    } catch { setError("Não foi possível concluir o fechamento. Confira o estado do caixa e tente novamente.") }
    finally { setBusy(false) }
  }

  return <section className="grid gap-4" aria-label="Fechamento do caixa" data-aurora-fechamento>
    <CashHeading title="Fechamento do caixa"><span className="text-sm text-muted-foreground">{cash.dia}</span></CashHeading>
    {cash.fechada ? <div className={cn(surface, "grid gap-4")}>
      <div className="flex flex-wrap items-center justify-between gap-2"><strong>Caixa fechado às {cash.fechada.quando}</strong><CashDifference value={cash.fechada.divergencia} /></div>
      <dl className="grid gap-2 min-[28rem]:grid-cols-2">
        <CloseAmount label="Dinheiro esperado" value={cash.fechada.esperado} />
        <CloseAmount label="Dinheiro contado" value={cash.fechada.contado} />
      </dl>
      <div className="flex flex-wrap gap-2">
        {cash.podeReabrirCaixa !== false && <Button size="sm" variant="outline" onClick={() => api.caixa("reabrir")}>Reabrir caixa</Button>}
        <Button size="sm" variant="outline" onClick={() => api.caixa("comprovante")}>Prévia do comprovante</Button>
        {cash.podeVerHistorico !== false && <Button size="sm" variant="outline" onClick={() => api.caixa("compartilhar")}>Enviar ao Calvin</Button>}
      </div>
    </div> : cash.estado !== "aberto" ? <div className={cn(surface, "grid justify-items-start gap-3")}>
      <p className="text-sm text-muted-foreground">Abra o caixa para iniciar o turno.</p><Button onClick={openCash}>Abrir caixa</Button>
    </div> : <>
      <ol className="grid grid-cols-3 gap-2" aria-label="Etapas do fechamento">
        {closeSteps.map(({ label, icon: Icon }, index) => <li key={label} aria-current={index === step ? "step" : undefined}
          className={cn("flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl p-2 text-center text-xs sm:flex-row sm:gap-2 sm:text-sm",
            index === step ? "bg-muted font-semibold text-foreground" : "text-muted-foreground")}>
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border", index === step && "border-primary/40 text-primary")}><Icon size={16} aria-hidden="true" /></span>{label}
        </li>)}
      </ol>
      <form onSubmit={advance} className={cn(surface, "grid gap-4")}>
        {step === 0 && <>
          <div className="grid gap-2 min-[28rem]:grid-cols-2">
            <dl><CloseAmount label="Dinheiro esperado na gaveta" value={cash.saldo}><Wallet className="shrink-0" size={16} aria-hidden="true" /></CloseAmount></dl>
            <div className="grid min-w-0 content-start gap-2 rounded-xl border border-primary/35 bg-primary/5 p-4">
              <Label htmlFor="aurora-dinheiro-contado">Valor contado (R$)</Label>
              <Input id="aurora-dinheiro-contado" className="h-10 bg-card font-semibold tabular-nums" inputMode="decimal" placeholder="0,00" value={counted} onChange={event => setCounted(event.target.value)} />
              {counted.trim() && amount === null && <p className="text-sm text-destructive">Digite um valor como 620,00.</p>}
            </div>
          </div>
          <div className="empty:hidden" aria-live="polite">{difference !== null && <CashDifference value={difference} />}</div>
        </>}
        {step === 1 && <>
          <h3 className="font-semibold">Confira os recebimentos com os comprovantes</h3>
          <dl className="grid gap-2 min-[28rem]:grid-cols-2">
            <CloseAmount label="Pix" value={cash.conferencia.pix}><QrCode size={16} aria-hidden="true" /></CloseAmount>
            <CloseAmount label="Cartão" value={cash.conferencia.cartao}><CreditCard size={16} aria-hidden="true" /></CloseAmount>
          </dl>
        </>}
        {step === 2 && <>
          <dl><CloseAmount label="Dinheiro contado" value={amount ?? 0}><Wallet size={16} aria-hidden="true" /></CloseAmount></dl>
          {difference !== null && <div><CashDifference value={difference} /></div>}
          <div className="grid gap-2"><Label htmlFor="aurora-obs-fechamento">Observação (opcional)</Label><Input id="aurora-obs-fechamento" value={obs} onChange={event => setObs(event.target.value)} /></div>
          {changed && <p role="status" className="text-sm text-muted-foreground">Os valores do turno mudaram. Revise o fechamento.</p>}
          {cash.pendentes > 0 && <div className="flex flex-wrap items-center gap-2"><p className="text-sm text-muted-foreground">Envie os lançamentos que estão na fila antes de fechar.</p><Button type="button" size="sm" variant="outline" onClick={() => api.caixa("enviar")}>Enviar agora</Button></div>}
        </>}
        {excepcao && <aside aria-label="Itens para conferir" className="grid gap-2 rounded-xl border border-amber-500/35 p-4">
          <strong>Há diferença na gaveta</strong>
          <p className="text-sm text-muted-foreground">Confira estes lançamentos recentes. Eles são pontos de verificação.</p>
          {candidates.length ? <ul className="grid gap-2">
            {candidates.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 border-b pb-2 text-sm">
              <span className="min-w-0 break-words">{item.hora} · {titles[item.tipo]} · {item.titulo}</span>
              <span className={values}>{money(item.valor)}</span>
            </li>)}
          </ul> : <p className="text-sm text-muted-foreground">Nenhum reembolso, despesa ou repasse recente para destacar.</p>}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => api.caixa("extrato")}>Conferir extrato</Button>
        </aside>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {step > 0 && <Button type="button" variant="ghost" disabled={busy} onClick={() => setStep(step - 1)}>Voltar</Button>}
          <Button type="submit" disabled={busy || amount === null || (step === 2 && !changed && cash.pendentes > 0)}>
            {busy ? "Aguardando confirmação…" : step === 2 ? (changed ? "Revisar valores" : "Confirmar fechamento") : "Continuar"}
            {step < 2 && <ArrowRight aria-hidden="true" size={16} />}
          </Button>
        </div>
      </form>
    </>}
    <DrawerStatement cash={cash} />
    {cash.podeVerHistorico !== false && <Button className="justify-self-start" variant="ghost" onClick={() => api.caixa("fechar")}>Ver fechamentos anteriores</Button>}
  </section>
}

export function CashOperations({ cash, active, api, canReturn, openCash }: {
  cash: CashOperationsData; active: string; api: CashOperationsActions; canReturn: boolean; openCash: () => void
}) {
  const [counted, setCounted] = useState("")
  const text = counted.trim()
  const parsed = /^\d+(?:[,.]\d{1,2})?$/.test(text) ? Number(text.replace(",", ".")) : NaN
  const amount = Number.isFinite(parsed) ? parsed : null
  const difference = cash.fechada?.divergencia ?? (amount === null ? null : Math.round((amount - cash.saldo) * 100) / 100)

  if (active === "extrato") return <CashStatement cash={cash} api={api} canReturn={canReturn} />
  if (active === "fechamento") return <GuidedClose cash={cash} api={api} counted={counted} setCounted={setCounted} amount={amount} difference={difference} openCash={openCash} />
  return null
}

