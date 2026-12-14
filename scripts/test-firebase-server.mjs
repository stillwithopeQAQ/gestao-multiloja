import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RtdbRulesEngine } from "./rtdb-rules-engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RULES_PATH = path.resolve(__dirname, "../regras_firebase.proposta.json");

export const TEST_USERS_FIXTURE = [
  { uid: "uid-calvin-001", login: "calvin", email: "calvin@calvincell.app", papel: "admin", lojas: { "1": true, "2": true, "3": true }, ativo: true },
  { uid: "uid-davi-002", login: "davi", email: "davi@calvincell.app", papel: "admin", lojas: { "1": true, "2": true, "3": true }, ativo: true },
  { uid: "uid-marcelo-003", login: "marcelo", email: "marcelo@calvincell.app", papel: "operacional_total", lojas: { "1": true, "2": true }, ativo: true },
  { uid: "uid-vitoria-004", login: "vitoria", email: "vitoria@calvincell.app", papel: "operacional_total", lojas: { "1": true, "2": true }, ativo: true },
  { uid: "uid-viviane-005", login: "viviane", email: "viviane@calvincell.app", papel: "operacional_total", lojas: { "1": true, "2": true }, ativo: true },
  { uid: "uid-jota-006", login: "jota", email: "jota@calvincell.app", papel: "caixa_basico", lojas: { "1": true }, ativo: true },
  { uid: "uid-juan-007", login: "juan", email: "juan@calvincell.app", papel: "caixa_basico", lojas: { "1": true }, ativo: true },
  { uid: "uid-laryssa-008", login: "laryssa", email: "laryssa@calvincell.app", papel: "caixa_basico", lojas: { "2": true }, ativo: true },
  { uid: "uid-atacado-009", login: "atacado", email: "atacado@calvincell.app", papel: "posto_operacional", lojas: { "2": true }, posto: true, ativo: true },
  { uid: "uid-shopping-010", login: "shopping", email: "shopping@calvincell.app", papel: "posto_operacional", lojas: { "1": true }, posto: true, ativo: true },
  { uid: "uid-chopp-011", login: "chopp", email: "chopp@calvincell.app", papel: "chopp", lojas: { "3": true }, ativo: true },
];

export function isoHojeLocal(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function brHojeLocal(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const z = (n) => String(n).padStart(2, "0");
  return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function buildSyntheticSeed(nowMs = Date.now()) {
  const diaIso = isoHojeLocal(nowMs);
  const diaBr = brHojeLocal(nowMs);
  const ontemMs = nowMs - 86400000;
  const ontemIso = isoHojeLocal(ontemMs);
  const ontemBr = brHojeLocal(ontemMs);

  const usuariosControle = {};
  const usuariosSessao = {};
  for (const u of TEST_USERS_FIXTURE) {
    usuariosControle[u.uid] = {
      login: u.login,
      email: u.email,
      papel: u.papel,
      lojas: u.lojas,
      posto: Boolean(u.posto),
      ativo: u.ativo,
    };
    usuariosSessao[u.uid] = { ativo: u.ativo };
  }

  const prodShop1 = { nome: "Capa Silicone iPhone 15", categoria: "Capas", quantidade: 12, preco: 60, custo: 18, minimo: 3, loja: "1" };
  const prodShop2 = { nome: "Película 3D Galaxy S24", categoria: "Películas", quantidade: 20, preco: 35, custo: 8, minimo: 5, loja: "1" };
  const prodAtac1 = { nome: "Frontal iPhone 13 Inc", categoria: "Frontal", quantidade: 8, preco: 220, custo: 110, minimo: 2, loja: "2" };
  const prodAtac2 = { nome: "Bateria Samsung A54", categoria: "Bateria", quantidade: 15, preco: 95, custo: 42, minimo: 3, loja: "2" };

  const stripCusto = ({ custo, minimo, ...pub }) => pub;

  return {
    acesso_controle: { usuarios: usuariosControle },
    sessao_controle: {
      revogadoAntesDe: Math.floor((nowMs - 60000) / 1000),
      versao: 1,
      motivo: "seed-homologacao",
      porUid: "uid-davi-002",
      atualizadoEm: nowMs - 60000,
      usuarios: usuariosSessao,
    },
    produtos: {
      p_shop_1: prodShop1,
      p_shop_2: prodShop2,
      p_atac_1: prodAtac1,
      p_atac_2: prodAtac2,
    },
    catalogo_caixa: {
      "1": {
        p_shop_1: stripCusto(prodShop1),
        p_shop_2: stripCusto(prodShop2),
      },
      "2": {
        p_atac_1: stripCusto(prodAtac1),
        p_atac_2: stripCusto(prodAtac2),
      },
    },
    caixa_turno_ativo: {
      "1": { dia: diaIso, loja: "1", ts: nowMs - 30000 },
      "2": { dia: diaIso, loja: "2", ts: nowMs - 30000 },
    },
    caixa_turno: {
      "1": {
        [ontemIso]: {
          abertura: { loja: "1", dia: ontemIso, data: `${ontemBr}, 09:00:00`, valor: 100, ts: ontemMs, operadorUid: "uid-calvin-001", operadorNome: "calvin", posto: "pessoal", criadorUid: "uid-calvin-001", operacaoId: "ab_ontem_1" },
          vendas: {
            v_ontem_1: { valor: 999, loja: "1", data: `${ontemBr}, 14:00:00`, status: "ativa", tipo: "dinheiro", produto: "Venda Histórica Shopping", quantidade: 1, ts: ontemMs, operadorUid: "uid-calvin-001", operadorNome: "calvin", posto: "pessoal", criadorUid: "uid-calvin-001", operacaoId: "op_ontem_1" },
          },
        },
        [diaIso]: {
          abertura: { loja: "1", dia: diaIso, data: `${diaBr}, 09:00:00`, valor: 100, ts: nowMs - 20000, operadorUid: "uid-calvin-001", operadorNome: "calvin", posto: "pessoal", criadorUid: "uid-calvin-001", operacaoId: "ab_hoje_1" },
        },
      },
      "2": {
        [ontemIso]: {
          abertura: { loja: "2", dia: ontemIso, data: `${ontemBr}, 09:00:00`, valor: 200, ts: ontemMs, operadorUid: "uid-marcelo-003", operadorNome: "marcelo", posto: "pessoal", criadorUid: "uid-marcelo-003", operacaoId: "ab_ontem_2" },
          vendas: {
            v_ontem_2: { valor: 1850, loja: "2", data: `${ontemBr}, 15:30:00`, status: "ativa", tipo: "pix", produto: "Venda Histórica Atacado", quantidade: 1, ts: ontemMs, operadorUid: "uid-marcelo-003", operadorNome: "marcelo", posto: "pessoal", criadorUid: "uid-marcelo-003", operacaoId: "op_ontem_2" },
          },
        },
        [diaIso]: {
          abertura: { loja: "2", dia: diaIso, data: `${diaBr}, 09:00:00`, valor: 200, ts: nowMs - 20000, operadorUid: "uid-marcelo-003", operadorNome: "marcelo", posto: "pessoal", criadorUid: "uid-marcelo-003", operacaoId: "ab_hoje_2" },
        },
      },
    },
    vendas: {
      [String(ontemMs)]: {
        valor: 1850,
        custoTotal: 900,
        loja: "2",
        data: `${ontemBr}, 15:30:00`,
        status: "ativa",
        tipo: "pix",
        produto: "Lote Peças Histórico",
        quantidade: 5,
        vendedor: "marcelo",
        pagamentos: [{ tipo: "pix", valor: 1850 }],
      },
    },
    caixa_movimentos: {
      [String(nowMs - 20000)]: { loja: "1", tipo: "abertura", valor: 100, motivo: "Troco inicial", dia: diaBr, data: `${diaBr}, 09:00:00` },
      [String(nowMs - 19000)]: { loja: "2", tipo: "abertura", valor: 200, motivo: "Troco inicial", dia: diaBr, data: `${diaBr}, 09:00:00` },
    },
    clientes_fiado: {
      cli_fiado_01: {
        nome: "Oficina Sintética Alpha",
        endereco: "Rua Teste, 100",
        telefone: "11999990001",
        loja: "2",
        saldoDevedor: 300,
        vale: 0,
        historico: {
          hist_legado_0: {
            tipo: "divida",
            peca: "Frontal iPhone 13 Inc",
            valor: 300,
            data: `${ontemBr}, 11:00:00`,
            ts: ontemMs,
            operadorUid: "uid-marcelo-003",
            criadorUid: "uid-marcelo-003",
            operadorNome: "marcelo",
            posto: "pessoal",
            loja: "2",
            operacaoId: "legado_div_01",
          },
        },
      },
      cli_fiado_shop_01: {
        nome: "Cliente Sintético Shopping",
        endereco: "Av. Central, 200",
        telefone: "11999990002",
        loja: "1",
        saldoDevedor: 180,
        vale: 0,
        historico: {
          hist_legado_shop_0: {
            tipo: "divida",
            peca: "Capa Silicone iPhone 15",
            valor: 180,
            data: `${ontemBr}, 12:00:00`,
            ts: ontemMs,
            operadorUid: "uid-vitoria-004",
            criadorUid: "uid-vitoria-004",
            operadorNome: "vitoria",
            posto: "pessoal",
            loja: "1",
            operacaoId: "legado_div_shop_01",
          },
        },
      },
    },
    fiado_movimentos: {
      cli_fiado_01: {
        legado_div_01: {
          clienteId: "cli_fiado_01",
          tipo: "divida",
          acao: "divida_legada",
          valor: 300,
          peca: "Frontal iPhone 13 Inc",
          loja: "2",
          posto: "pessoal",
          operadorUid: "uid-marcelo-003",
          criadorUid: "uid-marcelo-003",
          operadorNome: "marcelo",
          operadorEmail: "marcelo@calvincell.app",
          operacaoId: "legado_div_01",
          ts: ontemMs,
          data: `${ontemBr}, 11:00:00`,
        },
      },
      cli_fiado_shop_01: {
        legado_div_shop_01: {
          clienteId: "cli_fiado_shop_01",
          tipo: "divida",
          acao: "divida_legada",
          valor: 180,
          peca: "Capa Silicone iPhone 15",
          loja: "1",
          posto: "pessoal",
          operadorUid: "uid-vitoria-004",
          criadorUid: "uid-vitoria-004",
          operadorNome: "vitoria",
          operadorEmail: "vitoria@calvincell.app",
          operacaoId: "legado_div_shop_01",
          ts: ontemMs,
          data: `${ontemBr}, 12:00:00`,
        },
      },
    },
    funcionarios: {
      f_1: { nome: "Marcelo", cargo: "Operacional" },
      f_2: { nome: "Vitoria", cargo: "Operacional" },
      f_3: { nome: "Viviane", cargo: "Operacional" },
      f_4: { nome: "Jota", cargo: "Balcão" },
      f_5: { nome: "Juan", cargo: "Balcão" },
      f_6: { nome: "Laryssa", cargo: "Balcão" },
    },
    categorias: {
      _semeada: true,
      c1: { nome: "Capas" },
      c2: { nome: "Películas" },
      c3: { nome: "Frontal" },
      c4: { nome: "Bateria" },
    },
    despesas: {},
    devolucoes: {},
    fechamentos: {},
    entregas: {},
    consertos: {},
    pedidos: {},
    logs: {},
    chopp_produtos: {},
    chopp_vendas: {},
    chopp_clientes: {},
  };
}

export function createTestFirebaseServer(opts = {}) {
  const rulesJson = JSON.parse(fs.readFileSync(opts.rulesPath || RULES_PATH, "utf8"));
  const testPassword = opts.testPassword || process.env.CALVIN_TEST_SYNTHETIC_PASS || "Homolog#2026!";
  const engine = new RtdbRulesEngine(rulesJson, buildSyntheticSeed());
  const tokens = new Map(); // token -> { uid, email, login, auth_time }

  function findUserByEmail(email) {
    const clean = String(email || "").trim().toLowerCase();
    return TEST_USERS_FIXTURE.find((u) => u.email === clean) || null;
  }

  function issueToken(user, authTimeSec) {
    const token = crypto.randomBytes(24).toString("hex");
    const session = {
      uid: user.uid,
      login: user.login,
      email: user.email,
      token: {
        email: user.email,
        auth_time: authTimeSec ?? Math.floor(Date.now() / 1000),
      },
    };
    tokens.set(token, session);
    return { token, session };
  }

  function authFromReq(req) {
    const hdr = req.headers.authorization || "";
    const tok = hdr.startsWith("Bearer ") ? hdr.slice(7).trim() : "";
    return tok ? tokens.get(tok) || null : null;
  }

  async function readJsonBody(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString("utf8");
    return raw ? JSON.parse(raw) : {};
  }

  function send(res, status, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
    res.end(body);
  }

  const server = http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      });
      return res.end();
    }
    const url = new URL(req.url, "http://127.0.0.1");
    try {
      if (req.method === "GET" && url.pathname === "/health") {
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && url.pathname === "/auth/signin") {
        const { email, password, authTimeSec } = await readJsonBody(req);
        const u = findUserByEmail(email);
        if (!u || password !== testPassword) {
          return send(res, 401, { code: "auth/invalid-credential", error: "Credenciais inválidas" });
        }
        const sess = engine.getRawData().sessao_controle?.usuarios?.[u.uid];
        if (sess && sess.ativo === false && u.email !== "davi@calvincell.app") {
          return send(res, 403, { code: "auth/user-disabled", error: "Conta desativada" });
        }
        const { token, session } = issueToken(u, authTimeSec);
        return send(res, 200, {
          token,
          user: { uid: session.uid, email: session.email, authTime: session.token.auth_time },
        });
      }
      if (req.method === "POST" && url.pathname === "/db/read") {
        const auth = authFromReq(req);
        const { path: p } = await readJsonBody(req);
        const value = engine.read(p, auth, Date.now());
        return send(res, 200, { value });
      }
      if (req.method === "POST" && url.pathname === "/db/write") {
        const auth = authFromReq(req);
        const { path: p, value } = await readJsonBody(req);
        const saved = engine.write(p, value, auth, Date.now());
        return send(res, 200, { value: saved });
      }
      if (req.method === "POST" && url.pathname === "/db/update") {
        const auth = authFromReq(req);
        const { path: p, updates } = await readJsonBody(req);
        engine.update(p || "", updates, auth, Date.now());
        return send(res, 200, { ok: true });
      }
      if (req.method === "POST" && url.pathname === "/admin/revoke-global") {
        const { revogadoAntesDe } = await readJsonBody(req);
        const raw = engine.getRawData();
        const cutoff = Number(revogadoAntesDe) || Math.floor(Date.now() / 1000) + 1;
        raw.sessao_controle = {
          ...(raw.sessao_controle || {}),
          revogadoAntesDe: cutoff,
          versao: ((raw.sessao_controle && raw.sessao_controle.versao) || 1) + 1,
          atualizadoEm: Date.now(),
        };
        engine.setRawData(raw);
        return send(res, 200, { ok: true, revogadoAntesDe: cutoff });
      }
      if (req.method === "POST" && url.pathname === "/admin/set-laryssa-stores") {
        const { lojas } = await readJsonBody(req);
        const raw = engine.getRawData();
        raw.acesso_controle.usuarios["uid-laryssa-008"].lojas = lojas || {};
        engine.setRawData(raw);
        return send(res, 200, { ok: true, lojas: raw.acesso_controle.usuarios["uid-laryssa-008"].lojas });
      }
      if (req.method === "GET" && url.pathname === "/admin/dump") {
        return send(res, 200, { data: engine.getRawData() });
      }
      if (req.method === "POST" && url.pathname === "/admin/reset") {
        engine.setRawData(buildSyntheticSeed());
        tokens.clear();
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: "Not found" });
    } catch (err) {
      if (err && err.code === "PERMISSION_DENIED") {
        return send(res, 403, { code: "PERMISSION_DENIED", error: err.message });
      }
      return send(res, 500, { error: err?.message || String(err) });
    }
  });

  return { server, engine, testPassword, issueToken };
}
