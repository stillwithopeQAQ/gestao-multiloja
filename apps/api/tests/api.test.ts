import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { InMemoryCatalogRepository } from "../src/repositories/in-memory-catalog-repository.js";

const TEST_TOKEN = "calvin-test-token-123456";

describe("Calvin API", () => {
  const repository = new InMemoryCatalogRepository();
  const app = buildApp({
    repository,
    apiToken: TEST_TOKEN,
    logger: false,
  });

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /health retorna status ok sem exigir autenticacao", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("calvin-api");
    expect(typeof body.timestamp).toBe("string");
  });

  it("rejeita rotas /v1/* sem Bearer token valido", async () => {
    const semAuth = await app.inject({
      method: "POST",
      url: "/v1/pecas/consultar",
      payload: { query: "ip 13 jk" },
    });
    expect(semAuth.statusCode).toBe(401);

    const tokenErrado = await app.inject({
      method: "POST",
      url: "/v1/pecas/consultar",
      headers: { authorization: "Bearer errado" },
      payload: { query: "ip 13 jk" },
    });
    expect(tokenErrado.statusCode).toBe(401);
  });

  it("consulta abreviacoes e typos comuns de loja de celular", async () => {
    const queries = [
      { query: "ip 13 jk", expectedId: "prod-ip13-jk" },
      { query: "a03 core s/ aro", expectedId: "prod-a03-core-sem-aro" },
      { query: "a03 core c/ aro", expectedId: "prod-a03-core-com-aro" },
      { query: "tela moto g75", expectedId: "prod-moto-g75" },
      { query: "bateria m31", expectedId: "prod-bat-m31" },
      { query: "dock 11 pro", expectedId: "prod-dock-11-pro" },
      { query: "dock 11 peo", expectedId: "prod-dock-11-pro" },
    ];

    for (const testCase of queries) {
      const res = await app.inject({
        method: "POST",
        url: "/v1/pecas/consultar",
        headers: { authorization: `Bearer ${TEST_TOKEN}` },
        payload: { query: testCase.query },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.encontrado).toBe(true);
      expect(body.itens.some((item: { id: string }) => item.id === testCase.expectedId)).toBe(true);
    }
  });

  it("filtra por loja shopping ou atacado corretamente", async () => {
    const resShopping = await app.inject({
      method: "POST",
      url: "/v1/pecas/consultar",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: { query: "iphone 13", loja: "shopping" },
    });
    expect(resShopping.statusCode).toBe(200);
    const bodyShopping = resShopping.json();
    expect(bodyShopping.itens.length).toBe(1);
    expect(bodyShopping.itens[0].loja).toBe("shopping");

    const resAtacado = await app.inject({
      method: "POST",
      url: "/v1/pecas/consultar",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: { query: "iphone 13", loja: "atacado" },
    });
    expect(resAtacado.statusCode).toBe(200);
    const bodyAtacado = resAtacado.json();
    expect(bodyAtacado.itens.length).toBe(1);
    expect(bodyAtacado.itens[0].loja).toBe("atacado");
  });

  it("nunca expoe custo, margem ou precoAtacado mesmo com incluirDetalhesInternos=true", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/pecas/consultar",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: { query: "ip 13 jk", incluirDetalhesInternos: true },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.encontrado).toBe(true);
    const item = body.itens[0];
    expect(item).toHaveProperty("precoVenda", 210);
    expect(item).not.toHaveProperty("custo");
    expect(item).not.toHaveProperty("margem");
    expect(item).not.toHaveProperty("precoAtacado");
  });

  it("retorna encontrado=false e sugere demanda perdida quando nao encontra peca", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/pecas/consultar",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: { query: "tela redmi note 99 ultra" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.encontrado).toBe(false);
    expect(body.itens).toEqual([]);
    expect(body.sugerirDemandaPerdida).toBe(true);
  });

  it("registra demanda perdida e gera resumo dos ultimos dias", async () => {
    const agora = new Date().toISOString();
    const antigo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();

    const payloads = [
      { termo: "Tela Poco X6 Pro", origem: "cliente", dataISO: agora, telefoneHash: "a1b2c3d4e5f60718" },
      { termo: "tela poco x6 pro", origem: "shopping", dataISO: agora },
      { termo: "Bateria iPhone 15", origem: "cliente", dataISO: agora },
      { termo: "Tela Antiga Fora Janela", origem: "cliente", dataISO: antigo },
    ];

    for (const payload of payloads) {
      const reg = await app.inject({
        method: "POST",
        url: "/v1/demanda-perdida/registrar",
        headers: { authorization: `Bearer ${TEST_TOKEN}` },
        payload,
      });
      expect(reg.statusCode).toBe(201);
      expect(reg.json().registrado).toBe(true);
    }

    const resumo = await app.inject({
      method: "GET",
      url: "/v1/demanda-perdida/resumo?dias=7",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
    });
    expect(resumo.statusCode).toBe(200);
    const body = resumo.json();
    expect(body.dias).toBe(7);
    expect(body.topFaltas[0].quantidadeConsultas).toBe(2);
    expect(body.topFaltas[0].origens).toEqual({ cliente: 1, shopping: 1 });
    expect(
      body.topFaltas.some((f: { termo: string }) => f.termo.includes("Fora Janela")),
    ).toBe(false);
  });

  it("lista canais padrao e politica calibrada de precificacao online", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/precificacao/canais",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.politicaPadrao).toMatchObject({
      margemMinima: 15,
      margemAlvo: 30,
      margemTicketAlto: { piso: 8, alvo: 12 },
      impostoPadrao: 6,
      estoqueMinimoParaAnunciar: 1,
    });
    expect(Array.isArray(body.canaisPadrao)).toBe(true);
    expect(body.selecaoPadrao).toEqual([
      "whatsapp_pix",
      "whatsapp_debito",
      "whatsapp_credito_1x",
      "whatsapp_cartao_10x",
      "shopee_padrao",
      "shopee_frete_gratis",
      "ml_classico",
      "ml_premium",
    ]);
    const cartao10x = body.canaisPadrao.find(
      (c: { id: string }) => c.id === "whatsapp_cartao_10x",
    );
    expect(cartao10x).toBeDefined();
    expect(cartao10x.taxaPagamentoPercentual).toBe(12);
  });

  it("aplica imposto padrao 6%, cartao 10x 12%, freteSubsidiado e margem ticket alto 8%/12%", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/precificacao/calcular",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: {
        custo: 15,
        precoLojaFisica: 30,
        freteSubsidiado: 5,
        canais: ["whatsapp_credito_1x", "whatsapp_cartao_10x"],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.parametros.impostoPercentual).toBe(6);
    expect(body.parametros.freteSubsidiado).toBe(5);
    expect(body.parametros.margemMinima).toBe(15);
    expect(body.parametros.margemAlvo).toBe(30);
    expect(body.parametros.perfilMargemAplicado).toBe("padrao");

    const cartao10x = body.resultados.find(
      (r: { canalId: string }) => r.canalId === "whatsapp_cartao_10x",
    );
    expect(cartao10x.taxasAplicadas.taxaPagamentoPercentual).toBe(12);
    expect(cartao10x.taxasAplicadas.impostoPercentual).toBe(6);
    // (15 + 1.5 + 5) = 21.50; divisor equilibrio = 1 - 0.18 = 0.82 -> 26.22
    expect(cartao10x.pontoEquilibrio.precoVenda).toBe(26.22);
    // divisor piso 15% = 1 - 0.33 = 0.67 -> 32.09
    expect(cartao10x.precoMinimo.precoVenda).toBe(32.09);
    // divisor alvo 30% = 1 - 0.48 = 0.52 -> 41.35
    expect(cartao10x.precoRecomendado.precoVenda).toBe(41.35);

    const iphoneRes = await app.inject({
      method: "POST",
      url: "/v1/precificacao/calcular",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: {
        custo: 2200,
        embalagem: 10,
        canais: ["whatsapp_pix", "whatsapp_cartao_10x"],
      },
    });
    expect(iphoneRes.statusCode).toBe(200);
    const iphoneBody = iphoneRes.json();
    expect(iphoneBody.parametros.margemMinima).toBe(8);
    expect(iphoneBody.parametros.margemAlvo).toBe(12);
    expect(iphoneBody.parametros.perfilMargemAplicado).toBe("ticket_alto");
    expect(iphoneBody.resultados[0].requerAprovacaoHumana).toBe(true);
  });

  it("calcula precificacao deterministica para peca custo R$ 15 e loja R$ 30", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/precificacao/calcular",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: {
        custo: 15,
        precoLojaFisica: 30,
        embalagem: 1.5,
        impostoPercentual: 0,
        margemMinima: 15,
        margemAlvo: 25,
        canais: ["whatsapp_pix", "shopee_frete_gratis", "ml_classico"],
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.resultados).toHaveLength(3);

    const pix = body.resultados.find((r: { canalId: string }) => r.canalId === "whatsapp_pix");
    expect(pix.pontoEquilibrio.precoVenda).toBe(16.5);
    expect(pix.precoMinimo.precoVenda).toBe(19.42);
    expect(pix.precoRecomendado.precoVenda).toBe(22);
    expect(pix.simulacaoPrecoLoja.lucroLiquido).toBe(13.5);
    expect(pix.simulacaoPrecoLoja.abaixoDoPiso).toBe(false);

    const shopee = body.resultados.find((r: { canalId: string }) => r.canalId === "shopee_frete_gratis");
    expect(shopee.pontoEquilibrio.precoVenda).toBe(25.63);
    expect(shopee.precoMinimo.precoVenda).toBe(31.54);
    expect(shopee.precoRecomendado.precoVenda).toBe(37.28);
    expect(shopee.simulacaoPrecoLoja.lucroLiquido).toBe(3.5);
    expect(shopee.simulacaoPrecoLoja.abaixoDoPiso).toBe(true);
    expect(shopee.sugerirKit).toBe(true);

    const ml = body.resultados.find((r: { canalId: string }) => r.canalId === "ml_classico");
    expect(ml.pontoEquilibrio.precoVenda).toBe(26.17);
    expect(ml.precoMinimo.precoVenda).toBe(31.7);
    expect(ml.precoRecomendado.precoVenda).toBe(36.89);
    expect(ml.simulacaoPrecoLoja.abaixoDoPiso).toBe(true);
    expect(ml.sugerirKit).toBe(true);
  });

  it("simula kit e marca aprovacao humana em itens de ticket alto", async () => {
    const kitRes = await app.inject({
      method: "POST",
      url: "/v1/precificacao/calcular",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: {
        custo: 15,
        quantidadeNoKit: 2,
        embalagem: 1.5,
        canais: ["ml_classico"],
      },
    });
    expect(kitRes.statusCode).toBe(200);
    const mlKit = kitRes.json().resultados[0];
    expect(mlKit.custoProdutos).toBe(30);
    expect(mlKit.sugerirKit).toBe(false);

    const iphoneRes = await app.inject({
      method: "POST",
      url: "/v1/precificacao/calcular",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: {
        custo: 2200,
        embalagem: 10,
        canais: ["ml_classico"],
      },
    });
    expect(iphoneRes.statusCode).toBe(200);
    const mlIphone = iphoneRes.json().resultados[0];
    expect(mlIphone.precoRecomendado.taxaFixaAplicada).toBe(0);
    expect(mlIphone.requerAprovacaoHumana).toBe(true);
  });

  it("rejeita margem impossivel (soma de taxas + margem >= 100%)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/precificacao/calcular",
      headers: { authorization: `Bearer ${TEST_TOKEN}` },
      payload: {
        custo: 15,
        impostoPercentual: 10,
        margemMinima: 50,
        margemAlvo: 75,
        canais: ["shopee_frete_gratis"],
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("pricing_error");
  });
});
