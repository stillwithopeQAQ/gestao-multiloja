import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, "../regras_firebase.proposta.json");

// Expressões reutilizáveis compatíveis com Firebase Realtime Database Security Rules.
// Revogação imediata inclusive para ID tokens já emitidos via auth.token.auth_time.
const SESSAO_OK = [
  "auth != null",
  "(!root.child('sessao_controle/revogadoAntesDe').exists() || auth.token.auth_time >= root.child('sessao_controle/revogadoAntesDe').val())",
  "(!root.child('sessao_controle/usuarios/' + auth.uid + '/revogadoAntesDe').exists() || auth.token.auth_time >= root.child('sessao_controle/usuarios/' + auth.uid + '/revogadoAntesDe').val())",
  "root.child('sessao_controle/usuarios/' + auth.uid + '/ativo').val() != false",
  "root.child('acesso_controle/usuarios/' + auth.uid + '/ativo').val() != false",
].join(" && ");

const IS_DAVI = `(${SESSAO_OK} && auth.token.email == 'davi@calvincell.app')`;
const IS_CALVIN = `(${SESSAO_OK} && auth.token.email == 'calvin@calvincell.app')`;
const IS_ADMIN = `(${IS_DAVI} || ${IS_CALVIN})`;

// Recuperação administrativa: mesmo se acesso_controle/usuarios/<uid> for corrompido,
// davi (sempre) e calvin (se não desativado explicitamente) recuperam o acesso com login novo.
const ADMIN_RECUPERAVEL = [
  "auth != null",
  "(!root.child('sessao_controle/revogadoAntesDe').exists() || auth.token.auth_time >= root.child('sessao_controle/revogadoAntesDe').val())",
  "(!root.child('sessao_controle/usuarios/' + auth.uid + '/revogadoAntesDe').exists() || auth.token.auth_time >= root.child('sessao_controle/usuarios/' + auth.uid + '/revogadoAntesDe').val())",
  "(auth.token.email == 'davi@calvincell.app' || (auth.token.email == 'calvin@calvincell.app' && root.child('sessao_controle/usuarios/' + auth.uid + '/ativo').val() != false))",
].join(" && ");

const IS_OPERACIONAL_TOTAL = [
  SESSAO_OK,
  "(auth.token.email == 'marcelo@calvincell.app' || auth.token.email == 'vitoria@calvincell.app' || auth.token.email == 'viviane@calvincell.app')",
  "(!root.child('acesso_controle/usuarios/' + auth.uid + '/papel').exists() || root.child('acesso_controle/usuarios/' + auth.uid + '/papel').val() == 'operacional_total')",
].join(" && ");

const IS_FULL_OP = `(${IS_ADMIN} || (${IS_OPERACIONAL_TOTAL}))`;

// Contas pessoais limitadas (acesso no celular / fora do posto): somente caixa básico da própria loja,
// zero fiado, zero relatórios/faturamento: juan=Loja 1 (Shopping), jota=Loja 1 (Shopping), laryssa=Loja 2 (Atacado).
const IS_CAIXA_BASICO_PESSOAL = [
  SESSAO_OK,
  "(auth.token.email == 'jota@calvincell.app' || auth.token.email == 'juan@calvincell.app' || auth.token.email == 'laryssa@calvincell.app' || root.child('acesso_controle/usuarios/' + auth.uid + '/papel').val() == 'caixa_basico')",
].join(" && ");

const LOJA_CAIXA_PESSOAL_OK = (lojaExpr) =>
  `(` +
  `((auth.token.email == 'juan@calvincell.app' || auth.token.email == 'jota@calvincell.app') && ${lojaExpr} == '1' && (!root.child('acesso_controle/usuarios/' + auth.uid + '/lojas').exists() || root.child('acesso_controle/usuarios/' + auth.uid + '/lojas/1').val() == true))` +
  ` || (auth.token.email == 'laryssa@calvincell.app' && ${lojaExpr} == '2' && (!root.child('acesso_controle/usuarios/' + auth.uid + '/lojas').exists() || root.child('acesso_controle/usuarios/' + auth.uid + '/lojas/2').val() == true))` +
  ` || (auth.token.email != 'juan@calvincell.app' && auth.token.email != 'jota@calvincell.app' && auth.token.email != 'laryssa@calvincell.app' && root.child('acesso_controle/usuarios/' + auth.uid + '/lojas/' + ${lojaExpr}).val() == true)` +
  `)`;

// Postos (Atacado e Shopping): caixa, fiado e estoque da respectiva loja com identificação obrigatória do operador
// da lista cadastrada (sem senha/PIN por ação — decisão de Davi em 09/12 09:30), SEM relatórios e SEM faturamento da empresa.
const IS_POSTO = `(${SESSAO_OK} && (auth.token.email == 'shopping@calvincell.app' || auth.token.email == 'atacado@calvincell.app'))`;

const IS_POSTO_LOJA = (lojaExpr) =>
  `(${SESSAO_OK} && ((${lojaExpr} == '1' && auth.token.email == 'shopping@calvincell.app') || (${lojaExpr} == '2' && auth.token.email == 'atacado@calvincell.app')))`;

const PODE_LOJA_BASICO = (lojaExpr) =>
  `((${lojaExpr} == '1' || ${lojaExpr} == '2') && (${IS_FULL_OP} || ${IS_POSTO_LOJA(lojaExpr)} || ((${IS_CAIXA_BASICO_PESSOAL}) && ${LOJA_CAIXA_PESSOAL_OK(lojaExpr)})))`;

const PODE_LOJA_CAIXA_PESSOAL = (lojaExpr) =>
  `((${lojaExpr} == '1' || ${lojaExpr} == '2') && (${IS_CAIXA_BASICO_PESSOAL}) && ${LOJA_CAIXA_PESSOAL_OK(lojaExpr)})`;

// Nos postos (shopping/atacado), toda movimentação exige operador selecionado da lista cadastrada (funcionarios/$operadorId).
const OPERADOR_LISTA_VALIDO = (postoLit) => {
  const ref = "root.child('funcionarios/' + newData.child('operadorId').val())";
  return [
    `newData.child('posto').val() == '${postoLit}'`,
    "newData.child('operadorId').isString()",
    "newData.child('operadorId').val().length > 0",
    `${ref}.exists()`,
    `${ref}.child('nome').isString()`,
    `newData.child('operadorNome').val() == ${ref}.child('nome').val()`,
  ].join(" && ");
};

const OPERADOR_AUDITORIA_OK = (lojaExpr) =>
  `(newData.child('criadorUid').val() == auth.uid && newData.child('operadorUid').val() == auth.uid && (` +
  `(auth.token.email == 'shopping@calvincell.app' && ${lojaExpr} == '1' && ${OPERADOR_LISTA_VALIDO("shopping")})` +
  ` || (auth.token.email == 'atacado@calvincell.app' && ${lojaExpr} == '2' && ${OPERADOR_LISTA_VALIDO("atacado")})` +
  ` || (auth.token.email != 'shopping@calvincell.app' && auth.token.email != 'atacado@calvincell.app' && newData.child('posto').val() == 'pessoal' && newData.child('operadorNome').isString() && newData.child('operadorNome').val().length > 0)` +
  `))`;

const IS_CHOPP = `(${SESSAO_OK} && (auth.token.email == 'calvin@calvincell.app' || auth.token.email == 'chopp@calvincell.app' || auth.token.email == 'davi@calvincell.app'))`;

// Consultas limitadas por loja. Uma leitura sem filtro continua exclusiva da gestão.
const leituraLoja = (permite) =>
  `${IS_FULL_OP} || (query.orderByChild == 'loja' && ${permite("query.equalTo")})`;
const somenteAtacado = loja => `(${loja} == '2' && ${IS_POSTO_LOJA("'2'")})`;
const mesmaLoja = "(!data.exists() || data.child('loja').val() == newData.child('loja').val())";
const registrosLoja = (permite, apagarEntrega = false) => ({
  ".indexOn": ["loja"],
  ".read": leituraLoja(permite),
  $id: {
    ".read": permite("data.child('loja').val()"),
    ".write": `${IS_FULL_OP} || (newData.exists() && ${mesmaLoja} && ${permite("newData.child('loja').val()")} && (data.exists() || ${OPERADOR_AUDITORIA_OK("newData.child('loja').val()")}))` +
        (apagarEntrega ? ` || (!newData.exists() && !data.hasChild('vendaId') && ${somenteAtacado("data.child('loja').val()")})` : ""),
  },
});

// Só recuperar um turno já existente se a abertura tem timestamp
// do servidor de hoje (São Paulo, UTC-3).
const turnoDestino = "root.child('caixa_turno/' + $loja + '/' + newData.child('dia').val())";
const aberturaHoje = `${turnoDestino}.child('abertura/ts').isNumber() && ${turnoDestino}.child('abertura/ts').val() >= now - ((now - 10800000) % 86400000) && ${turnoDestino}.child('abertura/ts').val() <= now`;

const TURNO_ATIVO = `${PODE_LOJA_BASICO("$loja")} && $dia.matches(/^\\d{4}-\\d{2}-\\d{2}$/) && root.child('caixa_turno_ativo/' + $loja + '/dia').val() == $dia`;
const rules = {
  rules: {
    ".read": false,
    ".write": false,

    acesso_controle: {
      ".read": ADMIN_RECUPERAVEL,
      ".write": ADMIN_RECUPERAVEL,
      usuarios: {
        $uid: {
          ".read": `${ADMIN_RECUPERAVEL} || (auth != null && auth.uid == $uid)`,
          ".write": ADMIN_RECUPERAVEL,
          ".validate":
            "newData.exists() && newData.hasChildren(['login', 'email', 'papel', 'ativo']) && newData.child('login').isString() && newData.child('email').isString() && newData.child('papel').isString() && newData.child('ativo').isBoolean() && !(newData.child('email').val() == 'davi@calvincell.app' && newData.child('ativo').val() == false)",
        },
      },
    },

    sessao_controle: {
      revogadoAntesDe: {
        ".read": "auth != null",
        ".write": ADMIN_RECUPERAVEL,
        ".validate": "newData.isNumber() && newData.val() > 0",
      },
      versao: {
        ".read": "auth != null",
        ".write": ADMIN_RECUPERAVEL,
        ".validate": "newData.isNumber() && newData.val() >= 1",
      },
      motivo: {
        ".read": ADMIN_RECUPERAVEL,
        ".write": ADMIN_RECUPERAVEL,
        ".validate": "newData.isString()",
      },
      porUid: {
        ".read": ADMIN_RECUPERAVEL,
        ".write": ADMIN_RECUPERAVEL,
        ".validate": "newData.isString() && newData.val() == auth.uid",
      },
      atualizadoEm: {
        ".read": "auth != null",
        ".write": ADMIN_RECUPERAVEL,
        ".validate": "newData.isNumber() && newData.val() == now",
      },
      usuarios: {
        ".read": ADMIN_RECUPERAVEL,
        $uid: {
          ".read": `${ADMIN_RECUPERAVEL} || (auth != null && auth.uid == $uid)`,
          ".write": ADMIN_RECUPERAVEL,
          ".validate":
            "newData.exists() && (!newData.hasChild('ativo') || newData.child('ativo').isBoolean()) && (!newData.hasChild('revogadoAntesDe') || newData.child('revogadoAntesDe').isNumber()) && !(root.child('acesso_controle/usuarios/' + $uid + '/email').val() == 'davi@calvincell.app' && newData.child('ativo').val() == false)",
        },
      },
    },

    // Catálogo público de caixa por loja: sem custo, sem margem, isolado por loja.
    // Contas pessoais limitadas (Jota/Juan/Laryssa) leem apenas a própria loja e só decrementam quantidade na venda.
    // Postos (Shopping/Atacado) e operacional total mantêm o catálogo da própria loja sincronizado com o estoque.
    catalogo_caixa: {
      $loja: {
        ".read": PODE_LOJA_BASICO("$loja"),
        ".write": IS_FULL_OP,
        $id: {
          ".write": `${IS_POSTO_LOJA("$loja")} && newData.exists()`,
          ".validate":
            "newData.hasChildren(['nome', 'quantidade', 'preco', 'loja']) && newData.child('loja').val() == $loja && newData.child('nome').isString() && newData.child('nome').val().length > 0 && newData.child('preco').isNumber() && newData.child('preco').val() >= 0 && newData.child('quantidade').isNumber() && newData.child('quantidade').val() >= 0 && newData.child('quantidade').val() % 1 === 0 && !newData.hasChild('custo') && !newData.hasChild('margem')",
          quantidade: {
            ".write": `${PODE_LOJA_BASICO("$loja")} && data.exists() && newData.isNumber() && newData.val() >= 0 && newData.val() < data.val() && newData.val() % 1 === 0`,
          },
        },
      },
    },

    // Ponteiro monotônico do turno ativo por loja: impede que postos e contas limitadas consultem dias anteriores/faturamento histórico.
    caixa_turno_ativo: {
      $loja: {
        ".read": PODE_LOJA_BASICO("$loja"),
        ".write": `${IS_FULL_OP} || (${PODE_LOJA_BASICO("$loja")} && newData.exists() && (!data.child('dia').exists() || newData.child('dia').val() > data.child('dia').val()) && (!${turnoDestino}.exists() || (${aberturaHoje})))`,
        ".validate":
          "newData.hasChildren(['dia', 'loja', 'ts']) && newData.child('loja').val() == $loja && ($loja == '1' || $loja == '2') && newData.child('dia').isString() && newData.child('dia').val().matches(/^\\d{4}-\\d{2}-\\d{2}$/) && newData.child('ts').val() == now",
      },
    },

    // Operação do caixa particionada por loja e dia: postos e contas limitadas leem somente o turno ativo da própria loja.
    caixa_turno: {
      ".read": IS_FULL_OP,
      $loja: {
        ".read": IS_FULL_OP,
        $dia: {
          ".read": `${IS_FULL_OP} || (${somenteAtacado("$loja")} && ${TURNO_ATIVO})`,
          abertura: {
            ".read": TURNO_ATIVO,
            ".write": `${PODE_LOJA_BASICO("$loja")} && (${IS_FULL_OP} || root.child('caixa_turno_ativo/' + $loja + '/dia').val() == $dia) && !data.exists() && newData.exists() && ${OPERADOR_AUDITORIA_OK("$loja")}`,
            ".validate":
              "newData.hasChildren(['loja', 'dia', 'data', 'valor', 'ts', 'operadorUid', 'operadorNome', 'posto', 'criadorUid', 'operacaoId']) && newData.child('loja').val() == $loja && newData.child('dia').val() == $dia && newData.child('valor').isNumber() && newData.child('valor').val() >= 0 && newData.child('ts').val() == now && newData.child('operacaoId').isString() && newData.child('operacaoId').val().length > 0",
          },
          reaberturas: {
            ".read": TURNO_ATIVO,
            $id: {
              ".write": `${IS_FULL_OP} && !data.exists() && newData.exists()`,
              ".validate":
                "newData.hasChildren(['loja', 'dia', 'data', 'ts', 'operadorUid', 'operadorNome', 'criadorUid', 'operacaoId']) && newData.child('loja').val() == $loja && newData.child('operadorUid').val() == auth.uid && newData.child('criadorUid').val() == auth.uid && newData.child('ts').val() == now",
            },
          },
          vendas: {
            ".indexOn": ["temFiado"],
            ".read": `${TURNO_ATIVO} && query.orderByChild == 'temFiado' && query.equalTo === false`,
            $id: {
              ".read": `${TURNO_ATIVO} && data.child('temFiado').val() == false && data.child('tipo').val() != 'fiado'`,
              ".write":
                `(${IS_FULL_OP} && ((!data.exists() && newData.exists()) || (data.exists() && newData.exists() && data.child('status').val() == 'ativa' && newData.child('status').val() == 'cancelada' && newData.child('valor').val() == data.child('valor').val() && newData.child('loja').val() == data.child('loja').val() && newData.child('ts').val() == data.child('ts').val() && newData.child('canceladaPorUid').val() == auth.uid)))` +
                ` || (${IS_POSTO_LOJA("$loja")} && root.child('caixa_turno_ativo/' + $loja + '/dia').val() == $dia && !data.exists() && newData.exists() && newData.child('status').val() == 'ativa' && !newData.hasChild('custoTotal') && newData.child('tipo').val() != 'vale' && newData.child('temVale').val() != true && ($loja == '2' || (newData.child('tipo').val() != 'fiado' && newData.child('temFiado').val() != true && !newData.hasChild('entregaId'))) && ${OPERADOR_AUDITORIA_OK("$loja")})` +
                ` || (${PODE_LOJA_CAIXA_PESSOAL("$loja")} && root.child('caixa_turno_ativo/' + $loja + '/dia').val() == $dia && !data.exists() && newData.exists() && newData.child('status').val() == 'ativa' && newData.child('tipo').val() != 'fiado' && newData.child('tipo').val() != 'vale' && newData.child('temFiado').val() != true && newData.child('temVale').val() != true && !newData.hasChild('entregaId') && newData.child('itens').hasChildren() && newData.child('descontoEspecial').val() != true && !newData.hasChild('custoTotal') && ${OPERADOR_AUDITORIA_OK("$loja")})`,
              itens: {
                $item: {
                  ".validate": `!newData.hasChild('custo') && (${IS_FULL_OP} || ${IS_POSTO} || (newData.child('produtoId').isString() && newData.child('preco').isNumber() && newData.child('preco').val() == root.child('catalogo_caixa/' + $loja + '/' + newData.child('produtoId').val() + '/preco').val() && newData.child('quantidade').isNumber() && newData.child('quantidade').val() > 0))`,
                },
              },
              pagamentos: {
                $pag: {
                  ".validate": `${IS_FULL_OP} || (newData.child('tipo').val() != 'vale' && (newData.child('tipo').val() != 'fiado' || ${somenteAtacado("$loja")}))`,
                },
              },
              ".validate":
                "newData.hasChildren(['valor', 'loja', 'data', 'status', 'tipo', 'ts', 'operadorUid', 'operadorNome', 'posto', 'criadorUid', 'operacaoId']) && newData.child('loja').val() == $loja && newData.child('valor').isNumber() && newData.child('valor').val() >= 0 && (newData.child('status').val() == 'ativa' || newData.child('status').val() == 'cancelada') && (data.exists() || newData.child('ts').val() == now) && newData.child('operacaoId').isString() && newData.child('operacaoId').val().length > 0 && !newData.hasChild('custoTotal')",
            },
          },
          fiado_recebimentos: {
            $id: {
              ".write": `(${IS_FULL_OP} || (${somenteAtacado("$loja")} && root.child('caixa_turno_ativo/' + $loja + '/dia').val() == $dia)) && ($loja == '1' || $loja == '2') && !data.exists() && newData.exists() && ${OPERADOR_AUDITORIA_OK("$loja")}`,
              ".validate":
                "newData.hasChildren(['valor', 'forma', 'loja', 'posto', 'operadorUid', 'operadorNome', 'criadorUid', 'operacaoId', 'ts', 'data', 'tipo']) && newData.child('loja').val() == $loja && newData.child('operadorUid').val() == auth.uid && newData.child('valor').isNumber() && (newData.child('tipo').val() == 'recebimento_fiado' || newData.child('tipo').val() == 'estorno_recebimento_fiado') && newData.child('ts').val() == now",
            },
          },
          fechamentos: {
            ".read": TURNO_ATIVO,
            $id: {
              ".write": `${PODE_LOJA_BASICO("$loja")} && (${IS_FULL_OP} || root.child('caixa_turno_ativo/' + $loja + '/dia').val() == $dia) && !data.exists() && newData.exists() && ${OPERADOR_AUDITORIA_OK("$loja")}`,
              ".validate":
                "newData.hasChildren(['loja', 'dia', 'data', 'esperado', 'dinheiroContado', 'divergencia', 'ts', 'operadorUid', 'operadorNome', 'posto', 'criadorUid', 'operacaoId']) && newData.child('loja').val() == $loja && newData.child('dia').val() == $dia && newData.child('dinheiroContado').isNumber() && newData.child('dinheiroContado').val() >= 0 && newData.child('ts').val() == now",
            },
          },
        },
      },
    },

    // Ledger append-only de movimentações e correções rastreáveis de fiado.
    // Permitido para operacional total/admins e posto Atacado (Loja 2) com seleção obrigatória do operador cadastrado.
    // Bloqueado para posto Shopping (não possui setor Fiado) e contas pessoais limitadas (Jota, Juan, Laryssa).
    fiado_movimentos: {
      ".read": IS_FULL_OP,
      $clienteId: {
        ".read": somenteAtacado("root.child('clientes_fiado/' + $clienteId + '/loja').val()"),
        $movId: {
          ".write": `(${IS_FULL_OP} || (newData.child('loja').val() == '2' && ${IS_POSTO_LOJA("'2'")})) && !data.exists() && newData.exists() && ${OPERADOR_AUDITORIA_OK("newData.child('loja').val()")}`,
          ".validate":
            "newData.hasChildren(['clienteId', 'tipo', 'acao', 'valor', 'loja', 'posto', 'operadorUid', 'operadorNome', 'operadorEmail', 'criadorUid', 'operacaoId', 'ts', 'data']) && newData.child('clienteId').val() == $clienteId && (newData.child('loja').val() == '1' || newData.child('loja').val() == '2') && newData.child('operadorUid').val() == auth.uid && newData.child('operadorEmail').val() == auth.token.email && newData.child('operadorNome').isString() && newData.child('operadorNome').val().length > 0 && newData.child('valor').isNumber() && newData.child('valor').val() > 0 && newData.child('ts').val() == now && (newData.child('posto').val() == 'atacado' || newData.child('posto').val() == 'shopping' || newData.child('posto').val() == 'pessoal') && (newData.child('tipo').val() == 'divida' || newData.child('tipo').val() == 'pagamento' || newData.child('tipo').val() == 'estorno_divida' || newData.child('tipo').val() == 'estorno_pagamento' || newData.child('tipo').val() == 'ajuste') && newData.child('operacaoId').isString() && newData.child('operacaoId').val().length > 0",
        },
      },
    },

    // Fiado: liberado para operacional total/admins e postos (com operador obrigatório da lista cadastrada).
    // Estritamente bloqueado para contas pessoais limitadas (Jota, Juan, Laryssa).
    // Histórico anterior imutável (append-only) e clientes nunca podem ser apagados.
    clientes_fiado: {
      ".indexOn": ["loja"],
      ".read": leituraLoja(somenteAtacado),
      $id: {
        ".read": somenteAtacado("data.child('loja').val()"),
        ".write": `(${IS_FULL_OP} || (newData.child('loja').val() == '2' && ${IS_POSTO_LOJA("'2'")})) && !data.exists() && newData.exists()`,
        ".validate":
          "newData.exists() && newData.hasChildren(['nome', 'loja', 'saldoDevedor']) && newData.child('nome').isString() && newData.child('nome').val().length > 0 && (newData.child('loja').val() == '1' || newData.child('loja').val() == '2') && newData.child('saldoDevedor').isNumber() && newData.child('saldoDevedor').val() >= 0",
        saldoDevedor: {
          ".write": `(${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}) && newData.isNumber() && newData.val() >= 0`,
        },
        valesHist: {
          $idVale: {
            ".write": `(${IS_FULL_OP} || ${somenteAtacado("data.parent().parent().child('loja').val()")}) && !data.exists() && newData.exists()`,
            ".validate": "newData.child('valor').isNumber() && newData.child('valor').val() > 0 && newData.child('ts').val() == now && newData.child('operadorUid').val() == auth.uid && newData.child('anterior').val() == (data.parent().parent().child('vale').exists() ? data.parent().parent().child('vale').val() : 0)",
          },
        },
        vale: {
          ".write": `(${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}) && newData.isNumber() && newData.val() >= 0`,
        },
        ultimoContatoFiado: {
          ".write": `(${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}) && newData.exists()`,
        },
        devolucoesAplicadas: {
          $devId: {
            ".write": `(${IS_FULL_OP} || ${somenteAtacado("data.parent().parent().child('loja').val()")}) && !data.exists() && newData.exists()`,
          },
        },
        nome: {
          ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}`,
          ".validate": "newData.isString() && newData.val().length > 0",
        },
        endereco: { ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}` },
        telefone: { ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}` },
        observacoes: { ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}` },
        vencimento: { ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}` },
        limite: { ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}` },
        atualizadoEm: {
          ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}`,
          ".validate": "newData.isNumber() && newData.val() == now",
        },
        atualizadoPorUid: {
          ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}`,
          ".validate": "newData.isString() && newData.val() == auth.uid",
        },
        atualizadoPorNome: {
          ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}`,
          ".validate": "newData.isString() && newData.val().length > 0",
        },
        atualizadoPosto: {
          ".write": `${IS_FULL_OP} || ${somenteAtacado("data.parent().child('loja').val()")}`,
          ".validate": "newData.val() == 'pessoal' || newData.val() == 'atacado' || newData.val() == 'shopping'",
        },
        estornosAplicados: {
          $refId: {
            ".write": `(${IS_FULL_OP} || ${somenteAtacado("data.parent().parent().child('loja').val()")}) && !data.exists() && newData.exists()`,
            ".validate": "newData.isString() && newData.val().length > 0",
          },
        },
        historico: {
          $idx: {
            ".write": `(${IS_FULL_OP} || ${somenteAtacado("data.parent().parent().child('loja').val()")}) && !data.exists() && newData.exists() && ${OPERADOR_AUDITORIA_OK("data.parent().parent().child('loja').val()")}`,
            ".validate":
              "(!newData.hasChild('anterior') || newData.child('anterior').val() == data.parent().parent().child('saldoDevedor').val()) && newData.hasChildren(['tipo', 'valor', 'data', 'ts', 'operadorUid', 'operadorNome', 'criadorUid', 'posto']) && newData.child('operadorUid').val() == auth.uid && newData.child('valor').isNumber() && newData.child('valor').val() > 0 && newData.child('ts').val() == now",
          },
        },
      },
    },

    // Estoque completo: operacional total, admins e postos (cada posto edita apenas produtos da própria loja, sem excluir).
    // Contas pessoais limitadas (Jota, Juan, Laryssa) não leem produtos (apenas decrementam quantidade na venda da própria loja).
    produtos: {
      ".read": IS_FULL_OP,
      ".write": IS_FULL_OP,
      $id: {
        ".write": `${IS_FULL_OP} || (${IS_POSTO_LOJA("newData.child('loja').val()")} && newData.exists() && ${mesmaLoja} && newData.child('custo').val() == data.child('custo').val() && newData.child('margem').val() == data.child('margem').val())`,
        ".validate": "newData.hasChildren(['nome', 'quantidade', 'preco', 'loja'])",
        conferenciaEstoque: {
          ".validate": "newData.child('operacaoId').isString() && (newData.child('operacaoId').val() == data.child('operacaoId').val() || (newData.child('anterior').val() == data.parent().child('quantidade').val() && newData.child('saldo').val() == newData.parent().child('quantidade').val()))",
        },
        devolucoesAplicadas: {
          $dev: {
            ".read": IS_POSTO_LOJA("data.parent().parent().child('loja').val()"),
            ".validate": "newData.val() == true",
          },
        },
        nome: { ".validate": "newData.isString() && newData.val().length > 0" },
        categoria: { ".validate": "newData.isString()" },
        quantidade: {
          ".read": PODE_LOJA_BASICO("data.parent().child('loja').val()"),
          ".write": `${PODE_LOJA_BASICO("data.parent().child('loja').val()")} && data.exists() && newData.isNumber() && newData.val() >= 0 && newData.val() < data.val() && newData.val() % 1 === 0`,
          ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() % 1 === 0",
        },
        preco: { ".validate": "newData.isNumber() && newData.val() >= 0" },
        custo: { ".validate": "newData.isNumber() && newData.val() >= 0" },
        minimo: { ".validate": "newData.isNumber() && newData.val() >= 0" },
        loja: {
          ".validate":
            "newData.val() === '1' || newData.val() === '2' || newData.val() === 1 || newData.val() === 2",
        },
      },
    },

    // Coleções históricas/agregadas de faturamento e relatórios: bloqueadas no servidor para postos E contas pessoais limitadas.
    vendas: {
      ".read": IS_FULL_OP,
      $id: {
        ".write": `${IS_FULL_OP} && ((!data.exists() && newData.exists()) || (data.exists() && newData.exists() && data.child('status').val() == 'ativa' && newData.child('status').val() == 'cancelada' && newData.child('valor').val() == data.child('valor').val() && newData.child('loja').val() == data.child('loja').val() && newData.child('canceladaPorUid').val() == auth.uid))`,
        ".validate": "data.exists() || newData.hasChildren(['valor', 'loja', 'data'])",
        valor: { ".validate": "newData.isNumber() && newData.val() >= 0" },
        loja: {
          ".validate":
            "newData.val() === '1' || newData.val() === '2' || newData.val() === 1 || newData.val() === 2",
        },
        status: { ".validate": "newData.val() === 'ativa' || newData.val() === 'cancelada'" },
      },
    },

    estornos_vendas: {
      ".read": IS_FULL_OP,
      $vendaId: {
        ".write": `${IS_FULL_OP} && !data.exists() && newData.exists()`,
        ".validate":
          "newData.hasChildren(['vendaId', 'loja', 'operadorUid', 'operadorNome', 'ts']) && newData.child('vendaId').val() == $vendaId && newData.child('operadorUid').val() == auth.uid && newData.child('ts').val() == now",
      },
    },

    devolucoes: {
      ".indexOn": ["loja"],
      ".read": leituraLoja(PODE_LOJA_BASICO),
      $id: {
        ".read": PODE_LOJA_BASICO("data.child('loja').val()"),
        ".write": `${mesmaLoja} && (${IS_FULL_OP} || ${PODE_LOJA_BASICO("newData.child('loja').val()")}) && ((!data.exists() && newData.exists()) || (data.exists() && newData.exists() && data.child('status').val() == 'pendente' && newData.child('status').val() == 'concluida'))`,
        ".validate": "data.exists() || newData.hasChildren(['produto', 'quantidade', 'loja', 'data'])",
        valor: { ".validate": "newData.isNumber() && newData.val() >= 0" },
        quantidade: { ".validate": "newData.isNumber() && newData.val() > 0" },
        loja: {
          ".validate":
            "newData.val() === '1' || newData.val() === '2' || newData.val() === 1 || newData.val() === 2",
        },
      },
    },

    caixa_movimentos: {
      ".read": IS_FULL_OP,
      $id: {
        ".write": `${IS_FULL_OP} && !data.exists() && newData.exists()`,
        ".validate": "newData.hasChildren(['tipo', 'valor', 'loja', 'data'])",
        valor: { ".validate": "newData.isNumber() && newData.val() >= 0" },
        loja: {
          ".validate":
            "newData.val() === '1' || newData.val() === '2' || newData.val() === 1 || newData.val() === 2",
        },
      },
    },

    despesas: registrosLoja(IS_POSTO_LOJA),

    fechamentos: {
      ".read": IS_FULL_OP,
      $id: {
        ".write": `${IS_FULL_OP} && !data.exists() && newData.exists()`,
      },
    },

    consertos: registrosLoja(PODE_LOJA_BASICO),
    pedidos: registrosLoja(PODE_LOJA_BASICO),
    entregas: registrosLoja(somenteAtacado, true),

    clientes: {
      ".read": IS_FULL_OP,
      ".write": IS_FULL_OP,
    },

    // Lista de funcionários cadastrados: leitura liberada para postos selecionarem o operador obrigatório; escrita exclusiva de admins.
    funcionarios: {
      ".read": `${IS_FULL_OP} || ${IS_POSTO}`,
      ".write": IS_ADMIN,
    },

    categorias: {
      ".read": `${IS_FULL_OP} || ${IS_POSTO}`,
      ".write": `${IS_FULL_OP} || ${IS_POSTO}`,
    },

    chopp_produtos: {
      ".read": IS_CHOPP,
      ".write": IS_CHOPP,
    },

    chopp_vendas: {
      ".read": IS_CHOPP,
      ".write": IS_CHOPP,
    },

    chopp_clientes: {
      ".read": IS_CHOPP,
      ".write": IS_CHOPP,
    },

    backups_indice: {
      lojas: {
        ".read": IS_ADMIN,
        ".write": IS_ADMIN,
      },
      chopp: {
        ".read": IS_ADMIN,
        ".write": IS_CHOPP,
      },
    },

    backups_dados: {
      lojas: {
        ".read": IS_ADMIN,
        ".write": IS_ADMIN,
      },
      chopp: {
        ".read": IS_ADMIN,
        ".write": IS_CHOPP,
      },
    },

    backups_controle: {
      lojas: {
        ".read": IS_ADMIN,
        ".write": IS_ADMIN,
      },
      chopp: {
        ".read": IS_ADMIN,
        ".write": IS_CHOPP,
      },
    },

    caramelo_diagnosticos: {
      ".read": IS_DAVI,
      $dia: {
        $id: {
          ".write": `${IS_FULL_OP} && $dia.matches(/^\\d{4}-\\d{2}-\\d{2}$/) && $id.matches(/^[-_A-Za-z0-9]{20}$/) && !data.exists() && newData.exists()`,
          ".validate": "newData.hasChildren(['loja', 'tipo', 'resultado'])",
          loja: { ".validate": "newData.isString() && (newData.val() == '1' || newData.val() == '2')" },
          tipo: {
            ".validate":
              "newData.isString() && (newData.val() == 'consulta' || newData.val() == 'lista' || newData.val() == 'atualizar' || newData.val() == 'filtros' || newData.val() == 'imagem' || newData.val() == 'multiplo' || newData.val() == 'fiado' || newData.val() == 'devolucao' || newData.val() == 'estoque' || newData.val() == 'venda')",
          },
          resultado: {
            ".validate":
              "newData.isString() && (newData.val() == 'roteado' || newData.val() == 'precisa_detalhes' || newData.val() == 'interrompido' || newData.val() == 'indisponivel' || newData.val() == 'erro' || newData.val() == 'previa_aberta' || newData.val() == 'confirmado' || newData.val() == 'cancelado' || newData.val() == 'falha_ao_salvar')",
          },
          $other: { ".validate": false },
        },
      },
    },

    caramelo_equipe: {
      $loja: {
        ".read": `${IS_FULL_OP} && ($loja == '1' || $loja == '2')`,
        $id: {
          ".write": `${IS_FULL_OP} && ($loja == '1' || $loja == '2') && newData.exists() && ((!data.exists() && newData.child('estado').val() == 'aberto' && auth.token.email == newData.child('autor').val() + '@calvincell.app') || (data.exists() && newData.child('autor').val() == data.child('autor').val() && newData.child('tipo').val() == data.child('tipo').val() && ((data.child('estado').val() == 'aberto' && ((newData.child('estado').val() == 'concluido' && (data.child('tipo').val() != 'alerta' || auth.token.email == data.child('autor').val() + '@calvincell.app') && auth.token.email == newData.child('concluidoPor').val() + '@calvincell.app') || (newData.child('estado').val() == 'em_revisao' && (data.child('tipo').val() == 'orcamento' || (data.child('tipo').val() == 'venda' && data.child('pago').val() != true)) && auth.token.email == newData.child('revisao').child('revisor').val() + '@calvincell.app' && newData.child('revisao').child('token').isString()))) || (data.child('estado').val() == 'em_revisao' && auth.token.email == newData.child('revisao').child('revisor').val() + '@calvincell.app' && (newData.child('estado').val() == 'aberto' || (newData.child('estado').val() == 'concluido' && auth.token.email == newData.child('concluidoPor').val() + '@calvincell.app' && newData.child('vendaId').isString()))))))`,
          ".validate":
            "newData.hasChildren(['tipo', 'titulo', 'autor', 'criado', 'estado']) && (newData.child('tipo').val() == 'agenda' || newData.child('tipo').val() == 'venda' || newData.child('tipo').val() == 'orcamento' || newData.child('tipo').val() == 'alerta') && newData.child('criado').isNumber() && newData.child('titulo').isString() && newData.child('titulo').val().length > 0 && newData.child('titulo').val().length <= 180",
        },
      },
    },

    // Logs de auditoria estritamente append-only (nenhum papel pode apagar ou reescrever).
    // Em postos (shopping/atacado), toda ação operacional exige operadorId cadastrado + operadorNome + posto + loja + ts do servidor.
    logs: {
      ".read": IS_DAVI,
      $id: {
        ".write": `${SESSAO_OK} && !data.exists() && newData.exists()`,
        ".validate":
          "newData.hasChildren(['ts', 'usuario', 'acao', 'operadorUid']) && auth.token.email == newData.child('usuario').val() + '@calvincell.app' && newData.child('operadorUid').val() == auth.uid && newData.child('ts').val() == now" +
          ` && ((auth.token.email != 'shopping@calvincell.app' && auth.token.email != 'atacado@calvincell.app') || newData.child('acao').val() == 'Entrou no sistema' || newData.child('acao').val() == 'Saiu do sistema' || (auth.token.email == 'shopping@calvincell.app' && ${OPERADOR_LISTA_VALIDO("shopping")}) || (auth.token.email == 'atacado@calvincell.app' && ${OPERADOR_LISTA_VALIDO("atacado")}))`,
      },
    },
  },
};

fs.writeFileSync(outPath, JSON.stringify(rules, null, 2) + "\n", "utf8");
console.log("Generated proposed RTDB rules:", outPath);
