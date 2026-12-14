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
  assert.ok(eng.read(`caixa_turno/1/${diaHoje}`, authJota));
  assertDenied(() => eng.read("catalogo_caixa/2", authJota), "jota não lê loja 2");
  assertDenied(() => eng.read(`caixa_turno/2/${diaHoje}`, authJota), "jota não lê turno loja 2");

  const catJuan = eng.read("catalogo_caixa/1", authJuan);
  assert.ok(catJuan.p_shop_1 && catJuan.p_shop_1.custo === undefined);
  assert.ok(eng.read(`caixa_turno/1/${diaHoje}`, authJuan));
  assertDenied(() => eng.read("catalogo_caixa/2", authJuan), "juan não lê loja 2");
  assertDenied(() => eng.read(`caixa_turno/2/${diaHoje}`, authJuan), "juan não lê turno loja 2");

  const catLaryssa = eng.read("catalogo_caixa/2", authLaryssa);
  assert.ok(catLaryssa.p_atac_1 && catLaryssa.p_atac_1.custo === undefined);
  assert.ok(eng.read(`caixa_turno/2/${diaHoje}`, authLaryssa));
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
  assert.ok(eng.read("produtos", authShopping).p_shop_1);
  assertDenied(() => eng.read("clientes_fiado", authShopping), "shopping não lê fiado (não existe no setor)");
  assertDenied(() => eng.read("entregas", authShopping), "shopping não lê entregas (não existe no setor)");
  assert.ok(eng.read("clientes_fiado", authAtacado).cli_fiado_01);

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
      operadorId: "f_5", operadorNome: "Juan", posto: "shopping", operacaoId: "op_shop_ok",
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

  // Histórico confirmado é IMUTÁVEL: nem posto nem admin pode sobrescrever ou apagar!
  assertDenied(() => eng.write("fiado_movimentos/cli_fiado_01/mov_atac_1", {
    clienteId: "cli_fiado_01", tipo: "pagamento", acao: "alterado", valor: 1, loja: "2", posto: "pessoal",
    operadorUid: authCalvin.uid, criadorUid: authCalvin.uid, operadorNome: "calvin", operadorEmail: authCalvin.token.email, operacaoId: "mov_atac_1",
    ts: SERVER_TIMESTAMP_SENTINEL, data: `${brHojeLocal(nowMs)}, 11:20:00`,
  }, authCalvin, nowMs), "nem admin pode sobrescrever fiado_movimentos confirmado");
  assertDenied(() => eng.write("clientes_fiado/cli_fiado_01/historico/mov_atac_1", null, authCalvin, nowMs), "nem admin pode apagar lançamento do histórico");
  assertDenied(() => eng.write("clientes_fiado/cli_fiado_01", null, authAtacado, nowMs), "posto não pode apagar cliente de fiado");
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
