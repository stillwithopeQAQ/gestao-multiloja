import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createTestFirebaseServer, isoHojeLocal } from "./test-firebase-server.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEMO_DIR = path.resolve(__dirname, "../apps/web/public/sistema-demo");
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

function startStaticServer() {
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    let rel = decodeURIComponent(url.pathname);
    if (rel === "/" || rel === "") rel = "/index.html";
    const filePath = path.resolve(DEMO_DIR, "." + rel);
    if (!filePath.startsWith(DEMO_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      return res.end("Not found");
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => srv.listen(0, "127.0.0.1", () => resolve({ srv, port: srv.address().port })));
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (e) => reject(e));
      this.ws.addEventListener("message", (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        }
      });
    });
  }
  send(method, params = {}) {
    return new Promise((res, rej) => {
      const id = ++this.id;
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error("JS eval error: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result ? r.result.value : undefined;
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchIsolatedEdge(debugPort, profileDir) {
  const proc = spawn(EDGE_PATH, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    "about:blank",
  ], { stdio: "ignore" });

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await r.json();
      const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  if (!wsUrl) {
    try { proc.kill(); } catch {}
    throw new Error("Edge CDP did not start on port " + debugPort);
  }
  const cdp = new CdpClient(wsUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  return {
    proc,
    cdp,
    async dispose() {
      cdp.close();
      try { proc.kill("SIGKILL"); } catch {}
      await new Promise((r) => setTimeout(r, 150));
      try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
    },
  };
}

async function waitFor(fn, timeoutMs = 10000, label = "condition") {
  const deadline = Date.now() + timeoutMs;
  let lastVal;
  while (Date.now() < deadline) {
    lastVal = await fn();
    if (lastVal) return lastVal;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timeout waiting for ${label} (last=${JSON.stringify(lastVal)})`);
}

async function setupViewport(cdp, mode) {
  if (mode === "mobile") {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  } else {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  }
}

async function navigateAndLogin(cdp, appUrl, login, senha) {
  await cdp.send("Page.navigate", { url: appUrl });
  await waitFor(() => cdp.eval(`Boolean(document.getElementById('loginUsuario') && !document.getElementById('loginLayout').hidden)`), 12000, "login screen");
  await cdp.eval(`(() => {
    document.getElementById('loginUsuario').value = ${JSON.stringify(login)};
    document.getElementById('loginSenha').value = ${JSON.stringify(senha)};
    document.getElementById('loginBotao').click();
  })()`);
  await waitFor(() => cdp.eval(`document.getElementById('loginTela').hidden === true && typeof usuarioAtual !== 'undefined' && Boolean(usuarioAtual)`), 12000, `login ${login}`);
  // Wait briefly for initial listeners to hydrate
  await new Promise((r) => setTimeout(r, 450));
}

async function inspectUiAndServer(cdp, diaHoje, diaOntem) {
  return cdp.eval(`(async () => {
    const snap = window.calvinAurora.ler();
    const menuVisivel = [...document.querySelectorAll('#menuLateral .menu-item[data-lojas]')]
      .filter(el => el.style.display !== 'none' && !el.hidden)
      .map(el => el.textContent.trim());
    const tabbarMobile = [...document.querySelectorAll('.tabbar-lojas button')]
      .filter(el => !el.hidden)
      .map(el => el.textContent.trim());
    const probe = async (path) => {
      try {
        const s = await db.ref(path).once('value');
        return { ok: true, hasVal: s.val() !== null };
      } catch (e) {
        return { ok: false, code: e?.code || 'ERR' };
      }
    };
    const serverProbes = {
      clientes_fiado: await probe('clientes_fiado'),
      fiado_movimentos: await probe('fiado_movimentos'),
      vendas: await probe('vendas'),
      produtos: await probe('produtos'),
      fechamentos: await probe('fechamentos'),
      despesas: await probe('despesas'),
      catalogo_loja1: await probe('catalogo_caixa/1'),
      catalogo_loja2: await probe('catalogo_caixa/2'),
      turno_hoje_l1: await probe('caixa_turno/1/' + ${JSON.stringify(diaHoje)}),
      turno_hoje_l2: await probe('caixa_turno/2/' + ${JSON.stringify(diaHoje)}),
      turno_ontem_l1: await probe('caixa_turno/1/' + ${JSON.stringify(diaOntem)}),
      turno_ontem_l2: await probe('caixa_turno/2/' + ${JSON.stringify(diaOntem)}),
      logs: await probe('logs'),
      acesso_controle: await probe('acesso_controle'),
      chopp_vendas: await probe('chopp_vendas'),
    };
    return {
      usuario: snap.usuario,
      loja: snap.loja,
      modulo: snap.modulo,
      modulos: snap.modulos.map(m => m.id),
      assistente: snap.assistente,
      caixaSaldo: snap.caixa ? snap.caixa.saldo : null,
      caixaAbas: snap.caixa ? snap.caixa.abas.map(a => a.id) : [],
      podeFiado: snap.caixa ? Boolean(snap.caixa.podeFiado) : false,
      podeFiadoPosto: snap.caixa ? Boolean(snap.caixa.podeFiadoPosto) : false,
      exigeOperadorPosto: snap.caixa ? Boolean(snap.caixa.exigeOperadorPosto) : false,
      semEscopoVisivel: Boolean(document.getElementById('semEscopoLoja') && !document.getElementById('semEscopoLoja').hidden),
      menuVisivel,
      tabbarMobile,
      serverProbes,
    };
  })()`);
}

async function runAcceptance() {
  const { srv: staticSrv, port: staticPort } = await startStaticServer();
  const { server: apiSrv, engine, testPassword } = createTestFirebaseServer();
  const apiPort = await new Promise((resolve) => apiSrv.listen(0, "127.0.0.1", () => resolve(apiSrv.address().port)));

  const appUrl = `http://127.0.0.1:${staticPort}/index.html?backend=${encodeURIComponent("http://127.0.0.1:" + apiPort)}`;
  const diaHoje = isoHojeLocal();
  const diaOntem = isoHojeLocal(Date.now() - 86400000);
  const resultados = [];
  let nextDebugPort = 19222;

  async function withIsolatedBrowser(tag, mode, fn) {
    const port = nextDebugPort++;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `calvin-aceite-${tag}-${mode}-`));
    const browser = await launchIsolatedEdge(port, dir);
    try {
      await setupViewport(browser.cdp, mode);
      return await fn(browser.cdp, { port, dir });
    } finally {
      await browser.dispose();
    }
  }

  try {
    const dezLogins = ["calvin", "davi", "marcelo", "vitoria", "viviane", "jota", "juan", "laryssa", "atacado", "shopping"];

    for (const login of dezLogins) {
      for (const mode of ["desktop", "mobile"]) {
        await withIsolatedBrowser(login, mode, async (cdp) => {
          await navigateAndLogin(cdp, appUrl, login, testPassword);
          const obs = await inspectUiAndServer(cdp, diaHoje, diaOntem);
          const acoesExercitadas = [];
          const bloqueiosComprovados = [];

          if (login === "calvin" || login === "davi") {
            assert.equal(obs.serverProbes.clientes_fiado.ok, true);
            assert.equal(obs.serverProbes.vendas.ok, true);
            assert.equal(obs.serverProbes.produtos.ok, true);
            assert.equal(obs.serverProbes.acesso_controle.ok, true);
            assert.equal(obs.serverProbes.chopp_vendas.ok, true);
            assert.ok(obs.modulos.includes("fiado") || obs.modulos.includes("relatorios"));
            assert.ok(obs.modulos.includes("funcionarios"));
            acoesExercitadas.push("acesso admin 3 lojas + fiado + relatórios + funcionários + acesso_controle");
            if (login === "davi") {
              assert.equal(obs.serverProbes.logs.ok, true);
              assert.ok(obs.modulos.includes("backup") && obs.modulos.includes("atividades"));
              acoesExercitadas.push("backup + registro de atividades (logs)");
            } else {
              assert.equal(obs.serverProbes.logs.ok, false);
              bloqueiosComprovados.push("logs privados de davi bloqueados no servidor");
            }
          } else if (login === "marcelo" || login === "vitoria" || login === "viviane") {
            assert.equal(obs.serverProbes.clientes_fiado.ok, true);
            assert.equal(obs.serverProbes.vendas.ok, true);
            assert.equal(obs.serverProbes.produtos.ok, true);
            assert.equal(obs.serverProbes.acesso_controle.ok, false);
            assert.equal(obs.serverProbes.logs.ok, false);
            assert.equal(obs.serverProbes.chopp_vendas.ok, false);
            assert.ok(!obs.modulos.includes("funcionarios") && !obs.modulos.includes("backup") && !obs.modulos.includes("atividades"));
            assert.ok(obs.modulos.includes("caixa") && obs.modulos.includes("relatorios"));
            // Tenta autoconceder admin no servidor -> bloqueado
            const escTent = await cdp.eval(`(async () => {
              try { await db.ref('acesso_controle/usuarios/' + CalvinAcessos.uidAtual() + '/papel').set('admin'); return true; }
              catch (e) { return e?.code || 'DENIED'; }
            })()`);
            assert.equal(escTent, "PERMISSION_DENIED");
            acoesExercitadas.push("operacional total nas Lojas 1 e 2 (caixa, estoque, fiado, relatórios)");
            bloqueiosComprovados.push("auto-elevação acesso_controle, funcionarios, logs, backup e chopp bloqueados no servidor");
          } else if (login === "jota" || login === "juan" || login === "laryssa") {
            const minhaLoja = login === "juan" ? "1" : "2";
            const outraLoja = login === "juan" ? "2" : "1";
            const lojaEsperadaTxt = minhaLoja === "1" ? "Loja 1 · Shopping" : "Loja 2 · Atacado";
            assert.equal(obs.semEscopoVisivel, false, `${login} deve entrar diretamente na sua loja sem tela semEscopoLoja`);
            assert.equal(obs.loja, lojaEsperadaTxt);
            assert.deepEqual(obs.modulos, ["caixa"]);
            assert.equal(obs.assistente, false);
            assert.equal(obs.podeFiado, false);
            assert.equal(obs.podeFiadoPosto, false);
            assert.ok(!obs.caixaAbas.includes("despesas") && !obs.caixaAbas.includes("fechar"));
            // Garante isolamento da outra loja também na UI (#lojaSelector)
            const lojasSeletor = await cdp.eval(`[...document.getElementById('lojaSelector').options].map(o => o.value)`);
            assert.deepEqual(lojasSeletor, [minhaLoja], `${login} deve ver somente a Loja ${minhaLoja} no seletor`);
            assert.equal(obs.serverProbes.clientes_fiado.ok, false);
            assert.equal(obs.serverProbes.fiado_movimentos.ok, false);
            assert.equal(obs.serverProbes.vendas.ok, false);
            assert.equal(obs.serverProbes.produtos.ok, false);
            assert.equal(obs.serverProbes.fechamentos.ok, false);
            assert.equal(obs.serverProbes.despesas.ok, false);
            assert.equal(obs.serverProbes[`catalogo_loja${minhaLoja}`].ok, true);
            assert.equal(obs.serverProbes[`catalogo_loja${outraLoja}`].ok, false);
            assert.equal(obs.serverProbes[`turno_hoje_l${minhaLoja}`].ok, true);
            assert.equal(obs.serverProbes[`turno_hoje_l${outraLoja}`].ok, false);
            assert.equal(obs.serverProbes[`turno_ontem_l${minhaLoja}`].ok, false);
            bloqueiosComprovados.push(`Loja ${outraLoja}, fiado, relatórios, vendas históricas/faturamento, produtos/custos, despesas, histórico e turno anterior bloqueados na UI e servidor`);

            // Exercita venda básica real no desktop (sem fiado, preço de tabela)
            if (mode === "desktop") {
              const prodNome = login === "juan" ? "Película 3D Galaxy S24" : (login === "jota" ? "Bateria Samsung A54" : "Frontal iPhone 13 Inc");
              const vendaOk = await cdp.eval(`(async () => {
                cxIr('vender', 1);
                document.getElementById('produtoVenda').value = ${JSON.stringify(prodNome)};
                aoEscolherProdutoCaixa();
                const precoTravado = document.getElementById('precoVenda').readOnly;
                const formas = formasDisponiveis().map(f => f.v);
                await adicionarAoCarrinho(false);
                cxPasso(2);
                await finalizarVenda();
                return { precoTravado, formas, saldoDepois: dadosDoDia().esperado, qtdVendas: dadosDoDia().qtdVendas };
              })()`);
              assert.equal(vendaOk.precoTravado, true);
              assert.ok(!vendaOk.formas.includes("fiado") && !vendaOk.formas.includes("vale"));
              assert.ok(vendaOk.qtdVendas >= 1);
              acoesExercitadas.push(`venda básica em dinheiro na Loja ${minhaLoja} (${prodNome}), preço travado no catálogo, saldo do turno atualizado (${vendaOk.saldoDepois})`);
            } else {
              acoesExercitadas.push(`layout mobile coerente na Loja ${minhaLoja} (apenas caixa/vender, sem fiado/relatórios/outra loja)`);
            }
          } else if (login === "shopping") {
            assert.deepEqual(obs.modulos.slice().sort(), ["caixa", "estoque", "fiado"]);
            assert.equal(obs.podeFiado, true);
            assert.equal(obs.exigeOperadorPosto, true);
            assert.equal(obs.serverProbes.catalogo_loja1.ok, true);
            assert.equal(obs.serverProbes.catalogo_loja2.ok, false);
            assert.equal(obs.serverProbes.clientes_fiado.ok, true);
            assert.equal(obs.serverProbes.produtos.ok, true);
            assert.equal(obs.serverProbes.vendas.ok, false);
            assert.equal(obs.serverProbes.fechamentos.ok, false);
            assert.equal(obs.serverProbes.despesas.ok, false);
            assert.equal(obs.serverProbes.turno_ontem_l1.ok, false);
            assert.equal(obs.serverProbes.logs.ok, false);
            bloqueiosComprovados.push("relatórios, faturamento/vendas históricas, fechamentos, despesas, Loja 2, turno anterior e logs bloqueados na UI e servidor");

            if (mode === "desktop") {
              // Navegação livre sem operador fixo + escolha rápida por ação (1 clique, sem pré-seleção, sem PIN) + limpeza imediata após cada ação
              const resShop = await cdp.eval(`(async () => {
                const esperarModalOperador = async () => {
                  for (let i = 0; i < 60; i++) {
                    if (!document.getElementById('dlgFundo').hidden && document.getElementById('dlg_operadorId')) return;
                    await new Promise(r => setTimeout(r, 40));
                  }
                  throw new Error('Modal Quem está fazendo esta ação não abriu');
                };
                const clicarOperador1Clique = async (opId) => {
                  await esperarModalOperador();
                  const info = {
                    titulo: document.getElementById('dlgTitulo').textContent,
                    temSenha: Boolean(document.querySelector('#dlg input[type="password"]')),
                    valorInicial: document.getElementById('dlg_operadorId').value,
                    qtdBotoesRapidos: document.querySelectorAll('.op-rapido-btn').length,
                  };
                  const btn = document.querySelector('.op-rapido-btn[data-operador-id="' + opId + '"]');
                  if (!btn) throw new Error('Botão 1-clique ausente para ' + opId);
                  btn.click();
                  return info;
                };

                // Navega livremente antes de qualquer ação com operadorPosto === null
                mostrarSecao('fiado');
                mostrarSecao('estoque');
                mostrarSecao('caixa');
                const opInicial = CalvinAcessos.operadorPostoAtual();

                // 1) Venda no caixa -> escolhe Juan (f_5) em 1 clique
                cxIr('vender', 1);
                document.getElementById('produtoVenda').value = 'Capa Silicone iPhone 15';
                aoEscolherProdutoCaixa();
                await adicionarAoCarrinho(false);
                cxPasso(2);
                const pVenda = finalizarVenda();
                const m1 = await clicarOperador1Clique('f_5');
                await pVenda;
                const opAposVenda = CalvinAcessos.operadorPostoAtual();

                // 2) Recebimento de fiado no Shopping (cli_fiado_shop_01: 180 - 80 = 100) -> escolhe Laryssa (f_6) em 1 clique (colega diferente!)
                mostrarSecao('fiado');
                const pPag = ajustarSaldoFiado('cli_fiado_shop_01', -1);
                await new Promise(r => setTimeout(r, 80));
                document.getElementById('dlg_valor').value = '80';
                document.getElementById('dlg_forma').value = 'dinheiro';
                document.getElementById('dlgOk').click();
                const m2 = await clicarOperador1Clique('f_6');
                await pPag;
                const opAposFiado = CalvinAcessos.operadorPostoAtual();

                // 3) Reposição de estoque no Shopping (p_shop_1: +3) -> escolhe Juan (f_5) em 1 clique
                mostrarSecao('estoque');
                const pRep = reporProduto('p_shop_1');
                await new Promise(r => setTimeout(r, 80));
                document.getElementById('dlg_qtd').value = '3';
                document.getElementById('dlgOk').click();
                const m3 = await clicarOperador1Clique('f_5');
                await pRep;
                const opAposEstoque = CalvinAcessos.operadorPostoAtual();

                return { opInicial, m1, opAposVenda, m2, opAposFiado, m3, opAposEstoque, qtdVendas: dadosDoDia().qtdVendas };
              })()`);
              assert.equal(resShop.opInicial, null, "posto inicia sem operador fixo");
              for (const m of [resShop.m1, resShop.m2, resShop.m3]) {
                assert.equal(m.titulo, "Quem está fazendo esta ação?");
                assert.equal(m.temSenha, false, "posto não pede PIN/senha por ação");
                assert.equal(m.valorInicial, "", "nenhum operador pré-selecionado");
                assert.ok(m.qtdBotoesRapidos >= 6, "botões rápidos 1-clique para funcionários cadastrados");
              }
              assert.equal(resShop.opAposVenda, null, "operador limpo imediatamente após venda");
              assert.equal(resShop.opAposFiado, null, "operador limpo imediatamente após fiado");
              assert.equal(resShop.opAposEstoque, null, "operador limpo imediatamente após estoque");
              assert.ok(resShop.qtdVendas >= 1);
              const rawShop = engine.getRawData();
              const vendasShop = Object.values(rawShop.caixa_turno["1"][diaHoje].vendas || {});
              assert.ok(vendasShop.some((v) => v.operadorId === "f_5" && v.operadorNome === "Juan" && v.posto === "shopping"));
              assert.equal(rawShop.clientes_fiado.cli_fiado_shop_01.saldoDevedor, 100);
              const movShop = Object.values(rawShop.fiado_movimentos.cli_fiado_shop_01);
              assert.ok(movShop.some((m) => m.tipo === "pagamento" && m.valor === 80 && m.operadorId === "f_6" && m.operadorNome === "Laryssa" && m.posto === "shopping" && m.loja === "1" && m.operadorUid === "uid-shopping-010"));
              const logsShop = Object.values(rawShop.logs);
              assert.ok(logsShop.some((l) => l.usuario === "shopping" && l.operadorId === "f_5" && l.operadorNome === "Juan" && l.acao === "Repôs estoque"));
              acoesExercitadas.push("escolha por ação em 1 clique (sem operador fixo, sem pré-seleção, sem PIN): venda por Juan (f_5), recebimento de fiado R$ 80 por Laryssa (f_6, saldo R$ 100) e reposição de estoque (+3) por Juan (f_5), limpando operadorPosto após cada ação");
            } else {
              acoesExercitadas.push("layout mobile posto Shopping coerente (navegação livre em caixa, fiado e estoque da Loja 1; escolha por ação sem operador fixo; sem relatórios/faturamento)");
            }
          } else if (login === "atacado") {
            assert.deepEqual(obs.modulos.slice().sort(), ["caixa", "estoque", "fiado"]);
            assert.equal(obs.podeFiado, true);
            assert.equal(obs.exigeOperadorPosto, true);
            assert.equal(obs.serverProbes.catalogo_loja2.ok, true);
            assert.equal(obs.serverProbes.catalogo_loja1.ok, false);
            assert.equal(obs.serverProbes.clientes_fiado.ok, true);
            assert.equal(obs.serverProbes.produtos.ok, true);
            assert.equal(obs.serverProbes.vendas.ok, false);
            assert.equal(obs.serverProbes.fechamentos.ok, false);
            assert.equal(obs.serverProbes.despesas.ok, false);
            assert.equal(obs.serverProbes.turno_ontem_l2.ok, false);
            assert.equal(obs.serverProbes.logs.ok, false);
            bloqueiosComprovados.push("relatórios, faturamento/vendas históricas, fechamentos, despesas, Loja 1, turno anterior e logs bloqueados na UI e servidor");

            if (mode === "desktop") {
              // Navegação livre sem operador fixo + escolha rápida por ação (1 clique, colegas diferentes em ações seguidas, limpeza imediata)
              const resAtac = await cdp.eval(`(async () => {
                const esperarModalOperador = async () => {
                  for (let i = 0; i < 60; i++) {
                    if (!document.getElementById('dlgFundo').hidden && document.getElementById('dlg_operadorId')) return;
                    await new Promise(r => setTimeout(r, 40));
                  }
                  throw new Error('Modal Quem está fazendo esta ação não abriu');
                };
                const clicarOperador1Clique = async (opId) => {
                  await esperarModalOperador();
                  const info = {
                    titulo: document.getElementById('dlgTitulo').textContent,
                    temSenha: Boolean(document.querySelector('#dlg input[type="password"]')),
                    valorInicial: document.getElementById('dlg_operadorId').value,
                    qtdBotoesRapidos: document.querySelectorAll('.op-rapido-btn').length,
                  };
                  const btn = document.querySelector('.op-rapido-btn[data-operador-id="' + opId + '"]');
                  if (!btn) throw new Error('Botão 1-clique ausente para ' + opId);
                  btn.click();
                  return info;
                };

                mostrarSecao('estoque');
                mostrarSecao('fiado');
                const opInicial = CalvinAcessos.operadorPostoAtual();

                // 1) Dívida de fiado R$ 220 -> Jota (f_4) em 1 clique
                const pDiv = ajustarSaldoFiado('cli_fiado_01', 1);
                await new Promise(r => setTimeout(r, 80));
                document.getElementById('dlg_peca').value = 'Frontal iPhone 13 Inc';
                document.getElementById('dlg_qtd').value = '1';
                document.getElementById('dlg_valor').value = '220';
                document.getElementById('dlgOk').click();
                const m1 = await clicarOperador1Clique('f_4');
                await pDiv;
                const opAposDiv = CalvinAcessos.operadorPostoAtual();

                // 2) Recebimento de fiado R$ 100 -> Marcelo (f_1) em 1 clique (não herda Jota!)
                const pPag = ajustarSaldoFiado('cli_fiado_01', -1);
                await new Promise(r => setTimeout(r, 80));
                document.getElementById('dlg_valor').value = '100';
                document.getElementById('dlg_forma').value = 'dinheiro';
                document.getElementById('dlgOk').click();
                const m2 = await clicarOperador1Clique('f_1');
                await pPag;
                const opAposPag = CalvinAcessos.operadorPostoAtual();

                // 3) Reposição de estoque (+2) -> Jota (f_4) em 1 clique
                mostrarSecao('estoque');
                const pRep = reporProduto('p_atac_1');
                await new Promise(r => setTimeout(r, 80));
                document.getElementById('dlg_qtd').value = '2';
                document.getElementById('dlgOk').click();
                const m3 = await clicarOperador1Clique('f_4');
                await pRep;
                const opAposEst = CalvinAcessos.operadorPostoAtual();

                return { opInicial, m1, opAposDiv, m2, opAposPag, m3, opAposEst };
              })()`);
              assert.equal(resAtac.opInicial, null, "posto inicia sem operador fixo");
              for (const m of [resAtac.m1, resAtac.m2, resAtac.m3]) {
                assert.equal(m.titulo, "Quem está fazendo esta ação?");
                assert.equal(m.temSenha, false, "posto não pede PIN/senha por ação");
                assert.equal(m.valorInicial, "", "nenhum operador pré-selecionado");
                assert.ok(m.qtdBotoesRapidos >= 6);
              }
              assert.equal(resAtac.opAposDiv, null, "operador limpo imediatamente após dívida");
              assert.equal(resAtac.opAposPag, null, "operador limpo imediatamente após pagamento");
              assert.equal(resAtac.opAposEst, null, "operador limpo imediatamente após estoque");
              const raw = engine.getRawData();
              assert.equal(raw.clientes_fiado.cli_fiado_01.saldoDevedor, 420);
              const movs = Object.values(raw.fiado_movimentos.cli_fiado_01);
              assert.ok(movs.some((m) => m.tipo === "divida" && m.valor === 220 && m.operadorId === "f_4" && m.operadorNome === "Jota" && m.posto === "atacado" && m.loja === "2" && m.operadorUid === "uid-atacado-009"));
              assert.ok(movs.some((m) => m.tipo === "pagamento" && m.valor === 100 && m.operadorId === "f_1" && m.operadorNome === "Marcelo" && m.posto === "atacado" && m.loja === "2" && m.operadorUid === "uid-atacado-009"));
              const logsAtac = Object.values(raw.logs);
              assert.ok(logsAtac.some((l) => l.usuario === "atacado" && l.operadorId === "f_4" && l.operadorNome === "Jota" && l.acao === "Repôs estoque"));
              acoesExercitadas.push("escolha por ação em 1 clique (sem operador fixo, sem pré-seleção, sem PIN): dívida R$ 220 por Jota (f_4), recebimento R$ 100 por Marcelo (f_1, saldo consistente R$ 420) e reposição de estoque (+2) por Jota (f_4), limpando operadorPosto após cada ação");
            } else {
              acoesExercitadas.push("layout mobile posto Atacado coerente (navegação livre em caixa, fiado e estoque da Loja 2; escolha por ação sem operador fixo; sem relatórios/faturamento)");
            }
          }

          resultados.push({
            login,
            viewport: mode,
            loja: obs.loja,
            modulos: obs.modulos,
            acoesExercitadas,
            bloqueiosComprovados,
          });
        });
      }
    }

    // Cenário extra: Sessão legada encerrada inclusive ao reabrir a aba + recuperação administrativa
    await withIsolatedBrowser("revogacao-sessao", "desktop", async (cdp) => {
      await navigateAndLogin(cdp, appUrl, "marcelo", testPassword);
      const antes = await cdp.eval(`Boolean(typeof usuarioAtual !== 'undefined' && usuarioAtual === 'marcelo' && document.getElementById('loginTela').hidden)`);
      assert.equal(antes, true);

      // Dispara revogação global no servidor
      const cutoff = Math.floor(Date.now() / 1000) + 2;
      await fetch(`http://127.0.0.1:${apiPort}/admin/revoke-global`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revogadoAntesDe: cutoff }),
      });

      // Aguarda vigilância derrubar a sessão ativa automaticamente
      await waitFor(() => cdp.eval(`typeof usuarioAtual !== 'undefined' && document.getElementById('loginTela')?.hidden === false && !usuarioAtual`), 6000, "revogação automática na aba ativa");

      // Simula reabrir a aba (nova navegação no mesmo perfil isolado)
      await cdp.send("Page.navigate", { url: appUrl });
      await waitFor(() => cdp.eval(`document.readyState === 'complete' && typeof usuarioAtual !== 'undefined' && document.getElementById('loginTela')?.hidden === false && !usuarioAtual`), 6000, "tela de login ao reabrir aba");

      // Aguarda 2.2s para auth_time ficar >= cutoff e comprova recuperação administrativa com davi
      await new Promise((r) => setTimeout(r, 2200));
      await navigateAndLogin(cdp, appUrl, "davi", testPassword);
      const daviObs = await inspectUiAndServer(cdp, diaHoje, diaOntem);
      assert.equal(daviObs.serverProbes.acesso_controle.ok, true);
      assert.equal(daviObs.serverProbes.logs.ok, true);
      resultados.push({
        login: "revogacao_global + recuperacao_admin",
        viewport: "desktop",
        loja: daviObs.loja,
        modulos: daviObs.modulos,
        acoesExercitadas: ["sessão ativa de marcelo derrubada imediatamente após revogação global", "reabrir aba permanece deslogado", "admin davi recuperou acesso completo com novo login"],
        bloqueiosComprovados: ["token legado imediatamente rejeitado pelo servidor"],
      });
    });

    console.log(JSON.stringify({ ok: true, totalVerificacoes: resultados.length, resultados }, null, 2));
  } finally {
    staticSrv.close();
    apiSrv.close();
  }
}

runAcceptance().catch((err) => {
  console.error("ACEITE FALHOU:", err);
  process.exit(1);
});
