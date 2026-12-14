#!/usr/bin/env node
/**
 * Plano operacional de rotação de credenciais, desativação reversível de legados
 * e revogação global de sessões — Calvin Cell (Job calvin-acessos-1209).
 *
 * MODO PADRÃO: --plan (somente simulação/planejamento, ZERO escrita em Firebase/produção).
 * Nenhuma senha é armazenada em código, logs, saída padrão ou histórico de chat.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CONTAS_CALVIN_ESCOPO = [
  { login: "calvin", email: "calvin@calvincell.app", papel: "admin", lojas: ["1", "2", "3"], podeFiado: true, podeRelatorios: true, podeGerirAcessos: true, posto: false, recuperavel: true, legado: false },
  { login: "davi", email: "davi@calvincell.app", papel: "admin", lojas: ["1", "2", "3"], podeFiado: true, podeRelatorios: true, podeGerirAcessos: true, posto: false, recuperavel: true, legado: false },
  { login: "marcelo", email: "marcelo@calvincell.app", papel: "operacional_total", lojas: ["1", "2"], podeFiado: true, podeRelatorios: true, podeGerirAcessos: false, posto: false, recuperavel: false, legado: false },
  { login: "vitoria", email: "vitoria@calvincell.app", papel: "operacional_total", lojas: ["1", "2"], podeFiado: true, podeRelatorios: true, podeGerirAcessos: false, posto: false, recuperavel: false, legado: false },
  { login: "viviane", email: "viviane@calvincell.app", papel: "operacional_total", lojas: ["1", "2"], podeFiado: true, podeRelatorios: true, podeGerirAcessos: false, posto: false, recuperavel: false, legado: false },
  { login: "jota", email: "jota@calvincell.app", papel: "caixa_basico", lojas: ["1"], podeFiado: false, podeRelatorios: false, podeGerirAcessos: false, posto: false, recuperavel: false, legado: false },
  { login: "juan", email: "juan@calvincell.app", papel: "caixa_basico", lojas: ["1"], podeFiado: false, podeRelatorios: false, podeGerirAcessos: false, posto: false, recuperavel: false, legado: false },
  { login: "laryssa", email: "laryssa@calvincell.app", papel: "caixa_basico", lojas: ["2"], podeFiado: false, podeRelatorios: false, podeGerirAcessos: false, posto: false, recuperavel: false, legado: false },
  { login: "atacado", email: "atacado@calvincell.app", papel: "posto_operacional", lojas: ["2"], podeFiado: true, podeEstoque: true, podeRelatorios: false, podeGerirAcessos: false, posto: true, exigeOperadorLista: true, exigePinPorAcao: false, recuperavel: false, legado: true },
  { login: "shopping", email: "shopping@calvincell.app", papel: "posto_operacional", lojas: ["1"], podeFiado: true, podeEstoque: true, podeRelatorios: false, podeGerirAcessos: false, posto: true, exigeOperadorLista: true, exigePinPorAcao: false, recuperavel: false, legado: true },
];

export const CONTAS_PRESERVADAS_FORA_ROTACAO = ["chopp@calvincell.app"];

export function gerarSenhaForteEmMemoria(bytes = 18) {
  // Gera senha aleatória de alta entropia apenas em memória; nunca gravar em código/logs/chat.
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_";
  const buf = crypto.randomBytes(bytes);
  let out = "";
  for (let i = 0; i < bytes; i++) {
    out += alfabeto[buf[i] % alfabeto.length];
  }
  return out;
}

export function montarPlanoRotacao(opts = {}) {
  const agoraSec = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  const lojasLaryssa = Array.isArray(opts.laryssaLojas) && opts.laryssaLojas.length
    ? opts.laryssaLojas.filter((l) => l === "1" || l === "2")
    : ["2"];
  const desativarLegados = Boolean(opts.desativarLegados);
  const contasExistentes = Array.isArray(opts.contasAuthExistentes) ? opts.contasAuthExistentes : [];

  const mapaExistentes = new Map(
    contasExistentes.map((c) => [String(c.email || "").toLowerCase(), c])
  );
  const emailsEscopo = new Set(CONTAS_CALVIN_ESCOPO.map((c) => c.email));
  const ignoradas = contasExistentes
    .filter((c) => !emailsEscopo.has(String(c.email || "").toLowerCase()))
    .map((c) => ({
      uid: c.uid,
      email: c.email || "(sem-email)",
      motivo: CONTAS_PRESERVADAS_FORA_ROTACAO.includes(String(c.email || "").toLowerCase())
        ? "Conta Chopp preservada fora da rotação de Lojas 1/2"
        : "Conta técnica ou de outro projeto não identificada — preservada intacta",
    }));

  const acoesContas = CONTAS_CALVIN_ESCOPO.map((conta) => {
    const existente = mapaExistentes.get(conta.email);
    const lojas = conta.login === "laryssa" ? lojasLaryssa : conta.lojas;
    const desativarEsta = desativarLegados && conta.legado;
    return {
      login: conta.login,
      email: conta.email,
      uidPreservado: existente ? existente.uid : "(criar preservando UID se já existir em Auth)",
      acaoAuth: existente
        ? desativarEsta
          ? "desativar_reversivel_e_revogar_tokens"
          : "rotacionar_senha_e_revogar_tokens"
        : "criar_conta_e_definir_senha_nova",
      ativo: !desativarEsta,
      papel: conta.papel,
      lojas: Object.fromEntries(lojas.map((l) => [l, true])),
      podeFiado: conta.podeFiado,
      podeRelatorios: conta.podeRelatorios,
      podeGerirAcessos: conta.podeGerirAcessos,
      posto: conta.posto,
      recuperavel: conta.recuperavel,
      reusoSenhaAnterior: false,
    };
  });

  const adminsAtivos = acoesContas.filter((c) => c.papel === "admin" && c.ativo && c.recuperavel);
  if (adminsAtivos.length === 0) {
    throw new Error("BLOQUEADO: plano deixaria o sistema sem administrador recuperável.");
  }

  return {
    modo: "PLAN_ONLY_DRY_RUN",
    timestampUtc: new Date(agoraSec * 1000).toISOString(),
    revogacaoGlobal: {
      caminhoRtdb: "sessao_controle",
      revogadoAntesDe: agoraSec,
      efeito: "Tokens ID já emitidos com auth_time < revogadoAntesDe perdem acesso imediatamente nas regras RTDB; refresh tokens revogados via Admin SDK.",
      ressalvaOffline:
        "Aparelhos fora da rede não têm apagamento remoto garantido enquanto desconectados; ao reconectar, o servidor bloqueia o token antigo imediatamente e força logout.",
    },
    entregaSeguraCredenciais: [
      "Nunca gravar novas senhas em texto claro no repositório, logs, terminal compartilhado ou chat.",
      "Gerar credenciais efêmeras na estação administrativa de Davi e entregar individualmente via canal criptografado (ou cofre de senhas) com confirmação de primeiro login.",
      "Em postos (Atacado/Shopping), rotacionar senha do posto separadamente das senhas pessoais dos operadores.",
    ],
    acoesContas,
    contasIgnoradasIntactas: ignoradas,
    rollbackReversivel: {
      legados: "Reativar disabled=false no Firebase Auth e ativo=true em sessao_controle/usuarios/<uid> sem perda de UID ou histórico.",
      regras: "Manter backup do regras_firebase.json anterior antes da publicação.",
      laryssa: "Vínculo de loja configurável em acesso_controle/usuarios/<laryssaUid>/lojas sem alterar código.",
    },
  };
}

function main() {
  const args = process.argv.slice(2);
  const querAplicar = args.includes("--apply");
  if (querAplicar) {
    console.error(
      "BLOQUEADO: este ambiente está em modo isolado. Não execute --apply em produção sem janela aprovada e credenciais administrativas fora do repositório."
    );
    process.exit(2);
  }
  const laryssaArg = args.find((a) => a.startsWith("--laryssa-lojas="));
  const laryssaLojas = laryssaArg
    ? laryssaArg
        .split("=")[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const desativarLegados = args.includes("--desativar-legados");

  const plano = montarPlanoRotacao({
    laryssaLojas,
    desativarLegados,
    contasAuthExistentes: [
      { uid: "uid-tecnica-externa-exemplo", email: "svc-nfce@outro-projeto.iam" },
      { uid: "uid-chopp-existente", email: "chopp@calvincell.app" },
    ],
  });

  const outArg = args.find((a) => a.startsWith("--out="));
  if (outArg) {
    const dst = path.resolve(outArg.split("=")[1]);
    fs.writeFileSync(dst, JSON.stringify(plano, null, 2) + "\n", "utf8");
    console.log("Plano gravado em:", dst);
  } else {
    console.log(JSON.stringify(plano, null, 2));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))) {
  main();
}
