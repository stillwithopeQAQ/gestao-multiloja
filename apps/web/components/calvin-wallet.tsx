"use client"

import { useState, type ReactNode } from "react"
import { Box, PackagePlus, ReceiptText, RotateCcw, ShoppingCart, Store } from "lucide-react"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@workspace/ui/components/empty"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@workspace/ui/components/item"
import { WalletCard } from "@workspace/ui/components/motion/wallet-card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs"
import { LocaleProvider } from "@workspace/ui/lib/i18n"
import { cn } from "@workspace/ui/lib/utils"

const actions = [
  { id: "venda", label: "Adicionar venda", icon: ShoppingCart },
  { id: "devolucao", label: "Registrar devolução", icon: RotateCcw },
  { id: "estoque", label: "Adicionar ao estoque", icon: PackagePlus },
  { id: "despesa", label: "Adicionar despesa", icon: ReceiptText },
] as const

export type CalvinWalletAction = typeof actions[number]["id"]
export type CalvinDailyCash = {
  saldo: number
  entradas: number
  saidas: number
  dia: string
  pagamentos: { dinheiro: number; pix: number; credito: number; fiado: number; debito?: number; vale?: number }
  vendas?: number
  qtdVendas?: number
  vendasSemFiado?: number
  fiadoRecebido?: number
  abertura?: string
  fechada?: { contado: number; esperado: number; divergencia: number; quando: string } | null
  detalhes?: {
    trocoInicial: number; vendasDinheiro: number; despesasQtd: number; devolvidoDinheiro: number;
    diferencaTrocas: number; freteRecebido: number; freteRepassado: number;
    fiadoPorForma: { dinheiro: number; pix: number; credito: number };
    fretePorForma: { dinheiro: number; pix: number; credito: number };
  }
  devolucoes: number
  movimentos: { hora: string; txt: string; valor: number; saldo: number }[]
  podeFiado?: boolean
  somenteCaixaBasico?: boolean
  podeRetiradaDespesa?: boolean
}

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })

function ValoresCaixa({ linhas }: { linhas: { label: string; value: number | undefined }[] }) {
  return (
    <dl className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-xs">
      {linhas.map(({ label, value }) => value === undefined ? null : (
        <div key={label} className="contents">
          <dt className="min-w-0 [overflow-wrap:anywhere] text-muted-foreground">{label}</dt>
          <dd className="whitespace-nowrap text-right font-semibold tabular-nums">{money.format(value)}</dd>
        </div>
      ))}
    </dl>
  )
}

function DailyCashDetails({ cash }: { cash: CalvinDailyCash }) {
  const d = cash.detalhes
  const podeFiado = cash.podeFiado !== false && !cash.somenteCaixaBasico
  const podeDesp = cash.podeRetiradaDespesa !== false && !cash.somenteCaixaBasico
  const totals = [
    { label: cash.qtdVendas === undefined ? "Vendas do turno" : "Vendas do turno (" + cash.qtdVendas + ")", value: cash.vendas },
    ...(podeFiado ? [
      { label: "Vendas sem fiado", value: cash.vendasSemFiado },
      { label: "Vendas no fiado", value: cash.pagamentos.fiado },
      { label: "Fiado recebido", value: cash.fiadoRecebido },
    ] : []),
    ...(podeDesp ? [
      { label: "Frete recebido", value: d?.freteRecebido },
      { label: "Frete repassado", value: d?.freteRepassado },
    ] : []),
    { label: "Total recebido no turno", value: cash.entradas },
    ...(podeDesp ? [
      { label: d ? "Despesas (" + d.despesasQtd + ")" : "Despesas", value: cash.saidas },
      { label: "Devoluções", value: cash.devolucoes },
    ] : []),
  ]
  const payments = [
    { label: "Dinheiro", value: cash.pagamentos.dinheiro },
    { label: "Pix", value: cash.pagamentos.pix },
    { label: "Crédito", value: cash.pagamentos.credito },
    { label: "Débito", value: cash.pagamentos.debito },
    ...(podeFiado ? [
      { label: "Vale", value: cash.pagamentos.vale },
      { label: "Fiado", value: cash.pagamentos.fiado },
    ] : []),
  ]
  const gaveta = [
    { label: "Troco inicial", value: d?.trocoInicial },
    { label: "Vendas em dinheiro", value: d?.vendasDinheiro },
    ...(podeFiado ? [{ label: "Fiado recebido em dinheiro", value: d?.fiadoPorForma.dinheiro }] : []),
    ...(podeDesp ? [
      { label: "Frete recebido em dinheiro", value: d?.fretePorForma.dinheiro },
      { label: "Diferença de trocas em dinheiro", value: d?.diferencaTrocas },
      { label: "Devolvido em dinheiro", value: d?.devolvidoDinheiro },
      { label: "Despesas", value: cash.saidas },
      { label: "Repasse de frete", value: d?.freteRepassado },
    ] : []),
    { label: "Dinheiro esperado na gaveta", value: cash.saldo },
  ]

  return (
    <section aria-label="Detalhes do caixa diário">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-heading text-sm font-semibold">Caixa diário</h3>
        <span className="font-secondary text-xs text-muted-foreground">{cash.dia}</span>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-border/60 p-3">
          <h4 className="mb-3 text-xs font-semibold">Resumo do dia</h4>
          <ValoresCaixa linhas={totals} />
        </div>
        <div className="min-w-0 rounded-lg border border-border/60 p-3">
          <h4 className="mb-3 text-xs font-semibold">Gaveta{cash.abertura ? " · abertura às " + cash.abertura : ""}</h4>
          <ValoresCaixa linhas={gaveta} />
        </div>
      </div>
      {cash.fechada && (
        <div className="mt-4 rounded-lg border border-border/60 p-3">
          <h4 className="mb-3 text-xs font-semibold">Fechamento · {cash.fechada.quando}</h4>
          <ValoresCaixa linhas={[
            { label: "Esperado no fechamento", value: cash.fechada.esperado },
            { label: "Dinheiro contado", value: cash.fechada.contado },
            { label: "Divergência", value: cash.fechada.divergencia },
          ]} />
        </div>
      )}
      <Tabs defaultValue="movimentos" className="mt-4">
        <TabsList aria-label="Detalhamento do caixa" className="h-auto max-w-full flex-wrap justify-start">
          <TabsTrigger value="movimentos">Movimentos da gaveta</TabsTrigger>
          <TabsTrigger value="pagamentos">Pagamentos</TabsTrigger>
        </TabsList>
        <TabsContent value="movimentos">
          {cash.movimentos.length ? (
            <ItemGroup className="max-h-56 gap-1 overflow-y-auto">
              {cash.movimentos.map((move, index) => (
                <Item key={index} size="sm" variant="outline" className="flex-nowrap gap-2">
                  <ItemContent className="min-w-0 text-left">
                    <ItemTitle className="text-xs">{move.txt}</ItemTitle>
                    <ItemDescription className="text-xs">{move.hora} · Saldo {money.format(move.saldo)}</ItemDescription>
                  </ItemContent>
                  <ItemActions className={cn("shrink-0 text-xs font-semibold tabular-nums", move.valor < 0 && "text-destructive")}>
                    {move.valor > 0 ? "+" : ""}{money.format(move.valor)}
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <Empty className="border py-4">
              <EmptyHeader>
                <EmptyTitle className="text-sm">Gaveta sem movimentos</EmptyTitle>
                <EmptyDescription>Nenhuma movimentação em dinheiro neste dia.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </TabsContent>
        <TabsContent value="pagamentos">
          <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
            <div className="min-w-0">
              <h4 className="mb-3 text-xs font-semibold">Vendas por forma</h4>
              <ValoresCaixa linhas={payments} />
            </div>
            {d && (podeFiado || podeDesp) && <div className="min-w-0 space-y-4">
              {([
                ...(podeFiado ? [["Fiado recebido", d.fiadoPorForma] as const] : []),
                ...(podeDesp ? [["Frete recebido", d.fretePorForma] as const] : []),
              ]).map(([titulo, valores]) => (
                <div key={titulo}>
                  <h4 className="mb-3 text-xs font-semibold">{titulo}</h4>
                  <ValoresCaixa linhas={[
                    { label: "Dinheiro", value: valores.dinheiro },
                    { label: "Pix", value: valores.pix },
                    { label: "Cartão", value: valores.credito },
                  ]} />
                </div>
              ))}
            </div>}
          </div>
        </TabsContent>
      </Tabs>
    </section>
  )
}

export function CalvinWallet({ shops, shopId, cash, onShopChange, onAction, className, status, availableActions }: {
  shops: { id: string; name: string }[]
  shopId: string
  cash: CalvinDailyCash
  onShopChange: (id: string) => void
  onAction: (action: CalvinWalletAction) => void
  className?: string
  status?: ReactNode
  availableActions?: CalvinWalletAction[]
}) {
  return (
    <div
      className="calvin-wallet-frame min-w-0"
      onPointerMove={event => {
        if (event.pointerType === "touch") return
        const box = event.currentTarget.getBoundingClientRect()
        event.currentTarget.style.setProperty("--glow-x", `${event.clientX - box.left}px`)
        event.currentTarget.style.setProperty("--glow-y", `${event.clientY - box.top}px`)
      }}
    >
      <LocaleProvider locale="pt-BR">
      <WalletCard
        accounts={shops.map(shop => ({ ...shop, avatar: <span className="grid size-8 place-items-center rounded-full bg-muted text-foreground">
          {shop.id === "2" ? <Box aria-hidden="true" size={16} /> : <Store aria-hidden="true" size={16} />}
        </span> }))}
        accountId={shopId}
        onAccountChange={onShopChange}
        balance={cash.saldo}
        balancePrefix="R$ "
        balanceClassName="font-sans tabular-nums"
        showTools={false}
        headerEnd={status}
        labels={{ balance: "Dinheiro esperado na gaveta", selectAccount: "Selecionar loja" }}
        balanceDetails={{
          defaultOpen: true,
          openLabel: "Expandir caixa diário",
          closeLabel: "Recolher caixa diário",
          content: <DailyCashDetails cash={cash} />,
        }}
        actions={actions.filter(({ id }) => !availableActions || availableActions.includes(id)).map(({ id, label, icon: Icon }) => ({
          id, label, icon: <Icon />, onClick: () => onAction(id),
        }))}
        className={cn("calvin-wallet-glass max-w-none rounded-2xl p-4 sm:p-6", className)}
      />
      </LocaleProvider>
    </div>
  )
}

const exampleShops = [{ id: "1", name: "Shopping" }, { id: "2", name: "Atacado" }]
const exampleCash = {
  "1": {
    saldo: 270, entradas: 390, saidas: 30, dia: "15/10/2026",
    pagamentos: { dinheiro: 200, pix: 130, credito: 60, fiado: 0 },
    devolucoes: 0,
    movimentos: [
      { hora: "09:00", txt: "Troco inicial", valor: 100, saldo: 100 },
      { hora: "10:10", txt: "Venda em dinheiro", valor: 200, saldo: 300 },
      { hora: "12:30", txt: "Despesa", valor: -30, saldo: 270 },
    ],
  },
  "2": {
    saldo: 550, entradas: 960, saidas: 0, dia: "15/10/2026",
    pagamentos: { dinheiro: 350, pix: 610, credito: 0, fiado: 150 },
    devolucoes: 0,
    movimentos: [
      { hora: "09:00", txt: "Troco inicial", valor: 200, saldo: 200 },
      { hora: "11:40", txt: "Venda em dinheiro", valor: 350, saldo: 550 },
    ],
  },
} satisfies Record<string, CalvinDailyCash>

export function CalvinWalletPreview() {
  const [shopId, setShopId] = useState<keyof typeof exampleCash>("1")
  const [action, setAction] = useState<CalvinWalletAction>()

  return (
    <div className="w-full max-w-sm space-y-2">
      <CalvinWallet
        shops={exampleShops}
        shopId={shopId}
        cash={exampleCash[shopId]}
        onShopChange={id => {
          if (id === "1" || id === "2") {
            setShopId(id)
            setAction(undefined)
          }
        }}
        onAction={setAction}
      />
      {action && <p role="status" className="text-sm text-muted-foreground">
        {actions.find(item => item.id === action)?.label} · {exampleShops.find(shop => shop.id === shopId)?.name}
      </p>}
    </div>
  )
}
