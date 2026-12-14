/* Adapta as telas e as ações existentes para os controles do Aurora. */
(() => {
    'use strict';
    const porId = id => document.getElementById(id);
    const nomes = {
        painel: 'Painel', caixa: 'Caixa', estoque: 'Estoque', fiado: 'Fiado',
        devolucoes: 'Devoluções e trocas', consertos: 'Consertos', pedidos: 'Pedidos de peças',
        entregas: 'Entregas', relatorios: 'Relatórios', funcionarios: 'Funcionários',
        backup: 'Backup', atividades: 'Atividades', inicioChopp: 'Painel · Chopp',
        estoqueChopp: 'Estoque · Chopp', vendasChopp: 'Vender · Chopp',
        vendasFeitasChopp: 'Vendas feitas · Chopp', clientesChopp: 'Clientes · Chopp',
    };
    const todasEtapasCaixa = [
        { id: 'inicio', label: 'Caixa' }, { id: 'extrato', label: 'Extrato' },
        { id: 'vender', label: 'Venda' },
        { id: 'despesas', label: 'Despesas' }, { id: 'fechamento', label: 'Fechamento' },
        { id: 'fechar', label: 'Histórico' },
    ];
    function etapasCaixaPermitidas() {
        return todasEtapasCaixa.filter(a => {
            if (a.id === 'despesas') return CalvinAcessos.podeRetiradaDespesa();
            if (a.id === 'fechar') return CalvinAcessos.podeVerHistoricoFechamentos();
            return true;
        });
    }
    const dialogo = porId('assistentePecas');
    const idioma = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
    try {
        if (!localStorage.getItem('cc-tema')) {
            localStorage.setItem('cc-tema', 'dark');
            aplicarTema('dark');
        }
    } catch { aplicarTema('dark'); }

    function moduloAtual() {
        return document.querySelector('.section.active')?.id || '';
    }

    function modulos() {
        const permitidos = new Map();
        for (const item of document.querySelectorAll('#menuLateral .menu-item[data-lojas][onclick]')) {
            const id = /mostrarSecao\('([^']+)'\)/.exec(item.getAttribute('onclick'))?.[1];
            if (Object.hasOwn(nomes, id) && item.dataset.lojas.split(',').includes(lojaAtual) && podeAba(id)) {
                permitidos.set(id, { id, label: nomes[id] });
            }
        }
        return [...permitidos.values()];
    }

    function pontosRelatorio() {
        const inicio = new Date(relInicio());
        const porDia = new Map();
        function somar(id, venda) {
            const data = new Date(Number(id));
            if (!Number.isFinite(data.getTime()) || data < inicio) return;
            data.setHours(0, 0, 0, 0);
            const dia = data.getTime();
            const total = Number(venda.valor);
            if (!Number.isFinite(total)) return;
            const registro = porDia.get(dia) || { total: 0, vendas: 0 };
            registro.total += total;
            registro.vendas += 1;
            porDia.set(dia, registro);
        }
        if (relEscopo !== 'chopp') {
            const loja = REL_LOJA[relEscopo];
            for (const [id, venda] of Object.entries(cacheVendas)) {
                if (ativa(venda) && podeVer(venda.loja) && (!loja || loja === venda.loja)) somar(id, venda);
            }
        }
        if (relEscopo === 'chopp' || (relEscopo === 'geral' && podeVer('3'))) {
            for (const [id, venda] of Object.entries(cacheChoppVendas)) {
                if (choppAtiva(venda)) somar(id, venda);
            }
        }
        return [...porDia].sort(([a], [b]) => a - b).map(([dia, { total, vendas }]) => ({
            dia: idioma.format(dia), total: Math.round(total * 100) / 100, vendas,
        }));
    }

    let pendente = false;
    function notificar() {
        if (pendente) return;
        pendente = true;
        requestAnimationFrame(() => {
            pendente = false;
            document.dispatchEvent(new Event('aurora:estado'));
        });
    }

    function ir(id) {
        if (!usuarioAtual || !modulos().some(item => item.id === id)) return;
        mostrarSecao(id);
        notificar();
    }

    function lojasCaixa() {
        return Array.from(porId('lojaSelector').options)
            .map(option => option.value)
            .filter(id => (id === '1' || id === '2') && podeVer(id))
            .map(id => ({ id, name: id === '1' ? 'Shopping' : 'Atacado' }));
    }

    const formasCaixa = { dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Crédito', debito: 'Débito', fiado: 'Fiado', vale: 'Vale' };
    const formaCaixa = id => formasCaixa[id] || id || '';

    function movimentosCaixa(d) {
        const doDia = x => x.loja === lojaAtual && (x.data || '').startsWith(d.hoje);
        const linha = (id, tipo, titulo, data, valor, extra = {}) => ({
            id: tipo + ':' + id, tipo, titulo, hora: hhmm(data), ts: tsData(data), valor, ...extra,
        });
        const vendas = Object.entries(cacheVendas).filter(([, v]) => doDia(v)).map(([id, v]) => {
            const formas = pagamentosDe(v);
            const pix = formas.filter(p => p.tipo === 'pix').reduce((s, p) => s + p.valor, 0) + (v.freteForma === 'pix' ? Number(v.frete) || 0 : 0);
            return linha(id, 'venda', resumoItens(v), v.data, v.valor, {
                vendaId: id, cancelada: !ativa(v), operador: v.vendedor || v.funcionario || v.usuario || '',
                cliente: v.cliente || '', forma: formas.map(p => formaCaixa(p.tipo)).join(' + '), pix: arred(pix),
                itens: (v.itens || []).map(i => ({ nome: i.nome, quantidade: i.quantidade, preco: i.preco })),
                pagamentos: formas.map(p => ({ forma: formaCaixa(p.tipo), valor: p.valor })),
                frete: Number(v.frete) || 0,
            });
        });
        const despesas = despesasDoDia(d.hoje).map(([id, x]) => linha(id, 'despesa', x.descricao || 'Despesa', x.data, -x.valor, {
            operador: x.funcionario || '', forma: 'Dinheiro',
        }));
        const devolucoes = Object.entries(cacheDevolucoes).filter(([, x]) => doDia(x)).map(([id, x]) => linha(
            id, 'devolucao', x.produto || x.nome || x.modelo || (x.tipo === 'troca' ? 'Troca' : 'Devolução'),
            x.data, x.tipo === 'troca' ? Number(x.diferenca) || 0 : -(Number(x.valor) || 0),
            { forma: formaCaixa(x.tipo === 'troca' ? x.formaDiferenca : x.formaReembolso), troca: x.tipo === 'troca', operador: x.usuario || '' }
        ));
        const fiado = d.fiadoLista.map(x => ({
            id: 'fiado:' + x.id, tipo: 'fiado', titulo: x.cliente,
            hora: x.hora, ts: x.ts, valor: x.valor, forma: formaCaixa(x.forma), pix: x.forma === 'pix' ? x.valor : 0,
        }));
        const repasses = Object.entries(cacheEntregas).filter(([, x]) =>
            x.vendaId && x.comissaoPaga && (x.loja || '2') === lojaAtual && (x.pagoEm || '').startsWith(d.hoje)
        ).map(([id, x]) => linha(id, 'repasse', x.entregador || 'Repasse de frete', x.pagoEm, -comissaoDe(x), { forma: 'Dinheiro' }));
        return [...vendas, ...despesas, ...devolucoes, ...fiado, ...repasses].sort((a, b) => b.ts - a.ts);
    }

    function caixaPodeOperar() {
        return Boolean(usuarioAtual && lojaAtual !== '3' && podeAba('caixa') && moduloAtual() === 'caixa');
    }

    window.calvinAurora = {
        ler() {
            const modulo = moduloAtual();
            const autenticado = Boolean(usuarioAtual);
            const semLoja = autenticado && CalvinAcessos.semEscopoLoja();
            const lojas = autenticado && !semLoja && (lojaAtual === '1' || lojaAtual === '2') ? lojasCaixa() : [];
            const caixa = autenticado && !semLoja && lojaAtual !== '3' && podeAba('caixa') && ['caixa', 'painel'].includes(modulo) ? dadosDoDia() : null;
            const estado = caixa ? estadoCaixa() : null;
            const estoque = autenticado && !semLoja && podeAba('estoque') && modulo === 'estoque' && !porId('estoqueLista').hidden;
            const tabela = estoque ? document.querySelector('#tabelaProdutos:not([hidden]), #tabelaProdutosAmbas:not([hidden])') : null;
            const podeFiado = CalvinAcessos.podeFiadoDireto();
            const podeFiadoPosto = CalvinAcessos.podeFiadoNoPostoAtacado(lojaAtual);
            const opPosto = CalvinAcessos.operadorPostoAtual();
            return {
                usuario: usuarioAtual || '',
                foto: porId('usuarioAvatar')?.querySelector('img')?.getAttribute('src') || '',
                loja: autenticado ? (semLoja ? 'Sem loja vinculada' : (NOME_LOJA[lojaAtual] || '')) : '',
                lojaAlternativa: lojas.find(loja => loja.id !== lojaAtual) || null,
                modulo, rotulo: semLoja ? 'Aguardando vínculo de loja' : (nomes[modulo] || 'Sistema completo'),
                modulos: autenticado && !semLoja ? modulos() : [],
                escuro: temaAtual() === 'dark',
                assistente: Boolean(autenticado && !semLoja && CalvinAcessos.podeUsarCaramelo() && podeVer('2') && lojaAtual !== '3'),
                chatAberto: Boolean(dialogo?.open),
                chatMinimizado: porId('assistenteLancarRotulo')?.dataset.minimizado === 'true',
                chatOcupado: dialogo?.getAttribute('aria-busy') === 'true',
                caixa: caixa ? {
                    saldo: caixa.esperado, entradas: caixa.recebidoTotal, saidas: CalvinAcessos.podeRetiradaDespesa() ? caixa.despesasTotal : 0,
                    vendas: caixa.totalVendas, qtdVendas: caixa.qtdVendas,
                    vendasSemFiado: arred(caixa.totalVendas - (podeFiado ? (caixa.porTipo.fiado || 0) : 0)), qtdVendasSemFiado: caixa.qtdVendasSemFiado,
                    fiadoRecebido: podeFiado ? caixa.fiadoRecebido : 0,
                    podeFiado,
                    podeFiadoPosto,
                    somenteCaixaBasico: CalvinAcessos.ehCaixaBasico(),
                    podeCancelarVenda: CalvinAcessos.podeCancelarVenda(),
                    podeReabrirCaixa: CalvinAcessos.podeReabrirCaixa(),
                    podeVerHistorico: CalvinAcessos.podeVerHistoricoFechamentos(),
                    podeRetiradaDespesa: CalvinAcessos.podeRetiradaDespesa(),
                    exigeOperadorPosto: CalvinAcessos.ehPosto(),
                    operadorVerificado: opPosto ? { login: opPosto.nome, uid: opPosto.id } : null,
                    estado: estado.estado, aba: cxVista, abas: etapasCaixaPermitidas(),
                    lojaId: lojaAtual, lojas, dia: caixa.hoje,
                    pagamentos: podeFiado ? caixa.porTipo : { dinheiro: caixa.porTipo.dinheiro || 0, pix: caixa.porTipo.pix || 0, credito: caixa.porTipo.credito || 0, debito: caixa.porTipo.debito || 0, fiado: 0 },
                    devolucoes: podeAba('devolucoes') ? caixa.devolvido : 0,
                    detalhes: {
                        trocoInicial: caixa.trocoInicial, vendasDinheiro: caixa.porTipo.dinheiro || 0,
                        despesasQtd: CalvinAcessos.podeRetiradaDespesa() ? caixa.despesas.length : 0,
                        devolvidoDinheiro: podeAba('devolucoes') ? caixa.devolvidoDinheiro : 0,
                        diferencaTrocas: podeAba('devolucoes') ? caixa.difTrocaDinheiro : 0,
                        freteRecebido: podeAba('entregas') ? caixa.freteRecebido : 0,
                        freteRepassado: podeAba('entregas') ? caixa.freteRepassado : 0,
                        fretePorForma: podeAba('entregas') ? caixa.fretePorForma : { dinheiro: 0, pix: 0, credito: 0 },
                        fiadoPorForma: podeFiado ? caixa.fiadoPorForma : { dinheiro: 0, pix: 0, credito: 0 },
                    },
                    movimentos: extratoGaveta(caixa.hoje).linhas,
                    abertura: estado.ab?.data ? hhmm(estado.ab.data) : '',
                    fechada: estado.fech ? {
                        contado: estado.fech.dinheiroContado || 0, esperado: estado.fech.esperado || 0,
                        divergencia: estado.fech.divergencia || 0, quando: hhmm(estado.fech.fechouEm || estado.fech.data),
                    } : null,
                    pendentes: modulo === 'caixa' ? vendasGuardadasDaLoja().length + opsDaLoja().length + pendenciasDevolucaoDaLoja() : 0,
                    lancamentos: modulo === 'caixa' ? movimentosCaixa(caixa) : [],
                    conferencia: {
                        pix: arred((caixa.porTipo.pix || 0) + (caixa.fiadoPorForma.pix || 0) + (caixa.fretePorForma.pix || 0)),
                        cartao: arred((caixa.porTipo.credito || 0) + (caixa.porTipo.debito || 0) + (caixa.fiadoPorForma.credito || 0) + (caixa.fretePorForma.credito || 0)),
                    },
                } : null,
                relatorio: autenticado && !semLoja && podeAba('relatorios') && modulo === 'relatorios' ? { periodo: relPeriodo, escopo: relEscopo, pontos: pontosRelatorio() } : null,
                estoque: estoque ? {
                    consulta: porId('buscaProduto').value,
                    grupo: porId('tituloProdutos').textContent,
                    loja: estoqueVisao,
                    vazio: Boolean(porId('buscaProduto').value.trim()) && !porId('produtosVazio').hidden,
                    repor: filtroCategoria === BAIXO && !porId('buscaProduto').value.trim(),
                    total: tabela?.tBodies[0]?.rows.length || 0,
                    complementar: Boolean(tabela),
                    mais: !porId('esMais').hidden,
                    podeComparar: podeVer(lojaAtual === '1' ? '2' : '1'),
                } : null,
            };
        },
        ir,
        sair,
        mudarTema(escuro) {
            const tema = escuro ? 'dark' : 'light';
            try { localStorage.setItem('cc-tema', tema); } catch { /* Preferência da aba. */ }
            aplicarTema(tema);
            notificar();
        },
        periodo(id) { if (Object.hasOwn(REL_PERIODO, id)) relSet('periodo', id); notificar(); },
        escolherLojaCaixa(id) {
            if (!usuarioAtual || (lojaAtual !== '1' && lojaAtual !== '2') || id === lojaAtual || !lojasCaixa().some(loja => loja.id === id)) return;
            const estavaNoCaixa = moduloAtual() === 'caixa';
            escolherLoja(id);
            if (estavaNoCaixa) ir('caixa');
            notificar();
        },
        async adicionarItemVenda() {
            if (!usuarioAtual || lojaAtual === '3' || moduloAtual() !== 'caixa' || cxVista !== 'vender' || cxPassoAtual !== 1) return false;
            const adicionado = await adicionarAoCarrinho(true);
            notificar();
            return adicionado;
        },
        atalhoCaixa(id) {
            if (!usuarioAtual || lojaAtual === '3' || !podeAba('caixa')) return;
            if (id === 'venda') abrirVenda();
            if (id === 'devolucao' && podeAba('devolucoes')) {
                ir('devolucoes');
                dvIniciar('devolucao');
            }
            if (id === 'estoque' && podeAba('estoque')) {
                ir('estoque');
                esIr('cadastro', 1);
            }
            if (id === 'despesa' && CalvinAcessos.podeRetiradaDespesa()) {
                if (moduloAtual() !== 'caixa') ir('caixa');
                cxIr('despesas');
                porId('despesaDescricao').focus();
            }
            notificar();
        },
        caixa(id, valor) {
            if (!usuarioAtual || lojaAtual === '3' || !podeAba('caixa')) return;
            if (moduloAtual() !== 'caixa') ir('caixa');
            if (id === 'abrir') {
                cxIr('inicio');
                if (Number.isFinite(valor) && valor >= 0) { porId('trocoInicial').value = String(valor); void abrirCaixa(); }
                else porId('trocoInicial').focus();
            } else if (id === 'fechamento') cxIr('fechamento');
            else if (id === 'receber' && CalvinAcessos.podeFiadoDireto()) void receberFiadoCaixa();
            else if (id === 'enviar') { enviarTudoAgora(); void retomarDevolucoesPendentes(); }
            else if (id === 'comprovante') void preverFechamento();
            else if (id === 'compartilhar') void enviarFechamentoCalvin();
            else if (id === 'reabrir' && CalvinAcessos.podeReabrirCaixa()) void reabrirCaixa();
            else if (etapasCaixaPermitidas().some(aba => aba.id === id)) cxIr(id, 1);
            notificar();
        },
        async fecharTurno(loja, dia, valor, obs, esperado) {
            if (!caixaPodeOperar() || cxVista !== 'fechamento' || loja !== lojaAtual || dia !== hojeStr()) return false;
            if (!Number.isFinite(valor) || valor < 0 || estadoCaixa().estado !== 'aberto') return false;
            if (dadosDoDia().esperado !== esperado) {
                avisar('Os valores do turno mudaram. Confira o novo saldo antes de fechar.', 'info');
                notificar();
                return false;
            }
            porId('dinheiroConta').value = String(valor);
            porId('obsFechamento').value = obs.trim();
            const fechado = await fecharCaixa();
            notificar();
            return fechado === true;
        },
        acaoVendaCaixa(id, acao) {
            const venda = cacheVendas[id];
            if (!caixaPodeOperar() || venda?.loja !== lojaAtual || !(venda.data || '').startsWith(hojeStr()) || !ativa(venda)) return;
            if (acao === 'recibo') void reciboVenda(id);
            if (acao === 'desfazer' && CalvinAcessos.podeCancelarVenda()) void desfazerVenda(id);
            if (acao === 'devolver' && podeAba('devolucoes') && Array.isArray(venda.itens) && venda.itens.length && !caixaFechadoAviso()) {
                ir('devolucoes');
                dvIniciar('devolucao');
                dvEscolherVenda(id);
            }
            notificar();
        },
        buscarEstoque(texto) {
            porId('buscaProduto').value = texto;
            porId('buscaProduto').dispatchEvent(new Event('input', { bubbles: true }));
            notificar();
        },
        outraLoja(outra) {
            if (lojaAtual !== '3' && podeVer(lojaAtual === '1' ? '2' : '1')) esVisao(outra ? 'outra' : 'atual');
            notificar();
        },
        repor(ativo) {
            porId('buscaProduto').value = '';
            if (ativo) esVerRepor();
            else esFecharCat();
            notificar();
        },
        limparEstoque() { esResetar(); notificar(); },
        carregarMais() { if (!porId('esMais').hidden) porId('esMais').click(); },
        paginarEstoque(pagina, tamanho) {
            const tabela = document.querySelector('#tabelaProdutos:not([hidden]), #tabelaProdutosAmbas:not([hidden])');
            if (!tabela?.tBodies[0]) return;
            Array.from(tabela.tBodies[0].rows).forEach((linha, i) => {
                linha.toggleAttribute('data-aurora-pagina-oculta', i < pagina * tamanho || i >= (pagina + 1) * tamanho);
            });
        },
        abrirAssistente(atalho) {
            if (!CalvinAcessos.podeUsarCaramelo()) return;
            if (!dialogo?.open) porId('abrirAssistentePecas')?.click();
            if (dialogo?.open && atalho) porId(atalho)?.click();
            notificar();
        },
    };

    for (const [id, alvo, posicao] of [
        ['painel-resumo', document.querySelector('#painel .operacao-topo'), 'afterend'],
        ['painel', document.querySelector('#painel .painel-turno'), 'afterbegin'],
        ['caixa', porId('caixa'), 'afterbegin'],
        ['relatorios', porId('relConteudo'), 'beforebegin'],
        ['estoqueLista', porId('esProdutosCard'), 'afterbegin'],
        ['assistenteFeed', porId('assistenteFeed'), 'beforeend'],
    ]) {
        if (!alvo) continue;
        const mount = document.createElement('div');
        mount.id = 'aurora-' + id;
        mount.className = 'aurora-widget';
        alvo.insertAdjacentElement(posicao, mount);
    }
    for (const id of ['abrirAssistentePecas', 'assistenteMenu']) {
        const icone = porId(id)?.querySelector('svg');
        if (!icone) continue;
        const img = document.createElement('img');
        img.src = 'images/caramelo.png';
        img.alt = '';
        img.className = 'caramelo-icone';
        icone.replaceWith(img);
    }
    const avatar = document.createElement('img');
    avatar.src = 'images/caramelo.png';
    avatar.alt = '';
    avatar.className = 'caramelo-icone';
    porId('assistenteTitulo')?.prepend(avatar);
    if (window.parent !== window) {
        const atalhoBusca = porId('abrirComandosTopo')?.querySelector('kbd');
        if (atalhoBusca) atalhoBusca.textContent = 'Alt K';
        const acoes = porId('assistentePainel');
        const comandos = document.createElement('button');
        comandos.type = 'button';
        comandos.className = 'btn-ghost';
        comandos.innerHTML = '<svg aria-hidden="true"><use href="#i-search"/></svg><span>Buscar comandos</span>';
        comandos.addEventListener('click', () => document.dispatchEvent(new Event('aurora:comandos-assistente')));
        acoes?.append(comandos);
    }

    const observador = new MutationObserver(notificar);
    ['cxResumoTopo', 'tabelaVendas', 'tabelaDevolucoes', 'filaCaixa', 'relConteudo', 'tabelaProdutos', 'tabelaProdutosAmbas', 'produtosVazio'].forEach(id => {
        const el = porId(id);
        if (el) observador.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    });
    document.querySelectorAll('.section, #loginTela, #estoqueLista, #assistentePecas').forEach(el => {
        observador.observe(el, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open', 'aria-busy'] });
    });
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('calvin:loja', notificar);
    document.addEventListener('calvin:operador', notificar);
    document.addEventListener('click', notificar);
    document.addEventListener('input', notificar);
    document.addEventListener('keydown', event => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && usuarioAtual && window.parent !== window) {
            event.preventDefault();
            document.dispatchEvent(new Event(dialogo?.open ? 'aurora:comandos-assistente' : 'aurora:busca'));
        }
    }, { capture: true });
    notificar();
})();
