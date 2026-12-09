"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import {
  Message,
  MessageBubble,
  MessageContent,
  MessageGroup,
} from "@workspace/ui/components/agents/message"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent } from "@workspace/ui/components/card"
import { Input as FormInput } from "@workspace/ui/components/input"
import { Sparkline } from "@workspace/ui/components/charts/sparkline"
import { AnimatedNumber } from "@workspace/ui/components/motion/animated-number"
import { CommandPalette } from "@workspace/ui/components/motion/command-palette"
import { Input } from "@workspace/ui/components/motion/input"
import {
  MorphPopover,
  MorphPopoverContent,
  MorphPopoverTrigger,
} from "@workspace/ui/components/motion/popover-morph"
import { LocaleProvider } from "@workspace/ui/lib/i18n"
import { CalvinWalletPreview } from "./calvin-wallet"

const periods = {
  semana: [1420, 1664, 1526, 1780, 1720, 2110, 2480],
  mes: [1800, 2120, 2350, 2160, 2900, 3240, 3680],
}

const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 })
const messageLabels = {
  user: "Mensagem enviada",
  assistant: "Mensagem recebida",
}

function DemoCard({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={className}>
      <CardContent className="min-w-0 space-y-4">
        <h3 className="font-heading text-lg font-extrabold">{title}</h3>
        {children}
      </CardContent>
    </Card>
  )
}

export function BeuiDemo() {
  const [period, setPeriod] = useState<keyof typeof periods>("semana")
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [commandsOpen, setCommandsOpen] = useState(false)
  const [animationRun, setAnimationRun] = useState(0)
  const [inputName, setInputName] = useState("")
  const [inputChecked, setInputChecked] = useState(false)
  const [draft, setDraft] = useState("")
  const [error, setError] = useState("")
  const [messages, setMessages] = useState<string[]>([])
  const data = periods[period]
  const validName = inputName.trim().length >= 3

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = draft.trim()
    if (!value) {
      setError("Digite uma mensagem.")
      return
    }
    setMessages((previous) => [...previous, value])
    setDraft("")
    setError("")
  }

  return (
    <LocaleProvider locale="pt-BR">
      <div className="grid gap-4 md:grid-cols-2">
        <DemoCard title="Input">
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              setInputChecked(true)
            }}
          >
            <Input
              label="Nome do projeto"
              value={inputName}
              onChange={(value) => {
                setInputName(value)
                setInputChecked(false)
              }}
              error={
                inputChecked && !validName
                  ? "Digite pelo menos 3 caracteres."
                  : undefined
              }
              success={inputChecked && validName}
              reserveErrorLine
            />
            <Button type="submit" variant="outline">
              Validar nome
            </Button>
            <span role="status" className="ml-4 text-sm text-muted-foreground">
              {inputChecked && validName ? "Nome válido." : ""}
            </span>
          </form>
        </DemoCard>
        <DemoCard title="Animated Number">
          <p className="text-sm text-muted-foreground">Visitas no período</p>
          <AnimatedNumber
            key={animationRun}
            value={data.at(-1) ?? 0}
            format={number.format}
            className="block text-4xl font-semibold tabular-nums"
          />
          <Button
            variant="outline"
            onClick={() => setAnimationRun((run) => run + 1)}
          >
            Repetir animação
          </Button>
        </DemoCard>
        <DemoCard title="Sparkline">
          <Sparkline
            data={data}
            label="Evolução das visitas"
            messages={{
              inspect: "{label}: explorar dados",
              sample: "Amostra {index}",
              range: "de {first} a {last}",
            }}
            formatValue={number.format}
            variant="area"
            height={72}
            interactive
            className="text-primary dark:text-chart-2"
          />
        </DemoCard>
        <DemoCard title="Command Palette">
          <Button variant="outline" onClick={() => setCommandsOpen(true)}>
            Abrir comandos <kbd className="text-muted-foreground">Ctrl/⌘ K</kbd>
          </Button>
          <CommandPalette
            open={commandsOpen}
            onOpenChange={setCommandsOpen}
            labels={{
              placeholder: "Buscar um comando…",
              empty: "Nenhum comando encontrado.",
              close: "Fechar paleta de comandos",
              dialog: "Paleta de comandos",
              list: "Comandos",
              results: "Resultados",
            }}
            items={[
              {
                id: "semana",
                label: "Mostrar visitas da semana",
                onSelect: () => setPeriod("semana"),
              },
              {
                id: "mes",
                label: "Mostrar visitas do mês",
                onSelect: () => setPeriod("mes"),
              },
            ]}
          />
        </DemoCard>
        <DemoCard title="Popover Morph">
          <p className="text-sm text-muted-foreground">
            Altere o período das visitas.
          </p>
          <MorphPopover open={popoverOpen} onOpenChange={setPopoverOpen}>
            <MorphPopoverTrigger>
              <Button variant="outline" type="button">
                {period === "semana" ? "Esta semana" : "Este mês"}
              </Button>
            </MorphPopoverTrigger>
            <MorphPopoverContent align="start" className="grid gap-1 p-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setPeriod("semana")
                  setPopoverOpen(false)
                }}
              >
                Esta semana
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setPeriod("mes")
                  setPopoverOpen(false)
                }}
              >
                Este mês
              </Button>
            </MorphPopoverContent>
          </MorphPopover>
        </DemoCard>
        <DemoCard title="Message">
          <MessageGroup aria-live="polite" className="max-h-48 overflow-y-auto">
            <Message from="assistant" labels={messageLabels}>
              <MessageContent>
                <MessageBubble>
                  Envie uma mensagem para testar a conversa.
                </MessageBubble>
              </MessageContent>
            </Message>
            {messages.map((message, index) => (
              <Message key={index} from="user" labels={messageLabels} animateIn>
                <MessageContent>
                  <MessageBubble>{message}</MessageBubble>
                </MessageContent>
              </Message>
            ))}
          </MessageGroup>
          <form onSubmit={sendMessage} className="space-y-4">
            <FormInput
              aria-label="Sua mensagem"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "beui-message-error" : undefined}
              placeholder="Sua mensagem"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                setError("")
              }}
              maxLength={240}
            />
            {error && (
              <p
                id="beui-message-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {error}
              </p>
            )}
            <Button type="submit">Enviar mensagem</Button>
          </form>
        </DemoCard>
        <DemoCard title="Wallet Card" className="md:col-span-2">
          <CalvinWalletPreview />
        </DemoCard>
      </div>
    </LocaleProvider>
  )
}
