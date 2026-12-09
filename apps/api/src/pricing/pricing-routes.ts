import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  CANAIS_DEFAULT_LISTA,
  CANAIS_PADRAO,
  POLITICA_ONLINE_PADRAO,
  calcularPrecificacaoOnline,
  type CanalRegra,
  type PresetCanalId,
} from "./online-pricing.js";

const presetCanalEnum = z.enum([
  "whatsapp_pix",
  "whatsapp_debito",
  "whatsapp_credito_1x",
  "whatsapp_credito_parcelado",
  "whatsapp_cartao_10x",
  "shopee_padrao",
  "shopee_frete_gratis",
  "ml_classico",
  "ml_premium",
]);

const canalCustomizadoSchema = z.object({
  id: z.string().trim().min(1).max(60),
  nome: z.string().trim().min(1).max(100),
  taxaPercentual: z.number().min(0).max(80),
  taxaPagamentoPercentual: z.number().min(0).max(30).optional().default(0),
  taxaFixaPedido: z.number().min(0).max(200).optional().default(0),
  taxaFixaAbaixoDe: z.number().positive().max(10000).optional(),
});

const calcularPrecificacaoSchema = z
  .object({
    custo: z.number().positive("O custo deve ser maior que zero.").max(100000),
    precoLojaFisica: z.number().positive().max(200000).optional(),
    quantidadeNoKit: z.number().int().min(1).max(100).optional().default(1),
    embalagem: z
      .number()
      .min(0)
      .max(500)
      .optional()
      .default(POLITICA_ONLINE_PADRAO.embalagemPadrao),
    freteSubsidiado: z.number().min(0).max(500).optional().default(0),
    impostoPercentual: z
      .number()
      .min(0)
      .max(50)
      .optional()
      .default(POLITICA_ONLINE_PADRAO.impostoPadrao),
    margemMinima: z.number().min(0).max(80).optional(),
    margemAlvo: z.number().min(0).max(80).optional(),
    descontoPercentual: z.number().min(0).max(80).optional().default(0),
    ticketAltoAcimaDe: z
      .number()
      .positive()
      .max(100000)
      .optional()
      .default(POLITICA_ONLINE_PADRAO.ticketAltoAcimaDe),
    canais: z.array(presetCanalEnum).min(1).max(10).optional(),
    canaisCustomizados: z.array(canalCustomizadoSchema).max(10).optional(),
  })
  .refine(
    (data) =>
      data.margemMinima === undefined ||
      data.margemAlvo === undefined ||
      data.margemAlvo >= data.margemMinima,
    {
      message: "margemAlvo deve ser maior ou igual a margemMinima.",
      path: ["margemAlvo"],
    },
  );

export function registerPricingRoutes(v1: FastifyInstance): void {
  v1.get("/precificacao/canais", async (_request, reply) => {
    return reply.send({
      politicaPadrao: POLITICA_ONLINE_PADRAO,
      canaisPadrao: Object.values(CANAIS_PADRAO),
      selecaoPadrao: CANAIS_DEFAULT_LISTA,
    });
  });

  v1.post("/precificacao/calcular", async (request, reply) => {
    const parsed = calcularPrecificacaoSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "validation_error",
        issues: parsed.error.issues,
      });
    }

    const data = parsed.data;
    const canaisSelecionados: CanalRegra[] = [];

    if (data.canaisCustomizados && data.canaisCustomizados.length > 0) {
      canaisSelecionados.push(...data.canaisCustomizados);
    }

    const presets: PresetCanalId[] =
      data.canais ??
      (canaisSelecionados.length === 0 ? CANAIS_DEFAULT_LISTA : []);
    for (const id of presets) {
      canaisSelecionados.push(CANAIS_PADRAO[id]);
    }

    const isTicketAlto =
      data.custo * data.quantidadeNoKit >= data.ticketAltoAcimaDe ||
      (data.precoLojaFisica !== undefined &&
        data.precoLojaFisica * data.quantidadeNoKit >= data.ticketAltoAcimaDe);

    const margemBaseMinima = isTicketAlto
      ? POLITICA_ONLINE_PADRAO.margemTicketAlto.piso
      : POLITICA_ONLINE_PADRAO.margemMinima;
    const margemBaseAlvo = isTicketAlto
      ? POLITICA_ONLINE_PADRAO.margemTicketAlto.alvo
      : POLITICA_ONLINE_PADRAO.margemAlvo;

    const margemMinima = data.margemMinima ?? margemBaseMinima;
    const margemAlvo = data.margemAlvo ?? Math.max(margemBaseAlvo, margemMinima);
    const perfilMargemAplicado: "padrao" | "ticket_alto" | "customizado" =
      data.margemMinima !== undefined || data.margemAlvo !== undefined
        ? "customizado"
        : isTicketAlto
          ? "ticket_alto"
          : "padrao";

    if (margemAlvo < margemMinima) {
      return reply.code(400).send({
        error: "validation_error",
        message: "margemAlvo deve ser maior ou igual a margemMinima.",
      });
    }

    try {
      const resultado = calcularPrecificacaoOnline({
        custo: data.custo,
        precoLojaFisica: data.precoLojaFisica,
        quantidadeNoKit: data.quantidadeNoKit,
        embalagem: data.embalagem,
        freteSubsidiado: data.freteSubsidiado,
        impostoPercentual: data.impostoPercentual,
        margemMinima,
        margemAlvo,
        descontoPercentual: data.descontoPercentual,
        ticketAltoAcimaDe: data.ticketAltoAcimaDe,
        canais: canaisSelecionados,
      });
      resultado.parametros.perfilMargemAplicado = perfilMargemAplicado;
      return reply.send(resultado);
    } catch (error) {
      return reply.code(400).send({
        error: "pricing_error",
        message:
          error instanceof Error
            ? error.message
            : "Nao foi possivel calcular a precificacao com os parametros informados.",
      });
    }
  });
}
