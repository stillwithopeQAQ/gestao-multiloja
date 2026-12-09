export type PresetCanalId =
  | "whatsapp_pix"
  | "whatsapp_debito"
  | "whatsapp_credito_1x"
  | "whatsapp_credito_parcelado"
  | "whatsapp_cartao_10x"
  | "shopee_padrao"
  | "shopee_frete_gratis"
  | "ml_classico"
  | "ml_premium";

export const POLITICA_ONLINE_PADRAO = {
  margemMinima: 15,
  margemAlvo: 30,
  margemTicketAlto: {
    piso: 8,
    alvo: 12,
  },
  estoqueMinimoParaAnunciar: 1,
  motivoEstoqueMinimo: "Reposicao de estoque no mesmo dia.",
  embalagemPadrao: 1.5,
  impostoPadrao: 6,
  ticketAltoAcimaDe: 500,
} as const;

export interface CanalRegra {
  id: string;
  nome: string;
  taxaPercentual: number;
  taxaPagamentoPercentual: number;
  taxaFixaPedido: number;
  /** Quando definido, a taxa fixa so incide em precos abaixo deste limite (ex.: R$ 79 no ML). */
  taxaFixaAbaixoDe?: number;
  observacao?: string;
}

export interface SimulacaoPrecoInput {
  custo: number;
  precoLojaFisica?: number;
  quantidadeNoKit: number;
  embalagem: number;
  freteSubsidiado: number;
  impostoPercentual: number;
  margemMinima: number;
  margemAlvo: number;
  descontoPercentual: number;
  ticketAltoAcimaDe: number;
  canais: CanalRegra[];
}

export interface ResultadoPrecoPonto {
  precoVenda: number;
  taxaVariavelTotal: number;
  taxaFixaAplicada: number;
  impostoValor: number;
  lucroLiquido: number;
  margemLiquidaReal: number;
}

export interface SimulacaoPrecoLoja {
  precoLojaFisica: number;
  precoComDesconto: number;
  taxaVariavelTotal: number;
  taxaFixaAplicada: number;
  impostoValor: number;
  lucroLiquido: number;
  margemLiquidaReal: number;
  daPrejuizo: boolean;
  abaixoDoPiso: boolean;
}

export interface ResultadoCanal {
  canalId: string;
  nome: string;
  taxasAplicadas: {
    taxaCanalPercentual: number;
    taxaPagamentoPercentual: number;
    impostoPercentual: number;
    taxaFixaPedido: number;
    taxaFixaAbaixoDe: number | null;
  };
  custoProdutos: number;
  custoEmbalagemEFrete: number;
  pontoEquilibrio: ResultadoPrecoPonto;
  precoMinimo: ResultadoPrecoPonto;
  precoRecomendado: ResultadoPrecoPonto;
  simulacaoPrecoLoja: SimulacaoPrecoLoja | null;
  sugerirKit: boolean;
  motivoSugestaoKit: string | null;
  requerAprovacaoHumana: boolean;
  alertas: string[];
}

export interface ResultadoPrecificacao {
  parametros: {
    custoUnitario: number;
    quantidadeNoKit: number;
    custoProdutos: number;
    embalagem: number;
    freteSubsidiado: number;
    impostoPercentual: number;
    margemMinima: number;
    margemAlvo: number;
    perfilMargemAplicado?: "padrao" | "ticket_alto" | "customizado";
    descontoPercentual: number;
    precoLojaFisica: number | null;
  };
  resultados: ResultadoCanal[];
}

export const CANAIS_PADRAO: Record<PresetCanalId, CanalRegra> = {
  whatsapp_pix: {
    id: "whatsapp_pix",
    nome: "WhatsApp / Pix Direto",
    taxaPercentual: 0,
    taxaPagamentoPercentual: 0,
    taxaFixaPedido: 0,
    observacao: "Venda direta sem comissao de marketplace ou maquininha.",
  },
  whatsapp_debito: {
    id: "whatsapp_debito",
    nome: "WhatsApp / Debito",
    taxaPercentual: 0,
    taxaPagamentoPercentual: 1.99,
    taxaFixaPedido: 0,
    observacao: "Referencia padrao de taxa de debito; ajuste conforme sua maquininha.",
  },
  whatsapp_credito_1x: {
    id: "whatsapp_credito_1x",
    nome: "WhatsApp / Credito a Vista",
    taxaPercentual: 0,
    taxaPagamentoPercentual: 5,
    taxaFixaPedido: 0,
    observacao: "Taxa calibrada Calvin Cell: 5% no cartao a vista.",
  },
  whatsapp_credito_parcelado: {
    id: "whatsapp_credito_parcelado",
    nome: "WhatsApp / Credito Parcelado",
    taxaPercentual: 0,
    taxaPagamentoPercentual: 10,
    taxaFixaPedido: 0,
    observacao: "Taxa calibrada Calvin Cell: 10% no cartao parcelado padrao.",
  },
  whatsapp_cartao_10x: {
    id: "whatsapp_cartao_10x",
    nome: "WhatsApp / Cartao Parcelado ate 10x (RJ)",
    taxaPercentual: 0,
    taxaPagamentoPercentual: 12,
    taxaFixaPedido: 0,
    observacao: "Taxa calibrada venda direta RJ: 12% no cartao parcelado em ate 10x.",
  },
  shopee_padrao: {
    id: "shopee_padrao",
    nome: "Shopee Padrao",
    taxaPercentual: 14,
    taxaPagamentoPercentual: 0,
    taxaFixaPedido: 4,
    observacao: "Referencia base (14% + R$ 4 por item). Atualize com sua categoria/programa.",
  },
  shopee_frete_gratis: {
    id: "shopee_frete_gratis",
    nome: "Shopee Frete Gratis Extra",
    taxaPercentual: 20,
    taxaPagamentoPercentual: 0,
    taxaFixaPedido: 4,
    observacao: "Referencia base (20% + R$ 4 por item). Atualize com sua taxa vigente.",
  },
  ml_classico: {
    id: "ml_classico",
    nome: "Mercado Livre Classico",
    taxaPercentual: 14,
    taxaPagamentoPercentual: 0,
    taxaFixaPedido: 6,
    taxaFixaAbaixoDe: 79,
    observacao: "Referencia base (14% + R$ 6 abaixo de R$ 79). Atualize conforme categoria.",
  },
  ml_premium: {
    id: "ml_premium",
    nome: "Mercado Livre Premium",
    taxaPercentual: 19,
    taxaPagamentoPercentual: 0,
    taxaFixaPedido: 6,
    taxaFixaAbaixoDe: 79,
    observacao: "Referencia base (19% + R$ 6 abaixo de R$ 79). Atualize conforme categoria.",
  },
};

export const CANAIS_DEFAULT_LISTA: PresetCanalId[] = [
  "whatsapp_pix",
  "whatsapp_debito",
  "whatsapp_credito_1x",
  "whatsapp_cartao_10x",
  "shopee_padrao",
  "shopee_frete_gratis",
  "ml_classico",
  "ml_premium",
];

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function ceil2(value: number): number {
  return Math.ceil((value - 1e-9) * 100) / 100;
}

function taxaFixaParaPreco(canal: CanalRegra, preco: number): number {
  if (canal.taxaFixaPedido <= 0) return 0;
  if (canal.taxaFixaAbaixoDe !== undefined && preco >= canal.taxaFixaAbaixoDe) {
    return 0;
  }
  return canal.taxaFixaPedido;
}

function resolverPrecoComMargem(
  custoProdutos: number,
  embalagemEFrete: number,
  canal: CanalRegra,
  impostoPct: number,
  margemPct: number,
): ResultadoPrecoPonto {
  const taxaCanalFrac = canal.taxaPercentual / 100;
  const taxaPagFrac = canal.taxaPagamentoPercentual / 100;
  const impostoFrac = impostoPct / 100;
  const margemFrac = margemPct / 100;
  const somaPercentuais = taxaCanalFrac + taxaPagFrac + impostoFrac + margemFrac;

  if (somaPercentuais >= 1) {
    throw new Error(
      `Soma de taxas, imposto e margem no canal "${canal.nome}" atingiu ${round2(somaPercentuais * 100)}% (precisa ser menor que 100%).`,
    );
  }

  const divisor = 1 - somaPercentuais;
  const baseSemFixa = custoProdutos + embalagemEFrete;

  // Primeiro tenta sem taxa fixa caso exista teto (ex.: >= R$ 79 no ML)
  let precoCalculado: number;
  let taxaFixaAplicada: number;

  if (canal.taxaFixaAbaixoDe !== undefined && canal.taxaFixaPedido > 0) {
    const candidatoSemFixa = ceil2(baseSemFixa / divisor);
    if (candidatoSemFixa >= canal.taxaFixaAbaixoDe) {
      precoCalculado = candidatoSemFixa;
      taxaFixaAplicada = 0;
    } else {
      const candidatoComFixa = ceil2((baseSemFixa + canal.taxaFixaPedido) / divisor);
      if (candidatoComFixa >= canal.taxaFixaAbaixoDe) {
        // Na faixa de transicao, vender no teto sem taxa fixa e mais barato e mantem a margem
        precoCalculado = ceil2(canal.taxaFixaAbaixoDe);
        taxaFixaAplicada = 0;
      } else {
        precoCalculado = candidatoComFixa;
        taxaFixaAplicada = canal.taxaFixaPedido;
      }
    }
  } else {
    taxaFixaAplicada = canal.taxaFixaPedido;
    precoCalculado = ceil2((baseSemFixa + taxaFixaAplicada) / divisor);
  }

  const taxaVariavelTotal = round2(precoCalculado * (taxaCanalFrac + taxaPagFrac));
  const impostoValor = round2(precoCalculado * impostoFrac);
  const lucroLiquido = round2(
    precoCalculado - custoProdutos - embalagemEFrete - taxaFixaAplicada - taxaVariavelTotal - impostoValor,
  );
  const margemLiquidaReal =
    precoCalculado > 0 ? round2((lucroLiquido / precoCalculado) * 100) : 0;

  return {
    precoVenda: precoCalculado,
    taxaVariavelTotal,
    taxaFixaAplicada: round2(taxaFixaAplicada),
    impostoValor,
    lucroLiquido,
    margemLiquidaReal,
  };
}

export function calcularPrecificacaoOnline(
  input: SimulacaoPrecoInput,
): ResultadoPrecificacao {
  const custoProdutos = round2(input.custo * input.quantidadeNoKit);
  const embalagemEFrete = round2(input.embalagem + input.freteSubsidiado);

  const resultados: ResultadoCanal[] = input.canais.map((canal) => {
    const pontoEquilibrio = resolverPrecoComMargem(
      custoProdutos,
      embalagemEFrete,
      canal,
      input.impostoPercentual,
      0,
    );
    const precoMinimo = resolverPrecoComMargem(
      custoProdutos,
      embalagemEFrete,
      canal,
      input.impostoPercentual,
      input.margemMinima,
    );
    const precoRecomendado = resolverPrecoComMargem(
      custoProdutos,
      embalagemEFrete,
      canal,
      input.impostoPercentual,
      input.margemAlvo,
    );

    let simulacaoPrecoLoja: SimulacaoPrecoLoja | null = null;
    const alertas: string[] = [];

    if (input.precoLojaFisica !== undefined) {
      const precoBaseLoja = round2(input.precoLojaFisica * input.quantidadeNoKit);
      const precoComDesconto = round2(
        precoBaseLoja * (1 - input.descontoPercentual / 100),
      );
      const taxaFixaAplicada = taxaFixaParaPreco(canal, precoComDesconto);
      const taxaVariavelTotal = round2(
        precoComDesconto *
          ((canal.taxaPercentual + canal.taxaPagamentoPercentual) / 100),
      );
      const impostoValor = round2(
        precoComDesconto * (input.impostoPercentual / 100),
      );
      const lucroLiquido = round2(
        precoComDesconto -
          custoProdutos -
          embalagemEFrete -
          taxaFixaAplicada -
          taxaVariavelTotal -
          impostoValor,
      );
      const margemLiquidaReal =
        precoComDesconto > 0
          ? round2((lucroLiquido / precoComDesconto) * 100)
          : 0;
      const daPrejuizo = lucroLiquido < 0;
      const abaixoDoPiso = margemLiquidaReal < input.margemMinima;

      simulacaoPrecoLoja = {
        precoLojaFisica: precoBaseLoja,
        precoComDesconto,
        taxaVariavelTotal,
        taxaFixaAplicada: round2(taxaFixaAplicada),
        impostoValor,
        lucroLiquido,
        margemLiquidaReal,
        daPrejuizo,
        abaixoDoPiso,
      };

      if (daPrejuizo) {
        alertas.push(
          `ALERTA DE PREJUIZO: vender a R$ ${precoComDesconto.toFixed(2)} em ${canal.nome} gera prejuizo de R$ ${Math.abs(lucroLiquido).toFixed(2)}.`,
        );
      } else if (abaixoDoPiso) {
        alertas.push(
          `MARGEM ABAIXO DO PISO: margem real (${margemLiquidaReal.toFixed(1)}%) esta abaixo do minimo (${input.margemMinima.toFixed(1)}%). Preco minimo seguro: R$ ${precoMinimo.precoVenda.toFixed(2)}.`,
        );
      }
    }

    const pesoTaxaFixaNoRecomendado =
      precoRecomendado.precoVenda > 0
        ? (precoRecomendado.taxaFixaAplicada / precoRecomendado.precoVenda) * 100
        : 0;

    let sugerirKit = false;
    let motivoSugestaoKit: string | null = null;
    if (
      input.quantidadeNoKit === 1 &&
      precoRecomendado.taxaFixaAplicada > 0 &&
      pesoTaxaFixaNoRecomendado >= 10
    ) {
      sugerirKit = true;
      motivoSugestaoKit = `A taxa fixa de R$ ${precoRecomendado.taxaFixaAplicada.toFixed(2)} consome ${round2(pesoTaxaFixaNoRecomendado)}% do preco recomendado. Simule um kit com 2 ou 3 unidades para diluir o custo fixo.`;
      alertas.push(motivoSugestaoKit);
    }

    const requerAprovacaoHumana =
      precoRecomendado.precoVenda >= input.ticketAltoAcimaDe ||
      Boolean(simulacaoPrecoLoja?.daPrejuizo);

    if (precoRecomendado.precoVenda >= input.ticketAltoAcimaDe) {
      alertas.push(
        `TRAVA HUMANA: item de ticket alto (>= R$ ${input.ticketAltoAcimaDe.toFixed(2)}) exige confirmacao do dono antes de publicar.`,
      );
    }

    return {
      canalId: canal.id,
      nome: canal.nome,
      taxasAplicadas: {
        taxaCanalPercentual: canal.taxaPercentual,
        taxaPagamentoPercentual: canal.taxaPagamentoPercentual,
        impostoPercentual: input.impostoPercentual,
        taxaFixaPedido: canal.taxaFixaPedido,
        taxaFixaAbaixoDe: canal.taxaFixaAbaixoDe ?? null,
      },
      custoProdutos,
      custoEmbalagemEFrete: embalagemEFrete,
      pontoEquilibrio,
      precoMinimo,
      precoRecomendado,
      simulacaoPrecoLoja,
      sugerirKit,
      motivoSugestaoKit,
      requerAprovacaoHumana,
      alertas,
    };
  });

  return {
    parametros: {
      custoUnitario: round2(input.custo),
      quantidadeNoKit: input.quantidadeNoKit,
      custoProdutos,
      embalagem: round2(input.embalagem),
      freteSubsidiado: round2(input.freteSubsidiado),
      impostoPercentual: input.impostoPercentual,
      margemMinima: input.margemMinima,
      margemAlvo: input.margemAlvo,
      descontoPercentual: input.descontoPercentual,
      precoLojaFisica:
        input.precoLojaFisica !== undefined ? round2(input.precoLojaFisica) : null,
    },
    resultados,
  };
}
