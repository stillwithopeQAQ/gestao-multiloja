"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import {
  RiAlertLine,
  RiArrowRightUpLine,
  RiBox3Line,
  RiCheckboxCircleLine,
  RiListCheck3,
  RiSearchLine,
  RiTruckLine,
} from "@remixicon/react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent } from "@workspace/ui/components/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"

const statusLabels = {
  pending: "A separar",
  packing: "Em separação",
  transit: "Em trânsito",
  delivered: "Entregue",
} as const

export type OrderStatus = keyof typeof statusLabels

export interface Order {
  id: string
  product: string
  units: number
  destination: string
  method: string
  status: OrderStatus
}

export interface StockItem {
  sku: string
  product: string
  location: string
  units: number
  minimum: number
}

const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: "packing",
  packing: "transit",
  transit: "delivered",
}

const nextAction: Partial<Record<OrderStatus, string>> = {
  pending: "Iniciar separação",
  packing: "Registrar expedição",
  transit: "Confirmar entrega",
}

const orderSamples: Order[] = [
  {
    id: "CC-1048",
    product: "Smartphone 128 GB · Grafite",
    units: 1,
    destination: "São Paulo, SP",
    method: "Transportadora",
    status: "pending",
  },
  {
    id: "CC-1047",
    product: "Carregador USB-C 20 W",
    units: 3,
    destination: "Campinas, SP",
    method: "Correios",
    status: "packing",
  },
  {
    id: "CC-1046",
    product: "Capa antichoque · Transparente",
    units: 2,
    destination: "Curitiba, PR",
    method: "Correios",
    status: "transit",
  },
  {
    id: "CC-1045",
    product: "Smartphone 256 GB · Prata",
    units: 1,
    destination: "Belo Horizonte, MG",
    method: "Transportadora",
    status: "transit",
  },
  {
    id: "CC-1044",
    product: "Película de vidro 6,1 pol.",
    units: 4,
    destination: "Santos, SP",
    method: "Correios",
    status: "pending",
  },
  {
    id: "CC-1043",
    product: "Fone Bluetooth · Preto",
    units: 1,
    destination: "São Paulo, SP",
    method: "Retirada",
    status: "delivered",
  },
]

const stockSamples: StockItem[] = [
  {
    sku: "CEL-128-GF",
    product: "Smartphone 128 GB · Grafite",
    location: "A-01",
    units: 24,
    minimum: 8,
  },
  {
    sku: "CEL-256-PT",
    product: "Smartphone 256 GB · Prata",
    location: "A-02",
    units: 4,
    minimum: 6,
  },
  {
    sku: "ACC-CAR-20",
    product: "Carregador USB-C 20 W",
    location: "B-01",
    units: 37,
    minimum: 12,
  },
  {
    sku: "ACC-CAP-TR",
    product: "Capa antichoque · Transparente",
    location: "B-02",
    units: 16,
    minimum: 10,
  },
  {
    sku: "ACC-PEL-61",
    product: "Película de vidro 6,1 pol.",
    location: "B-03",
    units: 5,
    minimum: 10,
  },
  {
    sku: "ACC-FON-PR",
    product: "Fone Bluetooth · Preto",
    location: "C-01",
    units: 12,
    minimum: 5,
  },
]

const tones: Record<OrderStatus, string> = {
  pending: "bg-amber-500/12 text-amber-800 dark:text-amber-300",
  packing: "bg-primary/12 text-primary dark:text-chart-2",
  transit: "bg-sky-500/12 text-sky-800 dark:text-sky-300",
  delivered: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",
}

const integer = new Intl.NumberFormat("pt-BR")

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase()
}

function SearchField({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <RiSearchLine
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        id={id}
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 pl-8"
      />
    </div>
  )
}

function NoResults({ clear }: { clear: () => void }) {
  return (
    <Empty className="min-h-48 rounded-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <RiSearchLine aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>Nenhum resultado</EmptyTitle>
        <EmptyDescription>
          Tente outro termo ou limpe os filtros.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={clear}>
          Limpar filtros
        </Button>
      </EmptyContent>
    </Empty>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm font-medium">{children}</dd>
    </div>
  )
}

function OrderDetails({
  order,
  advance,
}: {
  order: Order
  advance: (id: string, status: OrderStatus) => void
}) {
  const next = nextStatus[order.status]
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Ver pedido ${order.id}`}>
          Ver pedido <RiArrowRightUpLine aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pedido {order.id}</DialogTitle>
          <DialogDescription>
            Confira os dados antes de registrar a próxima etapa.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-2 gap-4 rounded-lg border p-4">
          <Detail label="Produto">{order.product}</Detail>
          <Detail label="Quantidade">{integer.format(order.units)}</Detail>
          <Detail label="Destino">{order.destination}</Detail>
          <Detail label="Envio">{order.method}</Detail>
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Badge className={tones[order.status]} variant="secondary">
            {statusLabels[order.status]}
          </Badge>
          {next && (
            <Button onClick={() => advance(order.id, next)}>
              {nextAction[order.status]}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function StockDetails({
  item,
  update,
}: {
  item: StockItem
  update: (sku: string, units: number) => void
}) {
  const [open, setOpen] = useState(false)
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const raw = new FormData(event.currentTarget).get("units")
    const units = Number(raw)
    if (
      typeof raw !== "string" ||
      raw === "" ||
      !Number.isSafeInteger(units) ||
      units < 0
    )
      return
    update(item.sku, units)
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Contar estoque de ${item.sku}`}
        >
          Registrar contagem
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Contagem de estoque</DialogTitle>
          <DialogDescription>
            {item.product} · {item.sku}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="grid gap-4">
          <Label htmlFor={`count-${item.sku}`}>Unidades conferidas</Label>
          <Input
            id={`count-${item.sku}`}
            name="units"
            type="number"
            defaultValue={item.units}
            min={0}
            max={999999}
            step={1}
            required
          />
          <Button type="submit" className="justify-self-end">
            Salvar contagem
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CalvinLogistics({
  initialOrders = orderSamples,
  initialStock = stockSamples,
}: {
  initialOrders?: Order[]
  initialStock?: StockItem[]
}) {
  const [orders, setOrders] = useState(initialOrders)
  const [stock, setStock] = useState(initialStock)
  const [orderQuery, setOrderQuery] = useState("")
  const [stockQuery, setStockQuery] = useState("")
  const [orderFilter, setOrderFilter] = useState("all")
  const [onlyLow, setOnlyLow] = useState(false)
  const [notice, setNotice] = useState("")
  const orderTerm = normalize(orderQuery)
  const stockTerm = normalize(stockQuery)
  const visibleOrders = orders.filter(
    (order) =>
      (orderFilter === "all" || order.status === orderFilter) &&
      normalize(
        `${order.id} ${order.product} ${order.destination} ${order.method}`,
      ).includes(orderTerm),
  )
  const visibleStock = stock.filter(
    (item) =>
      (!onlyLow || item.units < item.minimum) &&
      normalize(`${item.sku} ${item.product} ${item.location}`).includes(
        stockTerm,
      ),
  )

  const indicators = [
    {
      label: "A separar",
      value: orders.filter((order) => order.status === "pending").length,
      icon: RiListCheck3,
      note: "Na fila de separação",
    },
    {
      label: "Em trânsito",
      value: orders.filter((order) => order.status === "transit").length,
      icon: RiTruckLine,
      note: "Enviados ao destino",
    },
    {
      label: "Entregues",
      value: orders.filter((order) => order.status === "delivered").length,
      icon: RiCheckboxCircleLine,
      note: "Com entrega confirmada",
    },
    {
      label: "Estoque baixo",
      value: stock.filter((item) => item.units < item.minimum).length,
      icon: RiAlertLine,
      note: "SKUs abaixo do mínimo",
    },
  ]

  function advanceOrder(id: string, status: OrderStatus) {
    setOrders((current) =>
      current.map((order) => (order.id === id ? { ...order, status } : order)),
    )
    setNotice(
      `Pedido ${id} atualizado para ${statusLabels[status].toLowerCase()}.`,
    )
  }

  function updateStock(sku: string, units: number) {
    setStock((current) =>
      current.map((item) => (item.sku === sku ? { ...item, units } : item)),
    )
    setNotice(
      `Contagem de ${sku} atualizada para ${integer.format(units)} unidades.`,
    )
  }

  return (
    <main className="min-w-0 px-4 py-6 sm:px-8 lg:px-10 lg:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-4 flex items-center gap-2 font-secondary text-xs font-medium text-muted-foreground">
            <span className="grid size-7 place-items-center rounded-lg bg-primary/12 text-primary dark:text-chart-2">
              <RiBox3Line size={15} aria-hidden="true" />
            </span>
            Calvin Cell
          </div>
          <h1 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
            Logística da loja
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Acompanhe pedidos, expedições e contagens de estoque.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">Dados de demonstração</Badge>
          <Button variant="outline" asChild>
            <Link href="/sistema">Abrir sistema completo</Link>
          </Button>
        </div>
      </header>
      <section
        aria-label="Indicadores de logística"
        className="mb-6 grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4"
      >
        {indicators.map(({ label, value, icon: Icon, note }) => (
          <Card key={label} size="sm" className="min-w-0 dark:bg-[#222]">
            <CardContent className="space-y-2">
              <h2 className="flex justify-between gap-2 text-xs text-muted-foreground sm:text-sm">
                {label}
                <Icon className="size-4 shrink-0" aria-hidden="true" />
              </h2>
              <p className="text-2xl font-semibold tabular-nums">
                {integer.format(value)}
              </p>
              <p className="text-xs text-muted-foreground">{note}</p>
            </CardContent>
          </Card>
        ))}
      </section>
      <Tabs defaultValue="orders">
        <TabsList aria-label="Áreas de logística" className="mb-2">
          <TabsTrigger value="orders">Pedidos</TabsTrigger>
          <TabsTrigger value="stock">Estoque</TabsTrigger>
        </TabsList>
        <div
          role="status"
          className={
            notice
              ? "mb-2 rounded-lg border bg-muted/50 px-4 py-2 text-sm"
              : "sr-only"
          }
        >
          {notice}
        </div>
        <TabsContent
          value="orders"
          className="min-w-0 overflow-hidden rounded-xl border bg-card"
        >
          <div className="grid gap-4 border-b p-4">
            <h2 className="font-heading text-lg font-bold">Fila de pedidos</h2>
            <div className="flex flex-wrap items-center gap-2">
              <SearchField
                id="calvin-order-search"
                label="Buscar pedido ou produto"
                value={orderQuery}
                onChange={setOrderQuery}
              />
              <select
                aria-label="Status do pedido"
                className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
                value={orderFilter}
                onChange={(event) => setOrderFilter(event.target.value)}
              >
                <option value="all">Todos os status</option>
                {Object.entries(statusLabels).map(([status, label]) => (
                  <option key={status} value={status}>
                    {label}
                  </option>
                ))}
              </select>
              <span className="text-xs text-muted-foreground sm:ml-auto">
                {visibleOrders.length} de {orders.length} pedidos
              </span>
            </div>
          </div>
          {visibleOrders.length ? (
            <Table className="min-w-[42rem]">
              <TableHeader>
                <TableRow>
                  <TableHead>Pedido</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Destino</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleOrders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-secondary text-xs font-semibold">
                      {order.id}
                    </TableCell>
                    <TableCell>
                      {order.product}
                      <span className="block text-xs text-muted-foreground">
                        {order.units} un.
                      </span>
                    </TableCell>
                    <TableCell>
                      {order.destination}
                      <span className="block text-xs text-muted-foreground">
                        {order.method}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={tones[order.status]}
                        variant="secondary"
                      >
                        {statusLabels[order.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <OrderDetails order={order} advance={advanceOrder} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <NoResults
              clear={() => {
                setOrderQuery("")
                setOrderFilter("all")
              }}
            />
          )}
        </TabsContent>
        <TabsContent
          value="stock"
          className="min-w-0 overflow-hidden rounded-xl border bg-card"
        >
          <div className="grid gap-4 border-b p-4">
            <h2 className="font-heading text-lg font-bold">
              Contagem de produtos
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <SearchField
                id="calvin-stock-search"
                label="Buscar produto, SKU ou posição"
                value={stockQuery}
                onChange={setStockQuery}
              />
              <Button
                variant={onlyLow ? "secondary" : "outline"}
                aria-pressed={onlyLow}
                onClick={() => setOnlyLow(!onlyLow)}
              >
                Abaixo do mínimo
              </Button>
              <span className="text-xs text-muted-foreground sm:ml-auto">
                {visibleStock.length} de {stock.length} produtos
              </span>
            </div>
          </div>
          {visibleStock.length ? (
            <Table className="min-w-[39rem]">
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Posição</TableHead>
                  <TableHead>Saldo / mínimo</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleStock.map((item) => (
                  <TableRow key={item.sku}>
                    <TableCell className="font-secondary text-xs font-semibold">
                      {item.sku}
                    </TableCell>
                    <TableCell>{item.product}</TableCell>
                    <TableCell>{item.location}</TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          item.units < item.minimum ? tones.pending : undefined
                        }
                      >
                        {integer.format(item.units)} /{" "}
                        {integer.format(item.minimum)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <StockDetails item={item} update={updateStock} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <NoResults
              clear={() => {
                setStockQuery("")
                setOnlyLow(false)
              }}
            />
          )}
        </TabsContent>
      </Tabs>
    </main>
  )
}
