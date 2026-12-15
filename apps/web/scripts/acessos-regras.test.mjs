import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { RtdbRulesEngine, SERVER_TIMESTAMP_SENTINEL } from "../../../scripts/rtdb-rules-engine.mjs";
import { buildSyntheticSeed, isoHojeLocal, brHojeLocal, TEST_USERS_FIXTURE } from "../../../scripts/test-firebase-server.mjs";
import { montarPlanoRotacao } from "../../../scripts/plano-rotacao-acessos.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_PATH = path.resolve(__dirname, "../../../regras_firebase.proposta.json");
const FIADO_STATUS_PATH = path.resolve(__dirname, "../public/sistema-demo/fiado-status.js");

const rulesJson = JSON.parse(fs.readFileSync(RULES_PATH, "utf8"));

// Executa o código da página com DOM mínimo e banco sintético, sem SDK ou rede.
const demo = path.resolve(__dirname, "../public/sistema-demo");
const html = fs.readFileSync(path.join(demo, "index.html"), "utf8");
const acessos = fs.readFileSync(path.join(demo, "calvin-acessos.js"), "utf8");
function inline(nome) {
  const inicio = html.search(new RegExp("        (async )?function " + nome + "\\("));
  assert.ok(inicio >= 0, nome);
  return html.slice(inicio, html.indexOf("\n        }", inicio) + 10);
}

async function ambiente(login, loja) {
  const auth = authFor(login);
  const eng = makeEngine();
  const lotes = [];
  const db = { ref: (p = "") => ({
    once: async () => ({ val: () => eng.read(p, auth) }),
    set: async v => eng.write(p, v, auth),
    transaction(fn, done) {
      try {
        const result = eng.transaction(p, fn, auth);
        done(null, result.committed, { val: () => result.value });
      } catch (e) { done(e, false); }
    },
    update: async v => {
      lotes.push(v);
      eng.update(p, v, auth);
    },
  }) };
  const avisos = [];
  const ctx = vm.createContext({ db, lojaAtual: loja, usuarioAtual: login,
    avisar: msg => avisos.push(msg), document: { getElementById: id => ({ value: id === "clienteVenda" ? "cli_fiado_01" : "" }) },
  });
  vm.runInContext(acessos, ctx);
  const a = ctx.CalvinAcessos;
  assert.ok((await a.carregarPerfilServidor(db, { uid: auth.uid, email: auth.token.email })).ok);
  return { ctx, a, eng, auth, lotes, avisos };
}

const completos = ["calvin", "davi", "marcelo", "vitoria", "viviane"];
const limitados = { shopping: "1", atacado: "2", juan: "1", jota: "1", laryssa: "2" };
async function vender(login, loja, tipo = "pix", semCatalogo = true, entrega = null) {
  const env = await ambiente(login, loja);
  const { ctx, a, eng, lotes, avisos } = env;
  const id = loja === "1" ? "p_shop_1" : "p_atac_1";
  const p = eng.data.produtos[id];
  Object.assign(p, { subcategoria: "Tela", linha: "X", custo: 12 });
  if (semCatalogo) delete eng.data.catalogo_caixa[loja][id];
  if (tipo === "vale") eng.data.clientes_fiado.cli_fiado_01.vale = 500;
  const pagamentos = tipo === "misto" ? [{ tipo: "pix", valor: 1 }, { tipo: "dinheiro", valor: p.preco - 1 }] : [{ tipo, valor: p.preco }];
  let sucesso = false;
  Object.assign(ctx, {
    finalizando: false, caixaFechadoAviso: () => false, origemVendaCaramelo: null,
    carrinho: [{ ...p, quantidade: 1, produtoId: id }], noCarrinho: () => 1,
    cacheProdutos: { [id]: p }, cacheFiado: eng.data.clientes_fiado, cacheFuncionarios: eng.data.funcionarios,
    valeDe: c => c.vale || 0, servidorOkAviso: async () => true,
    lojaDoProduto: prod => String(prod.loja), totalCarrinho: () => p.preco,
    pagamentos, pagamentosComTaxa: () => pagamentos, taxaCartaoAtual: () => 0, arred: Number,
    lerEntregaVenda: () => entrega, resumoItens: () => p.nome, FORMAS_PAG: [], brl: String,
    abrirDialogo() {}, limparCarrinho() {}, logAcao() {}, cxFim() { sucesso = true; },
  });
  ctx.abrirDialogo = async () => ({ operadorId: "f_4" });
  vm.runInContext(inline("incluirVale"), ctx);
  await vm.runInContext(inline("finalizarVenda") + "\nfinalizarVenda()", ctx);
  assert.equal(a.operadorPostoAtual(), null);
  assert.ok(sucesso, login + " " + avisos.join(" "));
  assert.equal(lotes.length, 1);
  const cat = eng.data.catalogo_caixa[loja][id];
  assert.equal(cat.quantidade, p.quantidade - 1);
  assert.equal(eng.data.produtos[id].quantidade, cat.quantidade);
  assert.equal(cat.custo, undefined);
  if (a.podeEditarEstoque()) assert.equal(cat.subcategoria, "Tela");
  return env;
}

test("venda real sem catálogo prévio recupera o item em ambas as lojas", async () => {
  for (const login of completos) for (const loja of ["1", "2"]) await vender(login, loja);
});

function authFor(login, authTimeSec) {
  const u = TEST_USERS_FIXTURE.find((x) => x.login === login);
  assert.ok(u, `Fixture user not found: ${login}`);
  return {
    uid: u.uid,
    token: {
      email: u.email,
      auth_time: authTimeSec ?? Math.floor(Date.now() / 1000),
    },
  };
}

function makeEngine(nowMs = Date.now()) {
  return new RtdbRulesEngine(rulesJson, buildSyntheticSeed(nowMs));
}

function assertDenied(fn, msg) {
  assert.throws(fn, (err) => err && err.code === "PERMISSION_DENIED", msg);
}

test("sem autenticação: leitura e escrita são totalmente bloqueadas", () => {
  const eng = makeEngine();
  for (const p of ["produtos", "vendas", "clientes_fiado", "catalogo_caixa/1", "caixa_turno/1", "acesso_controle", "logs"]) {
    assertDenied(() => eng.read(p, null), `anon read ${p}`);
  }
  assertDenied(() => eng.write("logs/x", { ts: SERVER_TIMESTAMP_SENTINEL, usuario: "davi", acao: "x", operadorUid: "uid-davi-002" }, null));
});

test("Jota, Juan e Laryssa: zero fiado, zero relatórios/faturamento/custos/outra loja no servidor", () => {
  const nowMs = Date.now();
  const diaHoje = isoHojeLocal(nowMs);
  const diaOntem = isoHojeLocal(nowMs - 86400000);
  const eng = makeEngine(nowMs);

  const authJota = authFor("jota");       // Somente Loja 1 (Shopping)
  const authJuan = authFor("juan");       // Somente Loja 1 (Shopping)
  const authLaryssa = authFor("laryssa"); // Somente Loja 2 (Atacado)

  for (const [nome, auth] of [["jota", authJota], ["juan", authJuan], ["laryssa", authLaryssa]]) {
    for (const proibido of [
      "clientes_fiado",
      "clientes_fiado/cli_fiado_01",
      "fiado_movimentos",
      "fiado_movimentos/cli_fiado_01",
      "vendas",
      "fechamentos",
      "despesas",
      "entregas",
      "caixa_movimentos",
      "produtos",
      "produtos/p_atac_1",
      "produtos/p_atac_1/custo",
      "funcionarios",
      "backups_indice/lojas",
      "backups_dados/lojas",
      "logs",
      "caramelo_equipe/2",
      "chopp_vendas",
    ]) {
      assertDenied(() => eng.read(proibido, auth), `${nome} não pode ler ${proibido}`);
    }
    // Não pode ler turno de dia anterior (impede reconstruir relatórios)
    assertDenied(() => eng.read(`caixa_turno/1/${diaOntem}`, auth), `${nome} não pode ler turno de ontem loja 1`);
    assertDenied(() => eng.read(`caixa_turno/2/${diaOntem}`, auth), `${nome} não pode ler turno de ontem loja 2`);
    // Não pode retroceder o ponteiro do turno ativo para ler dia anterior
    assertDenied(() => eng.write("caixa_turno_ativo/2", { dia: diaOntem, loja: "2", ts: SERVER_TIMESTAMP_SENTINEL }, auth), `${nome} não pode retroceder turno`);
    // Não pode escrever fiado
    assertDenied(() => eng.write("fiado_movimentos/cli_fiado_01/m1", {
      clienteId: "cli_fiado_01", tipo: "divida", acao: "tentativa", valor: 50, loja: "2", posto: "pessoal",
      operadorUid: auth.uid, operadorNome: nome, operadorEmail: auth.token.email, operacaoId: "m1", ts: SERVER_TIMESTAMP_SENTINEL, data: "09/12/2026",
    }, auth), `${nome} não pode gravar fiado_movimentos`);
  }

  // Isolamento estrito de loja: Juan e Jota só Loja 1 (Shopping); Laryssa só Loja 2 (Atacado)
  const catJota = eng.read("catalogo_caixa/1", authJota);
  assert.ok(catJota.p_shop_1 && catJota.p_shop_1.custo === undefined, "catálogo de caixa não expõe custo");
  assert.ok(eng.read(`caixa_turno/1/${diaHoje}/abertura`, authJota));
  assertDenied(() => eng.read(`caixa_turno/1/${diaHoje}`, authJota));
  assertDenied(() => eng.read(`caixa_turno/1/${diaHoje}/fiado_recebimentos`, authJota));
  assertDenied(() => eng.read("catalogo_caixa/2", authJota), "jota não lê loja 2");
  assertDenied(() => eng.read(`caixa_turno/2/${diaHoje}`, authJota), "jota não lê turno loja 2");

  const catJuan = eng.read("catalogo_caixa/1", authJuan);
  assert.ok(catJuan.p_shop_1 && catJuan.p_shop_1.custo === undefined);
  assert.ok(eng.read(`caixa_turno/1/${diaHoje}/abertura`, authJuan));
  assertDenied(() => eng.read(`caixa_turno/1/${diaHoje}`, authJuan));
  assertDenied(() => eng.read(`caixa_turno/1/${diaHoje}/fiado_recebimentos`, authJuan));
  assertDenied(() => eng.read("catalogo_caixa/2", authJuan), "juan não lê loja 2");
  assertDenied(() => eng.read(`caixa_turno/2/${diaHoje}`, authJuan), "juan não lê turno loja 2");

  const catLaryssa = eng.read("catalogo_caixa/2", authLaryssa);
  assert.ok(catLaryssa.p_atac_1 && catLaryssa.p_atac_1.custo === undefined);
  assert.ok(eng.read(`caixa_turno/2/${diaHoje}/abertura`, authLaryssa));
  assertDenied(() => eng.read(`caixa_turno/2/${diaHoje}`, authLaryssa));
  assertDenied(() => eng.read(`caixa_turno/2/${diaHoje}/fiado_recebimentos`, authLaryssa));
  assertDenied(() => eng.read("catalogo_caixa/1", authLaryssa), "laryssa não lê loja 1");
  assertDenied(() => eng.read(`caixa_turno/1/${diaHoje}`, authLaryssa), "laryssa não lê turno loja 1");
  assertDenied(() => eng.read("clientes_fiado", authLaryssa), "laryssa não lê fiado");
  assertDenied(() => eng.read("vendas", authLaryssa), "laryssa não lê vendas/faturamento");

  // Laryssa pode gravar venda básica válida na Loja 2, mas não na Loja 1 nem no fiado
  eng.update("", {
    [`caixa_turno/2/${diaHoje}/vendas/v_laryssa_1`]: {
      valor: 95, loja: "2", data: `${brHojeLocal(nowMs)}, 10:25:00`, status: "ativa", tipo: "dinheiro",
      temFiado: false, temVale: false, descontoEspecial: false,
      ts: SERVER_TIMESTAMP_SENTINEL, operadorUid: authLaryssa.uid, operadorNome: "laryssa", posto: "pessoal",
      criadorUid: authLaryssa.uid, operacaoId: "op_laryssa_1",
      itens: [{ produtoId: "p_atac_2", preco: 95, quantidade: 1 }],
    },
    "catalogo_caixa/2/p_atac_2/quantidade": 14,
    "produtos/p_atac_2/quantidade": 14,
  }, authLaryssa, nowMs);
  assert.equal(eng.read("catalogo_caixa/2/p_atac_2/quantidade", authLaryssa), 14);
  assertDenied(() => eng.write(`caixa_turno/1/${diaHoje}/vendas/v_laryssa_l1`, {
    valor: 35, loja: "1", data: `${brHojeLocal(nowMs)}, 10:26:00`, status: "ativa", tipo: "dinheiro",
    temFiado: false, temVale: false, descontoEspecial: false,
    ts: SERVER_TIMESTAMP_SENTINEL, operadorUid: authLaryssa.uid, operadorNome: "laryssa", posto: "pessoal",
    criadorUid: authLaryssa.uid, operacaoId: "op_laryssa_l1",
  }, authLaryssa, nowMs), "laryssa não pode vender na loja 1");
});

test("Jota (caixa básico Loja 1): venda válida permitida; venda fiado, preço alterado, cancelamento e escrita em custo bloqueados", () => {
  const nowMs = Date.now();
  const diaHoje = isoHojeLocal(nowMs);
  const eng = makeEngine(nowMs);
  const authJota = authFor("jota");

  // Venda básica em dinheiro + baixa de estoque atômica -> PERMITIDA
  eng.update("", {
    [`caixa_turno/1/${diaHoje}/vendas/v_jota_1`]: {
      valor: 60, loja: "1", data: `${brHojeLocal(nowMs)}, 10:15:00`, status: "ativa", tipo: "dinheiro",
      temFiado: false, temVale: false, descontoEspecial: false,
      ts: SERVER_TIMESTAMP_SENTINEL, operadorUid: authJota.uid, operadorNome: "jota", posto: "pessoal",
      criadorUid: authJota.uid, operacaoId: "op_jota_1",
      itens: [{ produtoId: "p_shop_1", preco: 60, quantidade: 1 }],
    },
    "catalogo_caixa/1/p_shop_1/quantidade": 11,
    "produtos/p_shop_1/quantidade": 11,
  }, authJota, nowMs);
  assert.equal(eng.read("catalogo_caixa/1/p_shop_1/quantidade", authJota), 11);

  // Venda no fiado por Jota -> NEGADA
  assertDenied(() => eng.write(`caixa_turno/1/${diaHoje}/vendas/v_jota_fiado`, {
    valor: 100, loja: "1", data: `${brHojeLocal(nowMs)}, 10:20:00`, status: "ativa", tipo: "fiado",
    temFiado: true, ts: SERVER_TIMESTAMP_SENTINEL, operadorUid: authJota.uid, operadorNome: "jota",
    posto: "pessoal", criadorUid: authJota.uid, operacaoId: "op_jota_f",
  }, authJota, nowMs), "jota não pode lançar venda no fiado");

  // Desconto especial por Jota -> NEGADO
  assertDenied(() => eng.write(`caixa_turno/1/${diaHoje}/vendas/v_jota_desc`, {
    valor: 100, loja: "1", data: `${brHojeLocal(nowMs)}, 10:21:00`, status: "ativa", tipo: "dinheiro",
    descontoEspecial: true, ts: SERVER_TIMESTAMP_SENTINEL, operadorUid: authJota.uid, operadorNome: "jota",
    posto: "pessoal", criadorUid: authJota.uid, operacaoId: "op_jota_d",
  }, authJota, nowMs), "jota não pode aplicar desconto especial");

  // Cancelar/alterar venda já confirmada -> NEGADO (histórico imutável)
  assertDenied(() => eng.write(`caixa_turno/1/${diaHoje}/vendas/v_jota_1`, {
    valor: 60, loja: "1", data: `${brHojeLocal(nowMs)}, 10:15:00`, status: "cancelada", tipo: "dinheiro",
    ts: nowMs, operadorUid: authJota.uid, operadorNome: "jota", posto: "pessoal",
    criadorUid: authJota.uid, operacaoId: "op_jota_1",
  }, authJota, nowMs), "jota não pode cancelar venda confirmada");

  // Alterar preço no catálogo -> NEGADO
  assertDenied(() => eng.write("catalogo_caixa/1/p_shop_1/preco", 1, authJota, nowMs), "jota não pode alterar preço");
  // Aumentar estoque -> NEGADO
  assertDenied(() => eng.write("catalogo_caixa/1/p_shop_1/quantidade", 99, authJota, nowMs), "jota não pode aumentar estoque");
});

test("Postos Shopping e Atacado: caixa, fiado e estoque liberados com operador cadastrado (sem PIN); relatórios e faturamento bloqueados", () => {
  const nowMs = Date.now();
  const diaHoje = isoHojeLocal(nowMs);
  const diaOntem = isoHojeLocal(nowMs - 86400000);
  const eng = makeEngine(nowMs);
  const authShopping = authFor("shopping");
  const authAtacado = authFor("atacado");
  const authCalvin = authFor("calvin");

  // Relatórios, faturamento agregado da empresa, histórico anterior e gestão: BLOQUEADOS no servidor para ambos os postos
  for (const [nome, auth] of [["shopping", authShopping], ["atacado", authAtacado]]) {
    for (const proibido of [
      "vendas",
      "fechamentos",
      "caixa_movimentos",
      "backups_indice/lojas",
      "backups_dados/lojas",
      "logs",
      "acesso_controle",
      "chopp_vendas",
    ]) {
      assertDenied(() => eng.read(proibido, auth), `${nome} não pode ler ${proibido}`);
    }
    assertDenied(() => eng.read(`caixa_turno/1/${diaOntem}`, auth), `${nome} não pode ler turno anterior loja 1`);
    assertDenied(() => eng.read(`caixa_turno/2/${diaOntem}`, auth), `${nome} não pode ler turno anterior loja 2`);
    assertDenied(() => eng.write("funcionarios/f_hack", { nome: "Fake" }, auth), `${nome} não pode alterar lista de funcionários`);
  }

  // Isolamento de catálogo/turno entre postos
  assertDenied(() => eng.read("catalogo_caixa/2", authShopping), "shopping não lê catálogo loja 2");
  assertDenied(() => eng.read("catalogo_caixa/1", authAtacado), "atacado não lê catálogo loja 1");
  assertDenied(() => eng.read(`caixa_turno/2/${diaHoje}`, authShopping), "shopping não lê turno loja 2");
  assertDenied(() => eng.read(`caixa_turno/1/${diaHoje}`, authAtacado), "atacado não lê turno loja 1");

  // Estoque liberado para ambos os postos; Fiado e Entregas só no Atacado (Shopping não tem esses setores)
  assert.ok(eng.read("funcionarios", authShopping).f_5.nome === "Juan");
  assert.ok(eng.read("funcionarios", authAtacado).f_4.nome === "Jota");
  assert.ok(eng.read("catalogo_caixa/1", authShopping).p_shop_1);
  assertDenied(() => eng.read("produtos", authShopping));
  assertDenied(() => eng.read("produtos/p_shop_1/custo", authShopping));
  assertDenied(() => eng.read("clientes_fiado", authShopping), "shopping não lê fiado (não existe no setor)");
  assertDenied(() => eng.read("entregas", authShopping), "shopping não lê entregas (não existe no setor)");
  assert.ok(eng.read("clientes_fiado/cli_fiado_01", authAtacado));
  assertDenied(() => eng.read("clientes_fiado", authAtacado));

  // Shopping NÃO pode editar estoque da Loja 2 nem apagar produto da Loja 1
  assertDenied(() => eng.write("produtos/p_atac_1", { nome: "Alterado", categoria: "Frontal", quantidade: 1, preco: 1, loja: "2" }, authShopping), "shopping não altera produto da loja 2");
  assertDenied(() => eng.write("produtos/p_shop_1", null, authShopping), "posto não pode apagar produto");

  // Tentar movimentar venda ou fiado no posto SEM selecionar operador cadastrado da lista -> NEGADO NO SERVIDOR
  assertDenied(() => eng.write(`caixa_turno/1/${diaHoje}/vendas/v_sem_op`, {
    valor: 60, loja: "1", data: `${brHojeLocal(nowMs)}, 11:00:00`, status: "ativa", tipo: "dinheiro",
    ts: SERVER_TIMESTAMP_SENTINEL, operadorUid: authShopping.uid, criadorUid: authShopping.uid,
    operadorNome: "Texto Livre Nao Cadastrado", operadorId: "inexistente", posto: "shopping", operacaoId: "op_sem_op",
  }, authShopping, nowMs), "posto shopping não pode vender sem operador cadastrado");

  assertDenied(() => eng.write("fiado_movimentos/cli_fiado_01/mov_sem_op", {
    clienteId: "cli_fiado_01", tipo: "divida", acao: "tentativa", valor: 100, loja: "2", posto: "atacado",
    operadorUid: authAtacado.uid, criadorUid: authAtacado.uid, operadorNome: "Desconhecido", operadorId: "f_inexistente",
    operadorEmail: authAtacado.token.email, operacaoId: "mov_sem_op", ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 11:02:00`,
  }, authAtacado, nowMs), "posto atacado não pode movimentar fiado sem operador cadastrado");

  // Posto Shopping operando com Juan (f_5) da lista cadastrada (sem PIN) -> caixa, fiado e estoque PERMITIDOS com auditoria!
  eng.update("", {
    [`caixa_turno/1/${diaHoje}/vendas/v_shop_ok`]: {
      valor: 60, loja: "1", data: `${brHojeLocal(nowMs)}, 11:05:00`, status: "ativa", tipo: "pix",
      ts: SERVER_TIMESTAMP_SENTINEL, operadorUid: authShopping.uid, criadorUid: authShopping.uid,
      operadorId: "f_5", operadorNome: "Juan", posto: "shopping", operacaoId: "op_shop_ok", temFiado: false,
    },
    "produtos/p_shop_1": { nome: "Capa Silicone iPhone 15", categoria: "Capas", quantidade: 15, preco: 60, custo: 18, minimo: 3, loja: "1" },
    "catalogo_caixa/1/p_shop_1": { nome: "Capa Silicone iPhone 15", categoria: "Capas", quantidade: 15, preco: 60, loja: "1" },
    "logs/log_shop_1": {
      ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 11:05:00`, usuario: "shopping",
      operadorUid: authShopping.uid, operadorId: "f_5", operadorNome: "Juan", posto: "shopping", loja: "1",
      acao: "Registrou venda no posto", detalhe: "Capa Silicone iPhone 15 · R$ 60,00 · operador Juan",
    },
  }, authShopping, nowMs);
  assert.equal(eng.read(`caixa_turno/1/${diaHoje}/vendas/v_shop_ok`, authShopping).operadorNome, "Juan");

  // Posto Atacado operando com Jota (f_4) da lista cadastrada (sem PIN) -> fiado + recebimento no caixa atômico PERMITIDOS!
  eng.update("", {
    "fiado_movimentos/cli_fiado_01/mov_atac_1": {
      clienteId: "cli_fiado_01", tipo: "pagamento", acao: "Registrou pagamento de fiado", valor: 120, forma: "dinheiro",
      loja: "2", posto: "atacado", operadorUid: authAtacado.uid, criadorUid: authAtacado.uid,
      operadorId: "f_4", operadorNome: "Jota", operadorEmail: authAtacado.token.email,
      operacaoId: "mov_atac_1", ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 11:15:00`,
    },
    "clientes_fiado/cli_fiado_01/historico/mov_atac_1": {
      tipo: "pagamento", peca: "Pagamento", valor: 120, forma: "dinheiro", data: `${brHojeLocal(nowMs)}, 11:15:00`,
      ts: SERVER_TIMESTAMP_SENTINEL, loja: "2", posto: "atacado", operadorUid: authAtacado.uid, criadorUid: authAtacado.uid,
      operadorId: "f_4", operadorNome: "Jota", operacaoId: "mov_atac_1",
    },
    "clientes_fiado/cli_fiado_01/saldoDevedor": 180,
    [`caixa_turno/2/${diaHoje}/fiado_recebimentos/mov_atac_1`]: {
      valor: 120, forma: "dinheiro", loja: "2", posto: "atacado", operadorUid: authAtacado.uid, criadorUid: authAtacado.uid,
      operadorId: "f_4", operadorNome: "Jota", operacaoId: "mov_atac_1", tipo: "recebimento_fiado",
      ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 11:15:00`,
    },
    "logs/log_atac_1": {
      ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 11:15:00`, usuario: "atacado",
      operadorUid: authAtacado.uid, operadorId: "f_4", operadorNome: "Jota", posto: "atacado", loja: "2",
      acao: "Registrou pagamento de fiado", detalhe: "Oficina Sintética Alpha · R$ 120,00 · operador Jota",
    },
  }, authAtacado, nowMs);

  assert.equal(eng.read("clientes_fiado/cli_fiado_01/saldoDevedor", authAtacado), 180);
  const movGravado = eng.read("fiado_movimentos/cli_fiado_01/mov_atac_1", authAtacado);
  assert.equal(movGravado.operadorNome, "Jota");
  assert.equal(movGravado.operadorId, "f_4");
  assert.equal(movGravado.operadorUid, authAtacado.uid);
  assert.equal(movGravado.posto, "atacado");

  // Trilha de auditoria (fiado_movimentos e logs) permanece imutável, mas o fiado da Loja 2 tem permissão total para Atacado e gestão.
  assertDenied(() => eng.write("fiado_movimentos/cli_fiado_01/mov_atac_1", {
    clienteId: "cli_fiado_01", tipo: "pagamento", acao: "alterado", valor: 1, loja: "2", posto: "pessoal",
    operadorUid: authCalvin.uid, criadorUid: authCalvin.uid, operadorNome: "calvin", operadorEmail: authCalvin.token.email, operacaoId: "mov_atac_1",
    ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 11:20:00`,
  }, authCalvin, nowMs), "nem admin pode sobrescrever fiado_movimentos confirmado");
  assert.ok(eng.write("clientes_fiado/cli_fiado_01/historico/mov_atac_1/valor", 100, authAtacado, nowMs), "atacado pode editar lançamento do fiado da Loja 2");
  assert.equal(eng.write("clientes_fiado/cli_fiado_01/historico/mov_atac_1", null, authAtacado, nowMs), null, "atacado pode excluir lançamento do fiado da Loja 2");
  assertDenied(() => eng.write("clientes_fiado/cli_fiado_01", null, authAtacado, nowMs), "conta do cliente no fiado nunca pode ser apagada");
  assertDenied(() => eng.write("clientes_fiado/cli_fiado_01", null, authCalvin, nowMs), "nem admin apaga a conta do cliente no fiado");
  assertDenied(() => eng.write("clientes_fiado/cli_fiado_loja1", { nome: "Cliente Shopping", loja: "1", saldoDevedor: 50 }, authAtacado, nowMs), "atacado não pode criar/editar fiado da Loja 1");
  assertDenied(() => eng.write("logs/log_atac_1", null, authCalvin, nowMs), "nem admin pode apagar log de auditoria");
});

test("Marcelo, Vitoria e Viviane: operacional total nas duas lojas, sem gestão de acessos/sessões/auto-elevação", () => {
  const eng = makeEngine();
  for (const login of ["marcelo", "vitoria", "viviane"]) {
    const auth = authFor(login);
    assert.ok(eng.read("produtos", auth));
    assert.ok(eng.read("vendas", auth));
    assert.ok(eng.read("clientes_fiado", auth));
    assertDenied(() => eng.read("chopp_vendas", auth), `${login} não acessa chopp`);
    assertDenied(() => eng.read("backups_dados/lojas", auth), `${login} não acessa backups`);
    assertDenied(() => eng.read("logs", auth), `${login} não lê logs de davi`);
    assertDenied(() => eng.write(`acesso_controle/usuarios/${auth.uid}/papel`, "admin", auth), `${login} não pode se autoconceder admin`);
    assertDenied(() => eng.write("sessao_controle/revogadoAntesDe", 1, auth), `${login} não pode alterar sessao_controle`);
    assertDenied(() => eng.write("funcionarios/f_hack", { nome: "Hack", tipo: "gerente" }, auth), `${login} não gere funcionários/credenciais`);
  }
});

test("Revogação global de sessões bloqueia tokens já emitidos imediatamente; admin permanece recuperável", () => {
  const nowMs = Date.now();
  const eng = makeEngine(nowMs);
  const authDavi = authFor("davi", Math.floor(nowMs / 1000));
  const authCalvin = authFor("calvin", Math.floor(nowMs / 1000));
  const authLegadoMarcelo = authFor("marcelo", Math.floor(nowMs / 1000) - 30);
  const authLegadoAtacado = authFor("atacado", Math.floor(nowMs / 1000) - 30);

  // Antes da revogação: tokens funcionam
  assert.ok(eng.read("vendas", authLegadoMarcelo));
  assert.ok(eng.read("catalogo_caixa/2", authLegadoAtacado));

  // Admin dispara revogação global
  const cutoff = Math.floor(nowMs / 1000) + 10;
  eng.write("sessao_controle/revogadoAntesDe", cutoff, authDavi, nowMs);

  // Tokens já emitidos antes do cutoff perdem acesso IMEDIATAMENTE (inclusive admin legado!)
  assertDenied(() => eng.read("vendas", authLegadoMarcelo), "token legado marcelo bloqueado imediatamente");
  assertDenied(() => eng.read("catalogo_caixa/2", authLegadoAtacado), "token legado atacado bloqueado imediatamente");
  assertDenied(() => eng.read("vendas", authCalvin), "token antigo de calvin bloqueado até novo login");

  // Novo login com auth_time >= cutoff recupera acesso imediatamente
  const authNovoCalvin = authFor("calvin", cutoff + 1);
  const authNovoDavi = authFor("davi", cutoff + 1);
  assert.ok(eng.read("acesso_controle", authNovoCalvin), "calvin recupera admin após novo login");
  assert.ok(eng.read("acesso_controle", authNovoDavi), "davi recupera admin após novo login");

  // Desativação reversível de legado (atacado) e proteção contra desativar admin davi
  eng.write("sessao_controle/usuarios/uid-atacado-009", { ativo: false }, authNovoDavi, nowMs);
  const authNovoAtacado = authFor("atacado", cutoff + 5);
  assertDenied(() => eng.read("catalogo_caixa/2", authNovoAtacado), "posto legado desativado perde acesso");
  // Reativação reversível preserva UID e restaura acesso
  eng.write("sessao_controle/usuarios/uid-atacado-009", { ativo: true }, authNovoDavi, nowMs);
  assert.ok(eng.read("catalogo_caixa/2", authNovoAtacado), "reativação reversível restaura acesso");

  // Proteção: não permitir desativar admin recuperável davi
  assertDenied(() => eng.write("sessao_controle/usuarios/uid-davi-002", { ativo: false }, authNovoCalvin, nowMs), "davi não pode ser desativado");
});

test("Atomicidade: falha parcial em update multi-path não grava nenhum nó", () => {
  const nowMs = Date.now();
  const diaHoje = isoHojeLocal(nowMs);
  const eng = makeEngine(nowMs);
  const authMarcelo = authFor("marcelo");
  const saldoAntes = eng.read("clientes_fiado/cli_fiado_01/saldoDevedor", authMarcelo);

  // Tenta atualizar saldoDevedor junto com um fiado_movimentos que forja operadorUid de outro usuário -> TUDO falha atomicamente
  assertDenied(() => eng.update("", {
    "clientes_fiado/cli_fiado_01/saldoDevedor": 0,
    "fiado_movimentos/cli_fiado_01/mov_forjado": {
      clienteId: "cli_fiado_01", tipo: "pagamento", acao: "forjado", valor: 300, loja: "2", posto: "pessoal",
      operadorUid: "uid-calvin-001", operadorNome: "calvin", operadorEmail: "calvin@calvincell.app",
      operacaoId: "mov_forjado", ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 12:00:00`,
    },
    [`caixa_turno/2/${diaHoje}/fiado_recebimentos/mov_forjado`]: {
      valor: 300, forma: "dinheiro", loja: "2", posto: "pessoal", operadorUid: authMarcelo.uid, operadorNome: "marcelo",
      operacaoId: "mov_forjado", tipo: "recebimento_fiado", ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 12:00:00`,
    },
  }, authMarcelo, nowMs));

  assert.equal(eng.read("clientes_fiado/cli_fiado_01/saldoDevedor", authMarcelo), saldoAntes, "saldoDevedor intacto após rollback atômico");
  assert.equal(eng.read(`caixa_turno/2/${diaHoje}/fiado_recebimentos/mov_forjado`, authMarcelo), null, "caixa_turno intacto após rollback atômico");
});

test("fiado-status.js: estornos rastreáveis preservam histórico e mantêm cálculo consistente", () => {
  const code = fs.readFileSync(FIADO_STATUS_PATH, "utf8");
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: FIADO_STATUS_PATH });
  const { resumoStatusFiado } = sandbox;
  const DIA = 86400000;
  const AGORA = new Date(2026, 11, 9, 12, 0, 0, 0).getTime();

  const cliente = {
    nome: "Oficina Estorno",
    saldoDevedor: 200,
    historico: {
      op1: { tipo: "divida", peca: "Tela", valor: 200, ts: AGORA - 40 * DIA, operacaoId: "op1" },
      op2: { tipo: "pagamento", peca: "Pagamento", valor: 200, ts: AGORA - 2 * DIA, operacaoId: "op2" },
      est_op2: { tipo: "estorno_pagamento", peca: "Estorno pagamento", valor: 200, ts: AGORA - 1 * DIA, operacaoId: "est_op2", vinculoId: "op2" },
    },
  };
  const st = resumoStatusFiado(cliente, AGORA);
  assert.equal(st.codigo, "sem_pagar");
  assert.equal(st.ultimoPagamento, null);
  assert.equal(st.diasDividaAntiga, 40);
});

test("plano-rotacao-acessos.mjs: modo planejar preserva UIDs, ignora contas técnicas/chopp e vincula Laryssa ao Atacado (Loja 2)", () => {
  const plano = montarPlanoRotacao({
    contasAuthExistentes: [
      { uid: "uid-existente-jota", email: "jota@calvincell.app" },
      { uid: "uid-chopp-1", email: "chopp@calvincell.app" },
      { uid: "uid-nfce-externo", email: "svc-nfce@outro.iam" },
    ],
  });
  assert.equal(plano.modo, "PLAN_ONLY_DRY_RUN");
  assert.equal(plano.acoesContas.length, 10);
  const jota = plano.acoesContas.find((c) => c.login === "jota");
  assert.equal(jota.uidPreservado, "uid-existente-jota");
  assert.deepEqual(jota.lojas, { "1": true });
  const juan = plano.acoesContas.find((c) => c.login === "juan");
  assert.deepEqual(juan.lojas, { "1": true });
  const laryssa = plano.acoesContas.find((c) => c.login === "laryssa");
  assert.deepEqual(laryssa.lojas, { "2": true });
  assert.equal(plano.contasIgnoradasIntactas.length, 2);
  assert.ok(!JSON.stringify(plano).includes("102030"), "nenhuma senha em texto claro no plano");
});

test("a validação do catálogo recusa a baixa parcial e desfaz o lote inteiro", async () => {
  const { eng, auth, lotes } = await vender("marcelo", "1");
  const antes = makeEngine();
  delete antes.data.catalogo_caixa["1"].p_shop_1;
  const original = structuredClone(antes.data);
  const lote = structuredClone(lotes[0]);
  const caminho = "catalogo_caixa/1/p_shop_1";
  lote[caminho + "/quantidade"] = lote[caminho].quantidade;
  delete lote[caminho];
  assert.throws(() => antes.update("", lote, auth), /validate rule denied at .*catalogo_caixa/);
  assert.deepEqual(antes.data, original);
  assert.ok(eng.data.catalogo_caixa["1"].p_shop_1);
});

test("postos e pessoais usam o turno e respeitam os limites da loja", async () => {
  for (const [login, loja] of Object.entries(limitados)) {
    const posto = ["atacado", "shopping"].includes(login);
    const { a, eng, auth, lotes } = await vender(login, loja, "dinheiro", posto);
    assert.equal(a.podeEditarEstoque(), posto);
    assert.equal(a.podeVerCustosMargem(), false);
    assert.equal(a.podeRetiradaDespesa(), posto);
    assert.equal(a.podeFiadoDireto(), login === "atacado");
    assert.equal(a.podeEntregas(), login === "atacado");
    assert.ok(a.podeUsarAssistentePecas());
    for (const aba of ["consertos", "pedidos", "devolucoes", "caixa"]) assert.ok(a.podeAbaModulo(aba));
    for (const aba of ["painel", "relatorios", "backup", "funcionarios"]) assert.ok(!a.podeAbaModulo(aba));
    assert.ok(!a.podeReabrirCaixa() && !a.podeCancelarVenda() && !a.podeVerHistoricoFechamentos());
    assertDenied(() => eng.read("produtos", auth));
    const venda = Object.values(lotes[0])[0];
    const alvo = "caixa_turno/" + loja + "/" + a.diaIsoHoje() + "/vendas/negada";
    if (login !== "atacado") {
      assertDenied(() => eng.write(alvo, { ...venda, entregaId: "e" }, auth));
      assertDenied(() => eng.write(alvo, { ...venda, pagamentos: [{ tipo: "fiado", valor: 10 }] }, auth));
    }
    if (!posto) assertDenied(() => eng.write(alvo, { ...venda, itens: [{ ...venda.itens[0], preco: 1 }] }, auth));
    const outra = loja === "1" ? "2" : "1";
    for (const path of ["pedidos", "consertos", "devolucoes", "despesas", "entregas"]) {
      assertDenied(() => eng.read(path, auth));
      assertDenied(() => eng.write(path + "/outra", { loja: outra }, auth));
    }
  }
});

test("venda com fiado e entrega grava dívida, turno, entrega e estoque no mesmo lote", async () => {
  for (const login of [...completos, "atacado"]) {
    const { eng, lotes } = await vender(login, "2", "fiado", true, {
      frete: 10, forma: "fiado", cliente: "Teste", endereco: "Rua A", entregador: "Moto",
    });
    assert.equal(eng.data.clientes_fiado.cli_fiado_01.saldoDevedor, 530);
    assert.ok(Object.keys(lotes[0]).some(k => k.startsWith("entregas/")));
    assert.ok(Object.keys(lotes[0]).some(k => k.startsWith("fiado_movimentos/")));
  }
  for (const tipo of ["credito", "misto", "dinheiro"]) await vender("davi", "1", tipo);
});

test("vale, fiado e cancelamento preservam estoque, crédito e histórico", async () => {
  for (const tipo of ["vale", "fiado", "misto"]) {
    const { ctx, eng, lotes, a, avisos } = await vender("calvin", "2", tipo);
    const id = Object.keys(lotes[0]).find(k => k.startsWith("vendas/")).split("/")[1];
    if (tipo === "vale") assert.equal(eng.data.clientes_fiado.cli_fiado_01.vale, 280);
    Object.assign(ctx, {
      cacheVendas: eng.data.vendas, cacheFiado: eng.data.clientes_fiado, cacheProdutos: eng.data.produtos,
      devolucoesPendentes: {}, ativa: () => true, pagamentosDe: v => v.pagamentos, confirmar: async () => true,
      esc: String, id,
    });
    await vm.runInContext(inline("desfazerVenda") + "\ndesfazerVenda(id)", ctx);
    assert.equal(eng.data.vendas[id].status, "cancelada", avisos.join(" "));
    assert.equal(eng.data.caixa_turno["2"][a.diaIsoHoje()].vendas[id].status, "cancelada");
    assert.equal(eng.data.produtos.p_atac_1.quantidade, 8);
    assert.equal(eng.data.catalogo_caixa["2"].p_atac_1.quantidade, 8);
    assert.equal(eng.data.clientes_fiado.cli_fiado_01.saldoDevedor, 300);
    if (tipo === "vale") assert.equal(eng.data.clientes_fiado.cli_fiado_01.vale, 500);
    await vm.runInContext("desfazerVenda(id)", ctx);
    assert.equal(eng.data.produtos.p_atac_1.quantidade, 8);
  }
});

test("abertura, fechamento e reabertura com ponteiro ausente ou antigo nos dez logins", async () => {
  for (const login of [...completos, ...Object.keys(limitados)]) {
    const loja = limitados[login] || "1";
    const { ctx, eng, a, avisos } = await ambiente(login, loja);
    const dia = a.diaIsoHoje();
    delete eng.data.caixa_turno[loja][dia];
    delete eng.data.caixa_turno_ativo[loja];
    const hoje = brHojeLocal(Date.now());
    const resumo = { hoje, totalVendas: 0, porTipo: { dinheiro: 0 }, devolvido: 0, despesasTotal: 0,
      freteRecebido: 0, freteRepassado: 0, fiadoRecebido: 0, fiadoDinheiro: 0,
      despesas: [], trocoInicial: 10, esperado: 10, qtdVendas: 0 };
    Object.assign(ctx, {
      document: { getElementById: () => ({ value: "10" }) }, movimentosDoDia: () => [], travar: () => false,
      hojeStr: () => hoje, dataNaHora: () => hoje + ", 09:00:00", CAIXA_ABRE_H: 9, CAIXA_FECHA_H: 18,
      abrirDialogo: async () => ({ operadorId: "f_4" }), cacheFuncionarios: eng.data.funcionarios,
      logAcao() {}, brl: String, esc: String, hhmm: String, confirmar: async () => true, arred: Number,
      estadoCaixa: () => ({ estado: "aberto", abertoEm: 1 }), temPendenciasLoja: () => false,
      dadosDoDia: () => resumo, renderFechamento() {}, enviarFechamentoCalvin() {},
    });
    await vm.runInContext(inline("abrirCaixa") + "\nabrirCaixa()", ctx);
    assert.equal(eng.data.caixa_turno_ativo[loja]?.dia, dia, login + avisos);
    assert.equal(eng.data.caixa_turno[loja][dia]?.abertura.valor, 10, login + avisos);
    assert.ok(await vm.runInContext(inline("fecharCaixa") + "\nfecharCaixa()", ctx), login + avisos);
    assert.ok(eng.data.caixa_turno[loja][dia].fechamentos);
    ctx.estadoCaixa = () => ({ estado: "fechado", quando: Date.now() });
    await vm.runInContext(inline("reabrirCaixa") + "\nreabrirCaixa()", ctx);
    assert.equal(!!eng.data.caixa_turno[loja][dia].reaberturas, a.ehFullOp());
    assert.equal(a.operadorPostoAtual(), null);
    delete eng.data.caixa_turno[loja][dia];
    eng.data.caixa_turno_ativo[loja].dia = isoHojeLocal(Date.now() - 86400000);
    await a.garantirTurnoAtivo(ctx.db, loja, dia);
    assert.equal(eng.data.caixa_turno_ativo[loja].dia, dia);
    await assert.rejects(a.garantirTurnoAtivo(ctx.db, loja, "2020-01-01"), /posterior/);
  }
});

test("recebimento e estorno reais, sem sobrescrever saldo concorrente", async () => {
  for (const login of [...completos, "atacado"]) {
    const { ctx, eng, auth, a } = await ambiente(login, "2");
    const clienteId = "cli_fiado_01";
    const operador = { uid: auth.uid, nome: "Jota", operadorId: "f_4" };
    const lancar = (tipo, id, clienteAtual, vinculoId) => a.executarMovimentoFiadoAtomico({
      dbRef: ctx.db, clienteId, clienteAtual, operador, tipo, operacaoId: id, vinculoId,
      posto: a.postoAtual(), valor: 30, forma: "pix",
    });
    const cli = eng.data.clientes_fiado[clienteId];
    await lancar("pagamento", "pag", cli);
    assert.equal(eng.data.clientes_fiado[clienteId].saldoDevedor, 270);
    await assert.rejects(lancar("pagamento", "desatualizado", cli), /PERMISSION_DENIED/);
    await lancar("estorno_pagamento", "est", eng.data.clientes_fiado[clienteId], "pag");
    assert.equal(eng.data.clientes_fiado[clienteId].saldoDevedor, 300);
    assert.equal(eng.data.caixa_turno["2"][a.diaIsoHoje()].fiado_recebimentos.est.valor, -30);
  }
});

test("pedidos, OS, despesas, cadastro e reposição com as funções da página", async () => {
  for (const login of [...completos, ...Object.keys(limitados)]) {
    const loja = limitados[login] || "2";
    const { ctx, eng, a, auth, avisos } = await ambiente(login, loja);
    let escolhas = 0;
    const campos = {
      lojaProduto: loja, subcategoriaProduto: "Conector", linhaProduto: "Teste",
      nomeProduto: "Peça de teste", quantidadeProduto: "4", precoProduto: "50", custoProduto: "18",
      osPedido: "", despesaFuncionario: "f_4", tecnicoOS: "pendente",
    };
    Object.assign(ctx, {
      document: { getElementById: id => ({ value: campos[id] ?? "1", options: [{ text: "Técnico" }], selectedIndex: 0 }) },
      abrirDialogo: async () => { escolhas++; return { operadorId: "f_4" }; },
      cacheFuncionarios: eng.data.funcionarios, cacheProdutos: {}, cacheConsertos: {},
      confirmar: async () => false, travar: () => false, logAcao() {}, inteiroDe: Number, brl: String,
      formatarNome: String, esc: String, podeVer: a.podeVerLoja, produtosDaLoja: () => [], lojaDoProduto: p => p.loja,
      caixaFechadoAviso: () => false, gravarComFila: (p, v) => eng.write(p, v, auth),
      sincronizarChipsOS() {}, sincronizarChipsAcessoriosOS() {},
    });
    vm.runInContext(["camposAcao", "comOperador", "formatarCpfTexto", "formatarTelefoneTexto", "anoDeOS", "baseSequencialOSNoAno", "gerarProximoNumeroOS", "criarOS", "criarPedido", "adicionarProduto",
      "adicionarDespesa", "transacaoEstoque", "sincronizarCatalogoCaixaProduto"].map(inline).join("\n"), ctx);
    await ctx.criarOS();
    await ctx.criarPedido();
    assert.equal(Object.values(eng.data.consertos)[0]?.loja, loja, login + avisos);
    assert.equal(Object.values(eng.data.pedidos)[0]?.loja, loja, login + avisos);
    assert.equal(escolhas, a.ehPosto() ? 2 : 0);
    assert.equal(a.operadorPostoAtual(), null);
    if (a.podeRetiradaDespesa()) {
      await ctx.adicionarDespesa();
      assert.ok(Object.values(eng.data.despesas).some(d => d.funcionarioId === "f_4" && d.loja === loja), login + avisos);
    }
    assert.equal(await ctx.adicionarProduto(), a.podeEditarEstoque(), login + avisos);
    if (a.podeEditarEstoque()) {
      const id = Object.keys(eng.data.produtos).find(k => eng.data.produtos[k].nome === campos.nomeProduto);
      const publico = eng.data.catalogo_caixa[loja][id];
      assert.equal(publico.linha, "Teste");
      assert.equal(publico.custo, undefined);
      ctx.cacheProdutos[id] = publico;
      delete eng.data.catalogo_caixa[loja][id];
      assert.ok(await ctx.transacaoEstoque(id, 2), login + avisos);
      assert.equal(eng.data.catalogo_caixa[loja][id].quantidade, 6);
      if (a.ehPosto()) {
        assertDenied(() => eng.write("produtos/" + id + "/custo", 99, auth));
        assertDenied(() => eng.write("catalogo_caixa/" + loja + "/" + id, null, auth));
      }
    }
    if (a.ehAdmin()) {
      eng.write("funcionarios/novo", { nome: "Novo", tipo: "tecnico" }, auth);
      assert.ok(a.podeFazerBackup());
      eng.write("backups_dados/lojas/teste", { teste: true }, auth);
      assert.ok(eng.read("backups_dados/lojas/teste", auth).teste);
    }
  }
});

test("devolução e troca repõem o catálogo ausente e não repetem a baixa", async () => {
  for (const login of ["davi", "marcelo", "shopping"]) {
    const { ctx, eng, a, auth } = await ambiente(login, "1");
    const reg = { loja: "1", produtoId: "p_shop_1", produto: "Capa", quantidade: 1,
      data: brHojeLocal(Date.now()), tipo: "troca", voltouEstoque: true, novoProdutoId: "p_shop_2",
      novoQtd: 2, status: "pendente", valor: 0 };
    eng.write("devolucoes/d1", reg, auth);
    Object.assign(ctx, { cacheProdutos: eng.data.produtos, processandoDevolucoes: new Set(),
      podeAba: a.podeAbaModulo, lojaDoProduto: p => p.loja, devolucoesPendentes: { d1: reg }, cacheDevolucoes: {} });
    delete eng.data.catalogo_caixa["1"].p_shop_1;
    vm.runInContext(inline("concluirDevolucaoPendente"), ctx);
    assert.ok(await ctx.concluirDevolucaoPendente("d1", reg));
    assert.equal(eng.data.devolucoes.d1.status, "concluida");
    assert.equal(eng.data.catalogo_caixa["1"].p_shop_1.quantidade, 13);
    assert.equal(eng.data.catalogo_caixa["1"].p_shop_2.quantidade, 18);
    assert.ok(eng.data.produtos.p_shop_1.devolucoesAplicadas.d1);
    await assert.rejects(ctx.concluirDevolucaoPendente("d1", reg), /PERMISSION_DENIED/);
    assert.equal(eng.data.produtos.p_shop_1.quantidade, 13);
  }
});

test("consultas dos listeners por loja, sem leitura irrestrita", () => {
  // O motor local não injeta query. Vinculamos apenas as duas variáveis de consulta.
  for (const [login, loja] of Object.entries(limitados)) {
    for (const filtro of ["1", "2"]) {
      const rules = structuredClone(rulesJson);
      for (const caminho of ["clientes_fiado", "consertos", "pedidos", "despesas", "entregas", "devolucoes"]) {
        const regra = rules.rules[caminho];
        regra[".read"] = regra[".read"].replaceAll("query.orderByChild", "'loja'").replaceAll("query.equalTo", "'" + filtro + "'");
        const eng = new RtdbRulesEngine(rules, buildSyntheticSeed());
        const pode = filtro === loja && (["consertos", "pedidos", "devolucoes"].includes(caminho)
          || login === "atacado" || (login === "shopping" && caminho === "despesas"));
        const ler = () => eng.read(caminho, authFor(login));
        if (pode) assert.doesNotThrow(ler);
        else assertDenied(ler);
      }
    }
  }
});

test("saldo alterado recusa a venda inteira e abertura de hoje recupera o ponteiro", async () => {
  const { lotes, auth } = await vender("atacado", "2", "fiado");
  const eng = makeEngine();
  eng.data.produtos.p_atac_1.quantidade--;
  const antes = structuredClone(eng.data);
  assertDenied(() => eng.update("", lotes[0], auth));
  assert.deepEqual(eng.data, antes);
  const env = await ambiente("juan", "1");
  const dia = env.a.diaIsoHoje();
  env.eng.data.caixa_turno["1"][dia].abertura.ts = Date.now();
  delete env.eng.data.caixa_turno_ativo["1"];
  await env.a.garantirTurnoAtivo(env.ctx.db, "1", dia);
  assert.equal(env.eng.data.caixa_turno_ativo["1"].dia, dia);
});

test("cadastro e edição de fiado, entrega avulsa e auditoria no Atacado e gestão", async () => {
  for (const login of [...completos, "atacado"]) {
    const { ctx, a, eng, avisos } = await ambiente(login, "2");
    const antes = Object.keys(eng.data.clientes_fiado);
    const inputs = { nomeCliente: "Oficina", valorFiado: "75", clienteEntrega: "Cliente", dataEntrega: "", valorEntrega: "20" };
    Object.assign(ctx, {
      document: { getElementById: id => ({ value: inputs[id] ?? "Teste", dataset: {}, focus() {} }) },
      cacheFuncionarios: eng.data.funcionarios, cacheFiado: eng.data.clientes_fiado,
      conexaoOk: async () => true, clienteParecido: () => [],
      produtoPorNome: () => ({ id: "p_atac_1", p: eng.data.produtos.p_atac_1 }),
      erroEstoqueFiado: () =>  "", qtdCampo: () => 1, isoDia: () => a.diaIsoHoje(),
      motoristaEscolhido: () => ({ entregador: "Moto", entregadorId: "f_4" }),
      abrirDialogo: async () => ({ operadorId: "f_4", nome: "Oficina Nova", telefone: "123", endereco: "Centro" }),
      travar: () => false, brl: String, aoMudarPecaFiado() {}, alternarNovoFiado() {}, pecaTxt: () => "Peça",
      gravarLog: async (k, log) => { await ctx.db.ref("logs/" + k).set(log); return true; },
    });
    vm.runInContext(["comOperador", "logAcao", "adicionarClienteFiado", "editarClienteFiado", "criarEntrega"].map(inline).join("\n"), ctx);
    await ctx.adicionarClienteFiado();
    const id = Object.keys(eng.data.clientes_fiado).find(k => !antes.includes(k));
    assert.ok(id, login + avisos);
    assert.equal(eng.data.produtos.p_atac_1.quantidade, 7);
    assert.equal(eng.data.catalogo_caixa["2"].p_atac_1.quantidade, 7);
    ctx.cacheFiado = eng.data.clientes_fiado;
    await ctx.editarClienteFiado(id);
    assert.equal(eng.data.clientes_fiado[id].nome, "Oficina Nova", login + avisos);
    assert.equal(eng.data.clientes_fiado[id].saldoDevedor, 75);
    assert.equal(Object.keys(eng.data.fiado_movimentos[id]).length, 1);
    await ctx.criarEntrega();
    assert.ok(Object.values(eng.data.entregas).some(e => e.taxa === 20 && e.cliente === "Cliente"), login + avisos);
    assert.equal(a.operadorPostoAtual(), null);
    assert.ok(Object.values(eng.data.logs).some(log => log.acao === "Editou cliente do fiado"));
  }
});

test("turno filtrado não libera venda fiada ou recebimento a pessoais e Shopping", async () => {
  for (const login of ["juan", "jota", "laryssa", "shopping"]) {
    const loja = limitados[login];
    const { eng, a, auth } = await ambiente(login, loja);
    const dia = a.diaIsoHoje();
    const base = "caixa_turno/" + loja + "/" + dia;
    const turno = eng.data.caixa_turno[loja][dia];
    turno.vendas = { credito: { tipo: "misto", temFiado: true }, pix: { tipo: "pix", temFiado: false } };
    assertDenied(() => eng.read(base, auth));
    assertDenied(() => eng.read(base + "/vendas", auth));
    assertDenied(() => eng.read(base + "/vendas/credito", auth));
    assertDenied(() => eng.read(base + "/fiado_recebimentos", auth));
    assert.equal(eng.read(base + "/vendas/pix", auth).tipo, "pix");
  }
});

test("Atacado tem permissão total no fiado (editar, excluir e vale no caixa) sempre selecionando o funcionário", async () => {
  // 1. Venda com Vale no caixa do Atacado funciona e desconta o vale do cliente
  const resVale = await vender("atacado", "2", "vale");
  assert.equal(resVale.eng.data.clientes_fiado.cli_fiado_01.vale, 280, "vale descontado no caixa do Atacado");

  // 2. Editar e excluir lançamentos no histórico do fiado exigem escolha do funcionário e atualizam o saldo
  const { ctx, a, eng, avisos } = await ambiente("atacado", "2");
  eng.data.clientes_fiado.cli_fiado_01.historico = {
    op_1: { tipo: "divida", peca: "Tela A10", valor: 300, data: "15/12/2026, 09:00:00", ts: 1700000001000, anterior: 0 },
  };
  let pedidosOperador = 0;
  let confirmacoesExclusao = 0;
  Object.assign(ctx, {
    cacheFiado: eng.data.clientes_fiado,
    cacheVendas: {},
    cacheFuncionarios: eng.data.funcionarios,
    histDe: c => Array.isArray(c.historico) ? c.historico : Object.values(c.historico || {}),
    valesHistDe: c => Array.isArray(c.valesHist) ? c.valesHist : Object.values(c.valesHist || {}),
    valeDe: c => Number(c.vale || 0),
    arred: n => Math.round((Number(n) || 0) * 100) / 100,
    caixaFechadoAviso: () => false,
    podeAba: () => true,
    pecaTxt: h => h.peca || "Peça",
    brl: String,
    esc: String,
    gravarLog: async (k, log) => { await ctx.db.ref("logs/" + k).set(log); return true; },
    confirmar: async () => { confirmacoesExclusao++; return true; },
    abrirDialogo: async opts => {
      if (opts.titulo === "Quem está fazendo esta ação?") {
        pedidosOperador++;
        return { operadorId: "f_4" };
      }
      return { peca: "Tela A10 Original", valor: 250 };
    },
  });
  vm.runInContext(["comOperador", "logAcao", "alterarLancamentoFiado", "editarLancamentoFiado", "excluirLancamentoFiado"].map(inline).join("\n"), ctx);

  await ctx.editarLancamentoFiado("cli_fiado_01", 0);
  assert.equal(pedidosOperador, 1, "pediu funcionário para editar lançamento");
  assert.equal(eng.data.clientes_fiado.cli_fiado_01.saldoDevedor, 250, "saldo recalculado após edição: " + avisos);
  assert.equal(eng.data.clientes_fiado.cli_fiado_01.atualizadoPorNome, "Jota");
  assert.equal(a.operadorPostoAtual(), null, "operador limpo após edição");

  ctx.cacheFiado = eng.data.clientes_fiado;
  await ctx.excluirLancamentoFiado("cli_fiado_01", 0);
  assert.equal(pedidosOperador, 2, "pediu funcionário para excluir lançamento");
  assert.equal(confirmacoesExclusao, 2, "exigiu double check (2 confirmações) antes de excluir lançamento");
  assert.equal(eng.data.clientes_fiado.cli_fiado_01.saldoDevedor, 0, "saldo zerado após excluir única compra: " + avisos);
  assert.equal(eng.data.clientes_fiado.cli_fiado_01.atualizadoPorNome, "Jota");
  assert.equal(a.operadorPostoAtual(), null, "operador limpo após exclusão");
  assert.ok(Object.values(eng.data.logs).some(l => l.acao === "Editou lançamento do fiado" && l.operadorNome === "Jota"));
  assert.ok(Object.values(eng.data.logs).some(l => l.acao === "Excluiu lançamento do fiado" && l.operadorNome === "Jota"));
});

test("OS: numeração sequencial por ano (2026-NNN / 2027-001), CPF formatado opcional, sem moradia e WhatsApp sem número da OS", async () => {
  const { ctx, eng } = await ambiente("atacado", "2");
  eng.data.consertos = {
    "1770000001000": { numeroOS: "OS-111111", loja: "2", data: "10/02/2026, 10:00:00", nome: "Antigo 1" },
    "1770000002000": { numeroOS: "OS-222222", loja: "2", data: "15/03/2026, 11:00:00", nome: "Antigo 2" },
  };
  let urlWhats = "";
  Object.assign(ctx, {
    cacheConsertos: eng.data.consertos,
    window: { open: url => { urlWhats = url; } },
    logAcao: () => {},
  });
  vm.runInContext(["formatarCpfTexto", "formatarTelefoneTexto", "anoDeOS", "baseSequencialOSNoAno", "gerarProximoNumeroOS", "telWhats", "avisarProntoOS"].map(inline).join("\n"), ctx);

  assert.equal(ctx.formatarCpfTexto("12345678901"), "123.456.789-01");
  assert.equal(ctx.formatarTelefoneTexto("21999998888"), "(21) 99999-8888");
  assert.equal(await ctx.gerarProximoNumeroOS(2026), "2026-003");
  assert.equal(await ctx.gerarProximoNumeroOS(2026), "2026-004");
  assert.equal(await ctx.gerarProximoNumeroOS(2027), "2027-001");
  assert.equal(await ctx.gerarProximoNumeroOS(2027), "2027-002");

  eng.data.consertos["os_pronta"] = {
    numeroOS: "2026-004", nome: "Maria", telefone: "(21) 99999-8888", marca: "Apple", modelo: "iPhone 13", status: "pronto",
  };
  ctx.cacheConsertos = eng.data.consertos;
  ctx.avisarProntoOS("os_pronta");
  const textoDecodificado = decodeURIComponent(urlWhats.split("text=")[1] || "");
  assert.ok(urlWhats.startsWith("https://wa.me/5521999998888?text="), "link wa.me válido");
  assert.ok(textoDecodificado.includes("pronto para retirada"), "mensagem informa que está pronto");
  assert.ok(!textoDecodificado.includes("2026-004") && !textoDecodificado.includes("OS"), "mensagem não exibe número da OS");

  // Valida impressão de 1 OS (meia folha) e 2 OS juntas (100% da folha A4)
  const areaFake = { id: "areaImpressao", innerHTML: "" };
  let printChamado = 0;
  Object.assign(ctx, {
    LOJA_OS_IMPRESSA: "Cal Cell",
    MARCA_OS: "<svg></svg>",
    GARANTIA_OS: "<div>Garantia</div>",
    LOGO_OS: () => "<div>CAL CELL</div>",
    esc: s => String(s ?? ""),
    brl: n => "R$ " + Number(n || 0).toFixed(2),
    setTimeout: fn => fn(),
    window: { open: url => { urlWhats = url; }, print: () => { printChamado++; } },
    document: {
      getElementById: id => (id === "areaImpressao" ? areaFake : null),
      querySelectorAll: () => [],
    },
    osSelecionadasImpressao: [],
  });
  vm.runInContext(["montarFolhaOS", "imprimirOS", "imprimirDuasOS"].map(inline).join("\n"), ctx);

  eng.data.consertos["os_segunda"] = {
    numeroOS: "2026-005", nome: "Carlos", telefone: "(21) 98888-7777", marca: "Samsung", modelo: "A54", defeito: "Bateria", data: "15/12/2026, 11:00:00",
  };
  ctx.imprimirOS("os_pronta");
  assert.equal((areaFake.innerHTML.match(/class="io-folha/g) || []).length, 1, "impressão simples gera 1 meia folha");
  ctx.imprimirDuasOS(["os_pronta", "os_segunda"]);
  assert.equal((areaFake.innerHTML.match(/class="io-folha/g) || []).length, 2, "impressão dupla gera 2 OS na mesma folha A4");
  assert.ok(areaFake.innerHTML.includes("io-segunda") && areaFake.innerHTML.includes("Maria") && areaFake.innerHTML.includes("Carlos"), "ambas as OS aparecem na folha A4 completa");
  assert.equal(printChamado, 2);
});
