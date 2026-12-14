/* Tarefas da equipe, contexto de peças e consultas operacionais do Caramelo. */
'use strict';

window.iniciarCarameloOperacao = ({ dialogo, mensagem, botao, acoes, tabela, selecionar, campoAssistente, copiar,
    normalizar, interpretar, consultar, produtosDaLoja, mostrarConsulta, abrirCarrinho, fecharJanela }) => {
    const nomeLoja = loja => loja === '2' ? 'Atacado' : 'Shopping';
    const nomes = { agenda: 'Compromisso', venda: 'Rascunho de venda', orcamento: 'Orçamento', alerta: 'Aviso de reposição' };
    const numeros = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5 };
    const dataBR = ts => new Date(ts).toLocaleDateString('pt-BR');
    const chave = () => usuarioAtual + ':' + lojaAtual;
    const autorizado = loja => Boolean(usuarioAtual && typeof CalvinAcessos !== 'undefined' && CalvinAcessos.podeUsarCaramelo() && ['1', '2'].includes(loja) && podeVer(loja));
    const ativo = sessao => dialogo.open && sessao === chave() && autorizado(lojaAtual);
    const ref = loja => db.ref('caramelo_equipe/' + loja);
    const ler = async loja => (await ref(loja).once('value')).val() || {};
    const novoId = () => Date.now() + '_' + Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');
    let foco = null;
    let ultimasVendas = [];
    let verificando = false;
    let proximaVerificacao = 0;
    let contaObservada;
    const observadores = new Map();
    const avisados = new Set();

    function amanha() {
        const data = new Date();
        data.setDate(data.getDate() + 1);
        return [data.getFullYear(), String(data.getMonth() + 1).padStart(2, '0'), String(data.getDate()).padStart(2, '0')].join('-');
    }

    function transacao(caminho, alterar) {
        return new Promise((resolve, reject) => caminho.transaction(alterar,
            (erro, ok) => erro ? reject(erro) : resolve(ok), false));
    }

    function codigoDaLoja(texto) {
        return /\bshopping\b/.test(texto) ? '1' : /\batacado\b/.test(texto) ? '2' : foco?.loja || lojaAtual;
    }

    function lembrar(linhas, loja, pedido) {
        if (linhas.length) foco = { ids: linhas.map(([id]) => id), loja, pedido };
    }

    function candidatos(texto, loja) {
        const pedido = interpretar(texto);
        if (pedido.palavras.length || (pedido.categoria && pedido.categoria !== foco?.pedido.categoria)) {
            return { pedido, linhas: consultar(produtosDaLoja(loja), pedido) };
        }
        if (!foco) return { pedido, linhas: [] };
        const linhas = loja === foco.loja ? produtosDaLoja(loja).filter(([id]) => foco.ids.includes(id))
            : consultar(produtosDaLoja(loja), foco.pedido);
        return { pedido: foco.pedido, linhas };
    }

    function painel(titulo, linhas = []) {
        const no = mensagem(titulo);
        no.classList.add('caramelo-agente', 'caramelo-operacao');
        if (linhas.length) {
            const lista = document.createElement('ul');
            lista.className = 'caramelo-agente-lista';
            for (const linha of linhas) {
                const item = document.createElement('li');
                item.textContent = linha;
                lista.append(item);
            }
            no.append(lista);
        }
        return no;
    }

    function executar(no, rotulo, sessao, acao) {
        const acaoBotao = botao(rotulo, async () => {
            if (!ativo(sessao) || acaoBotao.disabled) return;
            acaoBotao.disabled = true;
            try { await acao(); }
            catch { if (ativo(sessao)) mensagem('Não foi possível salvar ou consultar no sistema. Confira a conexão e tente novamente.'); }
            finally { acaoBotao.disabled = false; }
        });
        const barra = no.querySelector(':scope > .caramelo-agente-acoes');
        if (barra) barra.append(acaoBotao);
        else acoes(no, acaoBotao).className = 'caramelo-agente-acoes';
        return acaoBotao;
    }

    function formulario(titulo) {
        const no = painel(titulo);
        const campos = document.createElement('div');
        campos.className = 'assistente-campos';
        no.append(campos);
        return { no, campos };
    }

    async function gravar(loja, dados) {
        if (!autorizado(loja)) return false;
        await db.ref('caramelo_equipe/' + loja + '/' + novoId()).set({
            ...dados, autor: usuarioAtual, criado: Date.now(), estado: 'aberto',
        });
        return true;
    }

    function proximaData(campo) {
        return campo.reportValidity() ? new Date(campo.value + 'T23:59:59').getTime() : NaN;
    }

    function agendar(texto = '') {
        const sessao = chave(), loja = lojaAtual;
        const { no, campos } = formulario('Novo compromisso · ' + nomeLoja(loja));
        const titulo = campoAssistente(campos, 'titulo', 'Compromisso', { valor: texto, max: 160, obrigatorio: true });
        const data = campoAssistente(campos, 'quando', 'Data e hora', { tipo: 'datetime-local', valor: amanha() + 'T09:00', obrigatorio: true });
        executar(no, 'Salvar na agenda compartilhada', sessao, async () => {
            const quando = new Date(data.value).getTime();
            if (!titulo.reportValidity() || !titulo.value.trim() || !data.reportValidity() || !(quando > Date.now())) {
                mensagem('Informe o compromisso e uma data futura.');
                return;
            }
            if (await gravar(loja, { tipo: 'agenda', titulo: titulo.value.trim(), quando }) && ativo(sessao)) {
                no.remove();
                mensagem('Compromisso salvo para a equipe de ' + nomeLoja(loja) + '.');
            }
        });
    }

    async function reserva(loja, id, quantidade, quando, sessao) {
        const autor = usuarioAtual;
        const registro = novoId();
        const salvo = await transacao(db.ref('produtos/' + id), produto => {
            if (!ativo(sessao) || !produto || lojaDoProduto(produto) !== loja || produto.quantidade < quantidade ||
                statusEstoqueDemo(produto) === 'retirada' || quando <= Date.now()) return;
            produto.quantidade -= quantidade;
            produto.reservasCaramelo = { ...produto.reservasCaramelo, [registro]: { quantidade, quando, autor, criado: Date.now() } };
            return produto;
        });
        if (ativo(sessao)) mensagem(salvo ? 'Reserva confirmada até ' + dataBR(quando) + '. A quantidade saiu do saldo disponível e aparece em Para amanhã.'
            : 'O estoque mudou ou o prazo passou. Confira a peça e tente novamente.');
        return salvo;
    }

    async function liberar(loja, id, registro, somenteVencida = false) {
        return transacao(db.ref('produtos/' + id), produto => {
            const r = produto?.reservasCaramelo?.[registro];
            if (!autorizado(loja) || !r || lojaDoProduto(produto) !== loja || (somenteVencida && r.quando > Date.now())) return;
            produto.quantidade += r.quantidade;
            delete produto.reservasCaramelo[registro];
            return produto;
        });
    }

    function movimentar(tipo, texto, qtd, loja, prontoPago = false) {
        const sessao = chave();
        const { pedido, linhas } = candidatos(texto, loja);
        if (!linhas.length) return mensagem('Qual peça você quer usar? Informe o modelo e, se souber, a variante.');
        const { no, campos } = formulario((nomes[tipo] || 'Reserva') + ' · ' + nomeLoja(loja));
        const seletor = selecionar(linhas, 'Variante');
        const label = document.createElement('label');
        label.textContent = 'Variante';
        label.append(seletor);
        campos.append(label);
        const quantidade = tipo === 'alerta' ? null : campoAssistente(campos, 'quantidade', 'Quantidade',
            { tipo: 'number', min: '1', step: '1', valor: qtd, obrigatorio: true });
        const prazo = tipo === 'alerta' ? null : campoAssistente(campos, 'prazo',
            tipo === 'orcamento' ? 'Validade' : tipo === 'reserva' ? 'Reservar até' : 'Retomar em',
            { tipo: 'date', min: amanha(), valor: amanha(), obrigatorio: true });
        const cliente = ['orcamento', 'venda'].includes(tipo) ? campoAssistente(campos, 'cliente', 'Referência do cliente (opcional)', { max: 120 }) : null;
        const pago = tipo === 'venda' ? campoAssistente(campos, 'pago', 'Pagamento',
            { itens: [['nao', 'Ainda não recebido'], ['sim', 'Já recebido · revisar no caixa']], valor: prontoPago ? 'sim' : 'nao' }) : null;
        const forma = tipo === 'venda' ? campoAssistente(campos, 'forma', 'Forma de pagamento', { itens: formasDisponiveis().map(f => [f.v, f.r]), valor: 'dinheiro' }) : null;
        const ocorreu = pago ? campoAssistente(campos, 'ocorreu', 'Quando o pagamento foi recebido', { tipo: 'datetime-local' }) : null;
        if (ocorreu) configurarDataPagamento(pago, ocorreu);
        const previa = document.createElement('p');
        previa.setAttribute('aria-live', 'polite');
        no.append(previa);
        const atualiza = () => {
            const produto = cacheProdutos[seletor.value];
            previa.textContent = produto
                ? produto.quantidade + ' disponíveis · ' + (produto.preco > 0 ? brl(produto.preco * (Number(quantidade?.value) || 1)) : 'Preço a consultar')
                : 'Escolha a variante para continuar.';
        };
        seletor.addEventListener('change', atualiza);
        quantidade?.addEventListener('input', atualiza);
        atualiza();
        executar(no, { alerta: 'Criar aviso', orcamento: 'Salvar orçamento', venda: 'Salvar para amanhã', reserva: 'Confirmar reserva' }[tipo], sessao, async () => {
            const id = seletor.value;
            const p = cacheProdutos[id];
            if (!p || lojaDoProduto(p) !== loja || !linhas.some(([item]) => item === id)) return mensagem('Escolha uma variante atual da loja.');
            const n = Number(quantidade?.value || 1);
            const data = prazo ? proximaData(prazo) : null;
            if (!Number.isSafeInteger(n) || n < 1 || (prazo && !Number.isFinite(data))) return mensagem('Confira a quantidade e a data.');
            const dataPagamento = pago?.value === 'sim' ? new Date(ocorreu.value).getTime() : 0;
            if (!Number.isFinite(dataPagamento) || dataPagamento > Date.now()) return mensagem('Informe a data e a hora em que o pagamento foi recebido.');
            lembrar([[id, p]], loja, pedido);
            if (tipo === 'reserva') {
                if (await reserva(loja, id, n, data, sessao)) no.remove();
                return;
            }
            if (tipo === 'alerta' && p.quantidade > 0) return mensagem(p.nome + ' já está disponível em ' + nomeLoja(loja) + '.');
            if (tipo !== 'alerta' && !(p.preco > 0)) return mensagem('A peça precisa ter um preço cadastrado.');
            const dados = tipo === 'alerta' ? { tipo, titulo: p.nome, produto: id } : {
                tipo, titulo: p.nome, quando: data, cliente: cliente.value.trim(),
                itens: [{ produtoId: id, nome: p.nome, quantidade: n, preco: p.preco }],
                ...(pago ? { pago: pago.value === 'sim', forma: forma.value, dataPagamento } : {}),
            };
            if (await gravar(loja, dados) && ativo(sessao)) {
                no.remove();
                mensagem(tipo === 'alerta' ? 'Aviso salvo. Vou sinalizar no Caramelo quando a peça estiver disponível.'
                    : tipo === 'orcamento' ? 'Orçamento salvo em Orçamentos.' : 'Rascunho salvo em Para amanhã.');
            }
        });
    }

    function revisarLoteEquipe(tipo, loja, linhas, diagnosticar) {
        if (!autorizado(loja) || !podeAba('estoque') || !linhas.length) return;
        const sessao = chave();
        const reserva = tipo === 'reserva';
        const { no, campos } = formulario((reserva ? 'Reservar peças' : 'Criar avisos') + ' · ' + nomeLoja(loja));
        const itens = linhas.map(([id, p], i) => ({
            id, nome: p.nome, saldo: p.quantidade,
            quantidade: reserva ? campoAssistente(campos, 'qtd-' + i, p.nome + ' · saldo ' + p.quantidade,
                { tipo: 'number', min: '1', max: p.quantidade, step: '1', valor: 1, obrigatorio: true }) : null,
        }));
        if (!reserva) tabela(no, ['Peça', 'Saldo'], itens.map(p => [p.nome, String(p.saldo)]));
        const prazo = reserva ? campoAssistente(campos, 'prazo', 'Reservar até',
            { tipo: 'date', min: amanha(), valor: amanha(), obrigatorio: true }) : null;
        diagnosticar('previa_aberta');
        executar(no, reserva ? 'Confirmar reservas' : 'Salvar avisos', sessao, async () => {
            const ts = Date.now(), autor = usuarioAtual;
            const quando = prazo ? proximaData(prazo) : null;
            if (prazo && !(quando > ts)) return mensagem('Confira a data da reserva.');
            const plano = itens.map(p => ({ ...p, n: Number(p.quantidade?.value ?? 0), registro: novoId() }));
            if (reserva && plano.some(p => !Number.isSafeInteger(p.n) || p.n < 1)) return mensagem('Informe quantidades inteiras maiores que zero.');
            function valido(p, produtos) {
                const atual = produtos[p.id];
                return atual && atual.nome === p.nome && lojaDoProduto(atual) === loja &&
                    (reserva ? atual.quantidade >= p.n && statusEstoqueDemo(atual) !== 'retirada' : atual.quantidade === 0);
            }
            if (!plano.every(p => valido(p, cacheProdutos))) return mensagem('Alguma peça mudou de saldo ou está indisponível para esta operação. Revise o lote.');
            try {
                const gravou = reserva ? await transacao(db.ref('produtos'), produtos => {
                    if (!ativo(sessao) || !podeAba('estoque') || !(quando > Date.now()) || !produtos || !plano.every(p => valido(p, produtos))) return;
                    for (const p of plano) {
                        const atual = produtos[p.id];
                        atual.quantidade -= p.n;
                        atual.reservasCaramelo = { ...atual.reservasCaramelo, [p.registro]: { quantidade: p.n, quando, autor, criado: ts } };
                    }
                    return produtos;
                }) : await (async () => {
                    const atual = (await ref(loja).once('value')).val() || {};
                    if (!ativo(sessao) || !podeAba('estoque') || !plano.every(p => valido(p, cacheProdutos))) return false;
                    const novos = {};
                    for (const p of plano) {
                        if (Object.values(atual).some(r => r.tipo === 'alerta' && r.produto === p.id && r.autor === autor && r.estado === 'aberto')) continue;
                        novos[p.registro] = { tipo: 'alerta', titulo: p.nome, produto: p.id, autor, criado: ts, estado: 'aberto' };
                    }
                    if (Object.keys(novos).length) await ref(loja).update(novos);
                    return true;
                })();
                diagnosticar(gravou ? 'confirmado' : 'falha_ao_salvar');
                if (!ativo(sessao)) return;
                if (!gravou) return mensagem('O lote não foi salvo. Confira os dados e tente novamente.');
                no.remove();
                mensagem(reserva ? 'Reservas confirmadas.' : 'Avisos ativos para as peças selecionadas.');
            } catch (erro) {
                diagnosticar('falha_ao_salvar');
                throw erro;
            }
        });
    }

    function orcamentoMultiplo(loja, linhas, diagnosticar = () => {}, quantidadeInicial = 1) {
        if (!autorizado(loja) || !linhas.length) return;
        const sessao = chave();
        const { no, campos } = formulario('Orçamento · ' + nomeLoja(loja));
        const produtos = linhas.map(([id, p], i) => ({
            id, p, quantidade: campoAssistente(campos, 'quantidade-' + i, p.nome + ' · ' + brl(p.preco || 0),
                { tipo: 'number', min: '1', step: '1', valor: quantidadeInicial, obrigatorio: true }),
        }));
        const cliente = campoAssistente(campos, 'cliente', 'Referência do cliente (opcional)', { max: 120 });
        const prazo = campoAssistente(campos, 'prazo', 'Validade', { tipo: 'date', min: amanha(), valor: amanha(), obrigatorio: true });
        diagnosticar('previa_aberta');
        executar(no, 'Salvar orçamento', sessao, async () => {
            const quando = proximaData(prazo);
            if (!Number.isFinite(quando)) return mensagem('Confira a validade do orçamento.');
            const itens = [];
            for (const {id, p, quantidade} of produtos) {
                const atual = cacheProdutos[id], n = Number(quantidade.value);
                if (!atual || lojaDoProduto(atual) !== loja || atual.nome !== p.nome || atual.preco !== p.preco ||
                    !(p.preco > 0) || !Number.isSafeInteger(n) || n < 1) {
                    return mensagem('Confira as quantidades e os preços antes de salvar o orçamento.');
                }
                itens.push({ produtoId: id, nome: p.nome, quantidade: n, preco: p.preco });
            }
            try {
                if (await gravar(loja, { tipo: 'orcamento', titulo: 'Orçamento · ' + itens.length + ' itens',
                    quando, cliente: cliente.value.trim(), itens })) {
                    diagnosticar('confirmado');
                    if (ativo(sessao)) { no.remove(); mensagem('Orçamento salvo com ' + itens.length + ' itens.'); }
                }
            } catch (erro) {
                diagnosticar('falha_ao_salvar');
                throw erro;
            }
        });
    }

    function configurarDataPagamento(pago, data) {
        const agora = new Date();
        data.value = new Date(agora.getTime() - agora.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        const atualizar = () => { data.parentElement.hidden = pago.value !== 'sim'; };
        pago.addEventListener('change', atualizar);
        atualizar();
    }

    function filaAtual(loja) {
        return produtosDaLoja(loja).flatMap(([id, p]) => Object.entries(p.reservasCaramelo || {})
            .map(([registro, r]) => ({ ...r, id, registro, produto: p })));
    }

    async function concluir(loja, id, sessao) {
        const ok = await transacao(db.ref('caramelo_equipe/' + loja + '/' + id), item =>
            ativo(sessao) && item?.estado === 'aberto' ? { ...item, estado: 'concluido', concluidoPor: usuarioAtual, concluidoEm: Date.now() } : undefined);
        if (ativo(sessao)) mensagem(ok ? 'Registro concluído.' : 'Este registro já foi alterado pela equipe.');
        return ok;
    }

    function atualizarRevisao(origem, vendaId) {
        const { loja, id, token } = origem;
        const autor = origem.revisor;
        if (!autorizado(loja) || usuarioAtual !== autor) return Promise.resolve(false);
        return transacao(db.ref('caramelo_equipe/' + loja + '/' + id), item => {
            if (item?.estado !== 'em_revisao' || item.revisao?.token !== token) return;
            const { revisao, ...resto } = item;
            return vendaId ? { ...resto, estado: 'concluido', concluidoPor: autor, concluidoEm: Date.now(), vendaId }
                : { ...resto, estado: 'aberto' };
        });
    }

    async function listar(tipo, loja = lojaAtual) {
        const sessao = chave();
        if (!autorizado(loja)) return mensagem('Sua conta não pode consultar essa loja.');
        try {
            const registros = await ler(loja);
            if (!ativo(sessao)) return;
            const titulos = { agenda: 'Agenda compartilhada', venda: 'Para amanhã', orcamento: 'Orçamentos', alerta: 'Avisos de reposição' };
            const entradas = Object.entries(registros).filter(([, item]) => item.tipo === tipo && ['aberto', 'em_revisao'].includes(item.estado) &&
                (tipo !== 'alerta' || item.autor === usuarioAtual)).sort(([, a], [, b]) => (a.quando || a.criado) - (b.quando || b.criado));
            const reservas = tipo === 'venda' ? filaAtual(loja) : [];
            const cabecalho = painel(titulos[tipo] + ' · ' + nomeLoja(loja), entradas.length || reservas.length ? [] : ['Nenhum registro em aberto.']);
            if (tipo === 'agenda' && loja === lojaAtual) executar(cabecalho, 'Novo compromisso', sessao, () => agendar());
            for (const [id, item] of entradas) {
                const p = cacheProdutos[item.produto];
                const disponivel = p && p.quantidade > 0 && statusEstoqueDemo(p) !== 'retirada';
                const vencido = tipo === 'orcamento' && item.quando < Date.now();
                const no = painel(item.titulo, [
                    ...(tipo === 'alerta' ? [disponivel ? 'Disponível agora' : 'Aguardando reposição'] : [
                        (tipo === 'agenda' ? new Date(item.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : dataBR(item.quando)) + (vencido ? ' · vencido' : ''),
                        'Registrado por ' + item.autor,
                    ]),
                    ...(item.cliente ? ['Referência: ' + item.cliente] : []),
                    ...(item.itens || []).map(i => i.quantidade + ' × ' + i.nome + ' · ' + brl(i.preco)),
                    ...(item.itens?.length ? ['Total dos itens: ' + brl(item.itens.reduce((soma, i) => soma + i.quantidade * i.preco, 0))] : []),
                    ...(item.pago ? ['Pagamento já recebido em ' + new Date(item.dataPagamento).toLocaleString('pt-BR') + '. Revise antes de fazer qualquer cobrança.'] : []),
                    ...(item.revisao ? ['Em revisão no caixa por ' + item.revisao.revisor] : []),
                ]);
                if (item.revisao) {
                    const origem = { ...item.revisao, loja, id };
                    if (origem.revisor === usuarioAtual && origemVendaCaramelo?.token !== origem.token) {
                        executar(no, 'Devolver à fila', sessao, async () => {
                            const registrada = Object.entries(cacheVendas).find(([, v]) => v.loja === loja && v.carameloTarefa === id);
                            const ok = await atualizarRevisao(origem, registrada?.[0]);
                            if (ativo(sessao)) mensagem(ok ? (registrada ? 'O rascunho foi associado à venda registrada.' : 'Rascunho devolvido à fila.') : 'O registro mudou.');
                            if (ok) no.remove();
                        });
                    }
                    continue;
                }
                if (tipo === 'orcamento' && item.itens?.length && !vencido) {
                    const status = document.createElement('p');
                    status.setAttribute('role', 'status');
                    no.append(status);
                    const total = item.itens.reduce((soma, i) => soma + i.quantidade * i.preco, 0);
                    const proposta = ['Orçamento · Calvin Cell ' + nomeLoja(loja), ...item.itens.map(i =>
                        i.quantidade + ' × ' + i.nome + ' · ' + brl(i.preco)), 'Total: ' + brl(total), 'Válido até ' + dataBR(item.quando)].join('\n');
                    executar(no, 'Copiar orçamento', sessao, () => copiar(proposta, status));
                }
                if (item.itens?.length && !item.pago && !vencido) executar(no, 'Preparar no caixa', sessao, async () => {
                    const caminho = db.ref('caramelo_equipe/' + loja + '/' + id);
                    const atual = (await caminho.once('value')).val();
                    if (!ativo(sessao)) return;
                    if (atual?.estado !== 'aberto' || atual.pago) return mensagem('A equipe já está revisando ou concluiu este registro.');
                    if (atual.tipo === 'orcamento' && atual.quando <= Date.now()) return mensagem('O orçamento venceu.');
                    const revisao = { revisor: usuarioAtual, token: novoId() };
                    const pegou = await transacao(caminho, item => ativo(sessao) && item?.estado === 'aberto'
                        ? { ...item, estado: 'em_revisao', revisao } : undefined);
                    if (!pegou) return mensagem('Este registro mudou. Consulte a fila novamente.');
                    const origem = { ...revisao, loja, id };
                    const erro = ativo(sessao) ? abrirCarrinho(loja, atual.itens, atual.forma, atual.pagamentos, atual.clienteId, origem) : 'O chat mudou de sessão.';
                    if (erro) {
                        await atualizarRevisao(origem);
                        if (ativo(sessao)) mensagem(erro);
                    }
                });
                executar(no, tipo === 'alerta' ? 'Arquivar aviso' : item.pago ? 'Marcar como revisado' : 'Marcar como concluído', sessao, async () => {
                    if (await concluir(loja, id, sessao)) no.remove();
                });
            }
            for (const r of reservas) {
                const no = painel('Reserva · ' + r.produto.nome, [r.quantidade + ' un. · até ' + dataBR(r.quando), 'Registrada por ' + r.autor]);
                executar(no, 'Liberar reserva', sessao, async () => {
                    const ok = await liberar(loja, r.id, r.registro);
                    if (ativo(sessao)) {
                        mensagem(ok ? 'Quantidade devolvida ao saldo disponível.' : 'Esta reserva já foi liberada.');
                        if (ok) no.remove();
                    }
                });
            }
        } catch { if (ativo(sessao)) mensagem('Não consegui carregar os registros da equipe.'); }
    }

    function salvarCarrinho() {
        const loja = lojaAtual, sessao = chave();
        const itens = carrinho.map(i => ({ produtoId: i.produtoId, nome: i.nome, quantidade: i.quantidade, preco: i.preco }));
        if (!itens.length || document.getElementById('produtoVenda').value.trim()) {
            mensagem('Adicione a peça ao carrinho antes de salvar, ou peça “Salvar venda de duas telas A54 para amanhã”.');
            return;
        }
        const pags = pagamentos.map(p => ({ tipo: p.tipo, valor: p.valor }));
        const clienteId = document.getElementById('clienteVenda').value;
        const { no, campos } = formulario('Salvar carrinho para amanhã');
        const data = campoAssistente(campos, 'quando', 'Retomar em', { tipo: 'date', min: amanha(), valor: amanha(), obrigatorio: true });
        const pago = campoAssistente(campos, 'pago', 'Pagamento', { itens: [['nao', 'Ainda não recebido'], ['sim', 'Já recebido · revisar no caixa']] });
        const ocorreu = campoAssistente(campos, 'ocorreu', 'Quando o pagamento foi recebido', { tipo: 'datetime-local' });
        configurarDataPagamento(pago, ocorreu);
        executar(no, 'Salvar para amanhã', sessao, async () => {
            const quando = proximaData(data);
            if (!Number.isFinite(quando)) return;
            const dataPagamento = pago.value === 'sim' ? new Date(ocorreu.value).getTime() : 0;
            if (!Number.isFinite(dataPagamento) || dataPagamento > Date.now()) return mensagem('Informe a data e a hora em que o pagamento foi recebido.');
            const titulo = itens.map(i => i.quantidade + ' × ' + i.nome).join(', ').slice(0, 160);
            if (await gravar(loja, { tipo: 'venda', titulo, quando, itens, pagamentos: pags, clienteId,
                pago: pago.value === 'sim', dataPagamento }) && ativo(sessao)) {
                no.remove();
                mensagem('Carrinho salvo em Para amanhã. O turno atual segue com os mesmos lançamentos.');
            }
        });
    }

    function observarEquipe() {
        if (contaObservada === usuarioAtual) return;
        contaObservada = usuarioAtual;
        avisados.clear();
        for (const { caminho, receber } of observadores.values()) caminho.off('value', receber);
        observadores.clear();
        for (const loja of ['1', '2'].filter(autorizado)) {
            const caminho = ref(loja);
            const conta = contaObservada;
            const dados = { caminho, receber: null, itens: {} };
            dados.receber = snap => {
                if (usuarioAtual !== conta) return;
                dados.itens = snap.val() || {};
                verificarAvisos();
            };
            observadores.set(loja, dados);
            caminho.on('value', dados.receber);
        }
    }

    function verificarAvisos() {
        if (contaObservada !== usuarioAtual) return;
        for (const [loja, dados] of observadores) {
            for (const [id, item] of Object.entries(dados.itens)) {
                if (item.estado !== 'aberto' || avisados.has(id)) continue;
                if (item.tipo === 'agenda' && loja === lojaAtual && item.quando <= Date.now() && dataBR(item.quando) === dataBR(Date.now())) {
                    avisados.add(id);
                    if (dialogo.open) painel('Compromisso da equipe · ' + nomeLoja(loja), [item.titulo]);
                    else avisar('Compromisso da equipe: ' + item.titulo, 'info');
                }
                if (item.tipo !== 'alerta' || item.autor !== usuarioAtual) continue;
                const produto = cacheProdutos[item.produto];
                if (produto && lojaDoProduto(produto) === loja && produto.quantidade > 0 && statusEstoqueDemo(produto) !== 'retirada') {
                    avisados.add(id);
                    if (dialogo.open) painel('Peça disponível · ' + nomeLoja(loja), [produto.nome + ' · ' + produto.quantidade + ' un.']);
                    else avisar(produto.nome + ' voltou ao estoque de ' + nomeLoja(loja) + '. Veja em Avisos de reposição.', 'info');
                }
            }
        }
    }

    async function sincronizar(agora = false) {
        observarEquipe();
        verificarAvisos();
        if (!autorizado(lojaAtual) || verificando || (!agora && Date.now() < proximaVerificacao)) return;
        verificando = true;
        proximaVerificacao = Date.now() + 5000;
        try {
            const expiradas = [...observadores.keys()].flatMap(loja => filaAtual(loja).filter(r => r.quando <= Date.now()));
            await Promise.all(expiradas.map(r => liberar(lojaDoProduto(r.produto), r.id, r.registro, true)));
        } catch { /* O sistema tenta novamente enquanto estiver aberto. */ }
        finally { verificando = false; }
    }

    function explicar(texto) {
        const loja = /\bshopping\b/.test(texto) ? '1' : /\batacado\b/.test(texto) ? '2' : lojaAtual;
        if (loja !== lojaAtual) return mensagem('Troque para ' + nomeLoja(loja) + ' para conferir os números desse caixa.');
        const d = dadosDoDia();
        const gaveta = /gaveta|troco|saldo esperado/.test(texto);
        const linhas = gaveta ? [
            ['Troco inicial', d.trocoInicial], ['Vendas em dinheiro', d.porTipo.dinheiro], ['Fiado em dinheiro', d.fiadoDinheiro],
            ['Frete em dinheiro', d.fretePorForma.dinheiro], ['Diferenças de troca em dinheiro', d.difTrocaDinheiro],
            ['Devoluções em dinheiro', -d.devolvidoDinheiro], ['Despesas', -d.despesasTotal], ['Frete repassado', -d.freteRepassado],
        ] : [
            ['Total vendido', d.totalVendas], ['Vendido no fiado', -(d.porTipo.fiado || 0)], ['Fiado recebido', d.fiadoRecebido],
            ['Frete recebido', d.freteRecebido], ['Frete repassado', -d.freteRepassado],
        ];
        const no = painel((gaveta ? 'Dinheiro esperado na gaveta' : 'Arrecadado no dia') + ' · ' + brl(gaveta ? d.esperado : d.recebidoTotal));
        tabela(no, ['Componente', 'Valor'], linhas.map(([nome, valor]) => [nome, brl(valor)]));
        if (gaveta) {
            const extrato = document.createElement('details');
            const titulo = document.createElement('summary');
            titulo.textContent = 'Conferir lançamentos da gaveta';
            extrato.append(titulo);
            const movimentos = extratoGaveta(d.hoje).linhas;
            if (movimentos?.length) tabela(extrato, ['Hora', 'Lançamento', 'Valor'], movimentos.map(m => [m.hora || '—', m.txt, brl(m.valor)]));
            else extrato.append('Nenhum lançamento em dinheiro.');
            no.append(extrato);
        }
        acoes(no, botao('Abrir caixa', () => {
            fecharJanela(true, false);
            window.calvinAurora?.ir('caixa');
            cxIr(gaveta ? 'fechamento' : 'extrato');
        })).className = 'caramelo-agente-acoes';
    }

    function abrirRegistro(loja, id) {
        if (!autorizado(loja) || !podeAba('caixa') || cacheVendas[id]?.loja !== loja) return;
        fecharJanela(true, false);
        if (loja !== lojaAtual) escolherLoja(loja);
        if (lojaAtual !== loja) return;
        mostrarSecao('caixa');
        cxIr('extrato');
        void reciboVenda(id);
    }

    function buscarVendas(texto, loja) {
        const { pedido, linhas } = candidatos(texto, loja);
        const ids = new Set(linhas.map(([id]) => id));
        const termo = pedido.palavras.join(' ');
        if (!termo && !ids.size) return mensagem('Qual peça ou modelo você quer localizar nas vendas?');
        lembrar(linhas, loja, pedido);
        const confere = nome => termo && (' ' + normalizar(nome) + ' ').includes(' ' + termo + ' ');
        ultimasVendas = Object.entries(cacheVendas).filter(([, v]) => v.loja === loja).flatMap(([id, v]) => {
            const produtos = v.itens?.length ? v.itens : [{ nome: v.produto, quantidade: v.quantidade }];
            return produtos.filter(i => ids.has(String(i.produtoId)) || (ids.size && i.produtoId ? false : confere(i.nome)))
                .map(i => ({ id, v, i }));
        }).sort((a, b) => tsData(b.v.data) - tsData(a.v.data)).slice(0, 10);
        const no = painel('Vendas da peça · ' + nomeLoja(loja), ultimasVendas.length ? [] : ['Nenhuma venda correspondente no histórico carregado.']);
        if (!ultimasVendas.length) return;
        tabela(no, ['Peça / variante', 'Funcionário', 'Data e horário', 'Qtd.', 'Registro'], ultimasVendas.map(({ id, v, i }) =>
            [i.nome, v.vendedor || v.funcionario || v.usuario || 'Não registrado', v.data || '—', String(i.quantidade || 1), '#' + id.slice(-6) + (ativa(v) ? '' : ' · Cancelada')]));
        const vendas = [...new Map(ultimasVendas.filter(({ v }) => ativa(v)).map(resultado => [resultado.id, resultado])).values()];
        if (vendas.length) acoes(no, ...vendas.map(({ id }) => botao('Abrir venda #' + id.slice(-6), () => abrirRegistro(loja, id)))).className = 'caramelo-agente-acoes';
    }

    async function mudancas(texto, loja) {
        const sessao = chave();
        const { pedido, linhas } = candidatos(texto, loja);
        if (!linhas.length) return mensagem('Informe a peça para consultar as mudanças registradas.');
        lembrar(linhas, loja, pedido);
        const alteracoes = linhas.flatMap(([, p]) => Object.values(p.historicoCaramelo || {}).map(a => ({ ...a, nome: p.nome })));
        if (podeAba('atividades')) {
            try {
                const log = (await db.ref('logs').orderByKey().limitToLast(500).once('value')).val() || {};
                for (const a of Object.values(log)) {
                    if (a.loja === loja && /produto|estoque|preco/.test(normalizar(a.acao)) &&
                        linhas.some(([, p]) => normalizar(a.detalhe).startsWith(normalizar(p.nome)))) {
                        alteracoes.push({ nome: a.detalhe, autor: a.usuario, ts: a.ts, acao: a.acao });
                    }
                }
            } catch { /* O histórico da própria peça continua disponível. */ }
        }
        if (!ativo(sessao)) return;
        const no = painel('Mudanças registradas · ' + nomeLoja(loja), alteracoes.length ? [] : ['Ainda não há ajustes registrados para essa peça.']);
        if (alteracoes.length) tabela(no, ['Peça', 'Data e horário', 'Registrado por', 'Mudança'],
            alteracoes.sort((a, b) => b.ts - a.ts).slice(0, 12).map(a => [
                a.nome, new Date(a.ts).toLocaleString('pt-BR'), a.autor,
                a.acao || ['Estoque ' + a.antes + ' → ' + a.depois, a.precoAntes !== a.precoDepois ? 'Preço ' + brl(a.precoAntes) + ' → ' + brl(a.precoDepois) : ''].filter(Boolean).join(' · '),
            ]));
    }

    function responder(frase) {
        const texto = normalizar(frase).replace(/^(?:(?:oi )?caramelo |por favor |(?:eu )?(?:quero|preciso|gostaria)(?: de)? |(?:pode|poderia|vou) )+/, '');
        if (!autorizado(lojaAtual) || /^(converse|conversar)\b/.test(texto)) return false;
        const loja = codigoDaLoja(texto);
        const limpo = texto.replace(/\b(?:no|na|em|do|da) (?:shopping|atacado)\b/g, '').trim();
        const usaLoja = () => autorizado(loja) || (mensagem('Sua conta não pode acessar essa loja.'), false);
        const termo = s => s.replace(/\b(?:para amanha|amanha|pra amanha|dessa|desse|dessas|desses|dela|dele|essa|esse|a lembranca|ja pago|ja paga)\b/g, '').trim();
        const lojaEquipe = /\b(?:shopping|atacado)\b/.test(texto) ? loja : lojaAtual;
        if (/^(?:novo compromisso|agendar para a equipe)\b/.test(limpo)) agendar(limpo.replace(/^(?:novo compromisso|agendar para a equipe)\s*/, ''));
        else if (/^(?:agenda compartilhada|(?:ver )?agenda da equipe)\b/.test(limpo)) void listar('agenda', lojaEquipe);
        else if (/^(?:para amanha|fila de amanha|passagem de turno|o que ficou para amanha|rascunhos|reservas)\b/.test(limpo)) void listar('venda', lojaEquipe);
        else if (/^(?:meus orcamentos|orcamentos|ver orcamentos)\b/.test(limpo)) void listar('orcamento', lojaEquipe);
        else if (/^(?:meus avisos|avisos de reposicao)\b/.test(limpo)) void listar('alerta', lojaEquipe);
        else if (/^(?:salvar|salva|deixa|guardar|guarda) (?:o |esse |essa |este |esta )?(?:carrinho|venda) (?:pra|para) amanha$/.test(limpo) && carrinho.length) salvarCarrinho();
        else if (/^(?:por que|porque|explica|explique|de onde (?:veio|vem))\b/.test(limpo) && /\b(?:gaveta|recebi|arrecadado|saldo esperado|troco|esse valor|esse numero)\b/.test(limpo)) {
            if (/\b(?:gaveta|recebi|arrecadado|saldo esperado|troco)\b/.test(limpo)) explicar(texto);
            else {
                const no = painel('Qual valor você quer conferir?');
                const sessao = chave();
                executar(no, 'Dinheiro esperado na gaveta', sessao, () => explicar('gaveta'));
                executar(no, 'Arrecadado no dia', sessao, () => explicar('arrecadado'));
            }
        }
        else if (/^(?:quem (?:vendeu|registrou a venda(?: de)?|fez a venda(?: de)?)|quando vendeu|busque a venda|vendas? de)\b/.test(limpo)) {
            if (usaLoja()) buscarVendas(termo(limpo.replace(/^(?:quem (?:vendeu|registrou a venda(?: de)?|fez a venda(?: de)?)|quando vendeu|busque a venda|vendas? de)\s*/, '')), loja);
        } else if (/^(?:abra|abre|abrir) (?:a )?venda\b/.test(limpo)) {
            const referencia = /\b(\d{1,2})(?:\s*h(?:oras?)?|\s+(\d{2}))\b/.exec(limpo);
            const codigo = /#(\d+)/.exec(frase)?.[1];
            const vendas = [...new Map(ultimasVendas.filter(({ id, v }) => ativa(v) && (codigo ? id.endsWith(codigo)
                : !referencia || horaDe(v.data).startsWith(referencia[1].padStart(2, '0') + ':' + (referencia[2] || '')))).map(v => [v.id, v])).values()];
            if (vendas.length === 1) abrirRegistro(vendas[0].v.loja, vendas[0].id);
            else mensagem(vendas.length ? 'Há mais de uma venda nesse horário. Escolha pelo número do registro.' : 'Consulte primeiro “Quem vendeu essa peça?” ou informe um horário da lista.');
        } else if (/^(?:quem (?:mexeu|alterou|editou)|historico (?:de|da|do)|mudancas (?:da|do|de))\b/.test(limpo) &&
            !/\b(?:cliente|fiado|caixa|vendas)\b/.test(limpo)) {
            if (usaLoja()) void mudancas(termo(limpo.replace(/^(?:quem (?:mexeu|alterou|editou)|historico (?:de|da|do)|mudancas (?:da|do|de))\s*(?:(?:no estoque|o preco)\s*(?:da |do |de )?)?/, '')), loja);
        } else {
            const comandos = [
                ['alerta', /^(?:me avisa|me avise|avise|avisar|alerta|me notifica|me notifique|notificar)\b\s*(?:quando\b\s*)?(?:a peca\b\s*)?(?:voltar|volte|chegar|chegue|repor)?\b\s*(.*)$/],
                ['orcamento', /^(?:(?:faca|faz|fazer|crie|criar|gere|gerar|monta|montar|prepare|preparar|salva) (?:um )?)?orcamento\b\s*(?:de |da |do )?(.*)$/],
                ['venda', /^(?:salva|salvar|salve|guardar|guarda|guarde|deixa|deixe|adiar) (?:uma? |essa |esta |a )?venda\b\s*(?:de |da |do )?(.*)$/],
                ['reserva', /^(?:(?:salva|salvar|guardar|guarda|faca|fazer|criar) (?:uma )?)?(?:reserve|reservar|reserva|separa|separe|separar|segura|segure)\b\s*(?:de |da |do )?(.*)$/],
            ];
            const acao = comandos.find(([, padrao]) => padrao.test(limpo));
            if (acao) {
                if (!usaLoja()) return true;
                const [tipo, padrao] = acao;
                const complemento = termo(padrao.exec(limpo)[1]);
                const q = /^(\d+|um|uma|dois|duas|tres|quatro|cinco)\s+(?!pro\b|max\b|plus\b|mini\b)(.*)$/.exec(complemento);
                const soNumero = numeros[complemento] || (/^\d+$/.test(complemento) ? Number(complemento) : 0);
                movimentar(tipo, q ? q[2] : soNumero ? '' : complemento, q ? (numeros[q[1]] || Number(q[1])) : soNumero || 1, loja, /\bja pag[oa]\b/.test(limpo));
            } else if (/^(?:e(?: tem)?(?: no| na| em)? (?:shopping|atacado)|(?:ainda )?tem (?:dessa|desse|dessas|desses)(?: (?:no|na|em) (?:shopping|atacado))?|(?:quais|ver|mostre) (?:as )?variantes(?: .+)?)$/.test(texto)) {
                if (!usaLoja()) return true;
                const busca = termo(limpo.replace(/^(?:quais|ver|mostre) (?:as )?variantes\s*(?:de |da |do )?/, ''));
                const { pedido, linhas } = candidatos(/^(?:e|tem|ainda)\b/.test(busca) ? '' : busca, loja);
                if (linhas.length) mostrarConsulta(linhas, loja, pedido);
                else mensagem(foco ? 'Nenhuma variante da peça encontrada em ' + nomeLoja(loja) + '.' : 'Qual peça você quer consultar?');
            } else return false;
        }
        return true;
    }

    document.addEventListener('calvin:loja', () => { foco = null; ultimasVendas = []; proximaVerificacao = 0; void sincronizar(); });
    document.addEventListener('calvin:estoque', () => { void sincronizar(); });
    document.addEventListener('calvin:rascunho-caixa', ({ detail }) => {
        void atualizarRevisao(detail.origem, detail.vendaId).catch(() =>
            avisar('A fila não foi atualizada. Reabra Para amanhã ou Orçamentos para revisar.', 'info'));
    });
    window.setInterval(sincronizar, 15000);
    return { responder, lembrar, sincronizar, listar, agendar, salvarCarrinho, orcamentoMultiplo, revisarLoteEquipe };
};
