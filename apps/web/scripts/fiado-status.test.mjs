import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fiadoStatusPath = path.resolve(__dirname, "../public/sistema-demo/fiado-status.js");

function loadFiadoStatus() {
  const code = fs.readFileSync(fiadoStatusPath, "utf8");
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: fiadoStatusPath });
  return sandbox;
}

const { resumoStatusFiado, situacaoSemanaFiado, diasSemPagarFiado, tsDeFiado, dividaMaisAntigaFiado, ultimoPagamentoFiado } = loadFiadoStatus();
const DIA_MS = 86400000;
// Quarta-feira 12:00 UTC-3 para garantir que a semana atual começou há 2 dias (segunda 00:00)
const AGORA = new Date(2026, 10, 25, 12, 0, 0, 0).getTime();

test("cliente com dívida de 68 dias que pagou parcialmente há 3 dias (caso Lucas Serginho)", () => {
  const cliente = {
    nome: "Lucas Serginho",
    saldoDevedor: 350,
    historico: [
      { tipo: "divida", peca: "Tela iPhone 13", valor: 500, ts: AGORA - 68 * DIA_MS },
      { tipo: "pagamento", peca: "Pagamento", valor: 150, ts: AGORA - 3 * DIA_MS },
    ],
  };

  const st = resumoStatusFiado(cliente, AGORA);

  assert.equal(st.codigo, "pagando");
  assert.equal(st.rotulo, "Pagando aos poucos");
  assert.equal(st.atrasada, true);
  assert.equal(st.diasDividaAntiga, 68);
  assert.equal(st.diasSemPagar, 3);
  assert.equal(st.textoDividaAntiga, "Dívida mais antiga: 68d");
  assert.match(st.textoUltimoPagamento, /^Último pgto: há 3d \(R\$\s?150,00\)$/);
  assert.equal(diasSemPagarFiado(cliente, AGORA), 3);
});

test("cliente com dívida de 68 dias que nunca pagou", () => {
  const cliente = {
    nome: "Cliente Parado",
    saldoDevedor: 500,
    historico: [
      { tipo: "divida", peca: "Bateria", valor: 500, ts: AGORA - 68 * DIA_MS },
    ],
  };

  const st = resumoStatusFiado(cliente, AGORA);

  assert.equal(st.codigo, "sem_pagar");
  assert.equal(st.rotulo, "Sem pagar há 68 dias");
  assert.equal(st.rotuloCurto, "Sem pagar há 68d");
  assert.equal(st.textoUltimoPagamento, "Sem pagamentos");
  assert.equal(st.textoDividaAntiga, "Dívida mais antiga: 68d");
  assert.equal(st.diasSemPagar, 68);
  assert.equal(st.atrasada, true);
});

test("cliente com dívida recente em dia", () => {
  const cliente = {
    nome: "Cliente Recente",
    saldoDevedor: 200,
    historico: [
      { tipo: "divida", peca: "Cabo USB-C", valor: 200, ts: AGORA - 1 * DIA_MS },
    ],
  };

  const st = resumoStatusFiado(cliente, AGORA);
  const sit = situacaoSemanaFiado(cliente, AGORA);

  assert.equal(sit.atrasada, false);
  assert.equal(st.codigo, "em_dia");
  assert.equal(st.rotulo, "Em dia");
  assert.equal(st.atrasada, false);
  assert.equal(st.textoDividaAntiga, "Dívida mais antiga: 1d");
  assert.equal(st.textoUltimoPagamento, "Sem pagamentos");
});

test("cliente com dívida de 68 dias cujo último pagamento passou de 15 dias volta a ser inadimplente parado", () => {
  const cliente = {
    nome: "Cliente Parado Depois",
    saldoDevedor: 300,
    historico: [
      { tipo: "divida", peca: "Display", valor: 500, ts: AGORA - 68 * DIA_MS },
      { tipo: "pagamento", peca: "Pagamento", valor: 200, ts: AGORA - 20 * DIA_MS },
    ],
  };

  const st = resumoStatusFiado(cliente, AGORA);

  assert.equal(st.codigo, "sem_pagar");
  assert.equal(st.rotulo, "Sem pagar há 20 dias");
  assert.equal(st.rotuloCurto, "Sem pagar há 20d");
  assert.equal(st.textoDividaAntiga, "Dívida mais antiga: 68d");
  assert.match(st.textoUltimoPagamento, /^Último pgto: há 20d \(R\$\s?200,00\)$/);
});

test("cliente sem saldo devedor aparece como quitado", () => {
  const cliente = {
    nome: "Cliente Quitado",
    saldoDevedor: 0,
    historico: [
      { tipo: "divida", peca: "Película", valor: 100, ts: AGORA - 30 * DIA_MS },
      { tipo: "pagamento", peca: "Pagamento", valor: 100, ts: AGORA - 2 * DIA_MS },
    ],
  };

  const st = resumoStatusFiado(cliente, AGORA);

  assert.equal(st.codigo, "quitado");
  assert.equal(st.rotulo, "Sem saldo devedor");
  assert.equal(st.diasSemPagar, 0);
  assert.equal(st.atrasada, false);
  assert.equal(st.textoDividaAntiga, "");
});

test("pagamento feito hoje marca 0 dias e texto 'hoje'", () => {
  const cliente = {
    nome: "Pagou Hoje",
    saldoDevedor: 200,
    historico: [
      { tipo: "divida", peca: "Tela", valor: 300, ts: AGORA - 40 * DIA_MS },
      { tipo: "pagamento", peca: "Pagamento", valor: 100, ts: AGORA - 2 * 3600000 },
    ],
  };

  const st = resumoStatusFiado(cliente, AGORA);

  assert.equal(st.codigo, "pagando");
  assert.equal(st.diasSemPagar, 0);
  assert.equal(st.ultimoPagamento.dias, 0);
  assert.match(st.textoUltimoPagamento, /^Último pgto: hoje \(R\$\s?100,00\)$/);
});

test("compras e pagamentos fora de ordem cronológica respeitam a data real", () => {
  const cliente = {
    nome: "Fora de Ordem",
    saldoDevedor: 100,
    historico: [
      { tipo: "divida", peca: "Compra recente", valor: 100, ts: AGORA - 1 * DIA_MS },
      { tipo: "pagamento", peca: "Pgto antigo", valor: 50, ts: AGORA - 25 * DIA_MS },
      { tipo: "divida", peca: "Compra antiga", valor: 200, ts: AGORA - 45 * DIA_MS },
      { tipo: "pagamento", peca: "Pgto recente", valor: 150, ts: AGORA - 2 * DIA_MS },
    ],
  };

  const st = resumoStatusFiado(cliente, AGORA);

  assert.equal(st.codigo, "em_dia");
  assert.equal(st.atrasada, false);
  assert.equal(st.diasDividaAntiga, 1);
  assert.equal(st.ultimoPagamento.valor, 150);
  assert.equal(st.ultimoPagamento.dias, 2);
});

test("valores decimais em centavos não sofrem erro de ponto flutuante na quitação", () => {
  const hist = [
    { tipo: "divida", peca: "Item 1", valor: 10.1, ts: AGORA - 30 * DIA_MS },
    { tipo: "divida", peca: "Item 2", valor: 20.2, ts: AGORA - 20 * DIA_MS },
    { tipo: "divida", peca: "Item 3", valor: 30.3, ts: AGORA - 1 * DIA_MS },
    { tipo: "pagamento", peca: "Pgto 1", valor: 10.1, ts: AGORA - 15 * DIA_MS },
    { tipo: "pagamento", peca: "Pgto 2", valor: 20.2, ts: AGORA - 2 * DIA_MS },
  ];

  const desde = dividaMaisAntigaFiado(hist);
  assert.equal(desde, AGORA - 1 * DIA_MS);

  const stQuitadoComResiduo = resumoStatusFiado({
    nome: "Resíduo Float",
    saldoDevedor: 0.001,
    historico: hist,
  }, AGORA);
  assert.equal(stQuitadoComResiduo.codigo, "quitado");
  assert.equal(stQuitadoComResiduo.atrasada, false);
});

test("datas inválidas ou ausentes não geram atraso falso nem 'hoje' falso", () => {
  assert.equal(tsDeFiado({ data: "32/13/2026 10:00:00" }), 0);
  assert.equal(tsDeFiado({ data: "sem-data" }), 0);
  assert.ok(tsDeFiado({ data: "25/11/2026" }) > 0);
  assert.ok(tsDeFiado({ data: "25/11/2026, 14:30" }) > 0);

  const clienteSemData = {
    nome: "Sem Data",
    saldoDevedor: 150,
    historico: [
      { tipo: "divida", peca: "Serviço", valor: 200, data: "invalida" },
      { tipo: "pagamento", peca: "Pagamento", valor: 50, data: "" },
    ],
  };

  const st = resumoStatusFiado(clienteSemData, AGORA);
  assert.equal(st.atrasada, false);
  assert.equal(st.semanas, 0);
  assert.equal(st.textoDividaAntiga, "");
  assert.equal(st.pagandoAosPoucos, false);
  assert.equal(st.ultimoPagamento.dias, null);
  assert.match(st.textoUltimoPagamento, /\(sem data\)$/);
});

test("histórico em formato objeto (Firebase) e cliente quitado com histórico desbalanceado", () => {
  const ult = ultimoPagamentoFiado({
    p1: { tipo: "pagamento", valor: 40, ts: AGORA - 10 * DIA_MS },
    p2: { tipo: "pagamento", valor: 60, ts: AGORA - 3 * DIA_MS },
  }, AGORA);
  assert.equal(ult.valor, 60);
  assert.equal(ult.dias, 3);

  const stQuitado = resumoStatusFiado({
    nome: "Quitado Manual",
    saldoDevedor: 0,
    historico: {
      d1: { tipo: "divida", peca: "Capa", valor: 100, ts: AGORA - 50 * DIA_MS },
    },
  }, AGORA);
  assert.equal(stQuitado.codigo, "quitado");
  assert.equal(stQuitado.atrasada, false);
  assert.equal(stQuitado.semanas, 0);
  assert.equal(stQuitado.textoDividaAntiga, "");
});
