/* Rotinas pessoais e atalhos de trabalho do Caramelo. */
'use strict';

window.iniciarCarameloPessoal = ({ mensagem, botao, baixar, campo, fechar, dialogo, conversar, operacao }) => {
    const normal = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const permitido = () => Boolean(usuarioAtual && ['1', '2'].includes(lojaAtual) && podeVer(lojaAtual));
    const chave = () => 'calvin-caramelo-agenda:' + usuarioAtual;
    const nomeLoja = id => id === '2' ? 'Atacado' : 'Shopping';
    const porId = id => document.getElementById(id);
    const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const formas = { dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Crédito', debito: 'Débito', fiado: 'Fiado', vale: 'Vale' };
    const vistos = new Set();
    let ultimaConsulta = null;
    let ocr = null;
    let registroNotificacoes = null;

    function ler() {
        try {
            const estado = JSON.parse(localStorage.getItem(chave()) || '{}');
            return { tarefas: [], loja: '', alertas: false, ...estado };
        } catch { return { tarefas: [], loja: '', alertas: false }; }
    }

    function salvar(estado) {
        try {
            localStorage.setItem(chave(), JSON.stringify(estado));
            return true;
        } catch {
            mensagem('O navegador não conseguiu salvar a agenda neste aparelho.');
            return false;
        }
    }

    function card(titulo, linhas = [], acoes = []) {
        const no = mensagem(titulo);
        no.classList.add('caramelo-agente');
        if (linhas.length) {
            const lista = document.createElement('ul');
            lista.className = 'caramelo-agente-lista';
            linhas.forEach(linha => {
                const item = document.createElement('li');
                item.textContent = linha;
                lista.append(item);
            });
            no.append(lista);
        }
        if (acoes.length) {
            const barra = document.createElement('div');
            barra.className = 'caramelo-agente-acoes';
            acoes.forEach(([rotulo, agir]) => barra.append(botao(rotulo, () => {
                if (permitido()) agir();
            })));
            no.append(barra);
        }
        return no;
    }

    function ir(secao, loja = lojaAtual, depois) {
        if (!permitido() || !podeAba(secao) || !podeVer(loja)) return;
        fechar();
        if (loja !== lojaAtual) escolherLoja(loja);
        if (lojaAtual !== loja) return;
        if (window.calvinAurora) window.calvinAurora.ir(secao);
        else mostrarSecao(secao);
        if (porId(secao)?.classList.contains('active')) depois?.();
    }

    const irCaixa = (loja, aba) => ir('caixa', loja, () => {
        if (window.calvinAurora) window.calvinAurora.caixa(aba);
        else if (aba === 'receber') void receberFiadoCaixa();
        else cxIr(aba, 1);
    });

    function baixarCSV(nome, linhas) {
        const celula = valor => {
            let texto = String(valor ?? '');
            if (typeof valor !== 'number' && /^[\s]*[=+\-@\r\n\t]/.test(texto)) texto = "'" + texto;
            return '"' + texto.replace(/"/g, '""') + '"';
        };
        const texto = linhas.map(linha => linha.map(celula).join(';')).join('\r\n');
        baixar(new Blob(['\ufeff' + texto], { type: 'text/csv;charset=utf-8' }), nome + '.csv');
    }

    function exportarAgenda(tarefas) {
        const escapar = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
        const dataICS = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
        const eventos = tarefas.filter(t => t.quando).flatMap(t => [
            'BEGIN:VEVENT', 'UID:' + t.id + '@caramelo', 'DTSTAMP:' + dataICS(Date.now()),
            'DTSTART:' + dataICS(t.quando), 'SUMMARY:' + escapar(t.titulo),
            ...(t.repetir === 'semana' ? ['RRULE:FREQ=WEEKLY'] : t.repetir === 'expediente' ? ['RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA'] : []),
            'BEGIN:VALARM', 'TRIGGER:-PT5M', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapar(t.titulo), 'END:VALARM', 'END:VEVENT',
        ]);
        if (!eventos.length) return mensagem('Adicione um lembrete com data e hora para exportar ao calendário.');
        const codificador = new TextEncoder();
        const dobrar = linha => {
            const partes = [];
            let parte = '', total = 0;
            for (const char of linha) {
                const tamanho = codificador.encode(char).length;
                if (total + tamanho > 75) { partes.push(parte); parte = ' '; total = 1; }
                parte += char;
                total += tamanho;
            }
            return [...partes, parte].join('\r\n');
        };
        const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calvin Cell//Caramelo//PT-BR', ...eventos, 'END:VCALENDAR', ''];
        baixar(new Blob([linhas.map(dobrar).join('\r\n')], { type: 'text/calendar;charset=utf-8' }), 'caramelo-agenda.ics');
    }

    function contaFiado(busca) {
        const termo = normal(busca);
        if (!termo || !podeVer('2') || !podeAba('fiado')) return [];
        const contas = Object.entries(cacheFiado).filter(([, c]) => c.loja === '2');
        const exatas = contas.filter(([, c]) => normal(c.nome) === termo);
        return exatas.length ? exatas : contas.filter(([, c]) => normal(c.nome).includes(termo));
    }

    function acoesFiado(id, conta) {
        const abrir = acao => ir('fiado', '2', () => {
            const atual = cacheFiado[id];
            if (!atual || atual.loja !== '2') return;
            porId('buscaFiado').value = atual.nome;
            carregarFiado();
            if (acao === 'cobrar') void cobrarDividaFiado(id);
            if (acao === 'compra') void ajustarSaldoFiado(id, 1);
            if (acao === 'pagamento') void ajustarSaldoFiado(id, -1);
        });
        return [['Ver conta', () => abrir('ver')], ['Nova compra', () => abrir('compra')],
            ...(conta.saldoDevedor > 0 ? [['Preparar cobrança', () => abrir('cobrar')], ['Registrar pagamento', () => abrir('pagamento')]] : [])];
    }

    function mostrarConta(busca) {
        const contas = contaFiado(busca);
        if (contas.length !== 1) return card(contas.length ? 'Qual conta do fiado?' : 'Informe o nome do cliente. Exemplo “Fiado de Marcos Silva”.',
            contas.slice(0, 8).map(([, c]) => c.nome));
        const [id, c] = contas[0];
        const historico = histDe(c);
        ultimaConsulta = { usuario: usuarioAtual, loja: '2', cliente: c.nome };
        return card(c.nome + ' · Atacado', ['Saldo devedor ' + brl(c.saldoDevedor || 0), ...historico.slice(-4).reverse().map(h =>
            [String(h.data || '').split(',')[0], h.tipo === 'pagamento' ? 'Pagamento' : (h.peca || 'Compra'), brl(h.valor)].filter(Boolean).join(' · '))], acoesFiado(id, c));
    }

    function mostrarAgenda() {
        const estado = ler();
        const tarefas = estado.tarefas.slice().sort((a, b) => (a.quando || Infinity) - (b.quando || Infinity));
        const no = card('Minha agenda', tarefas.length ? [] : ['Nenhum lembrete ou nota salvo neste aparelho.'],
            [['Novo lembrete', () => editarTarefa()], ['Nova nota', () => editarTarefa({ nota: true })], ['Exportar para o calendário', () => exportarAgenda(ler().tarefas)]]);
        for (const tarefa of tarefas) {
            const item = document.createElement('div');
            item.className = 'caramelo-agente-tarefa';
            const titulo = document.createElement('strong');
            titulo.textContent = tarefa.titulo;
            const texto = document.createElement('small');
            texto.textContent = tarefa.quando ? dataHora.format(tarefa.quando) + (tarefa.quando <= Date.now() ? ' · Vencido' : '') : 'Nota pessoal';
            const acoes = document.createElement('div');
            acoes.className = 'caramelo-agente-acoes';
            const concluir = botao(tarefa.quando ? 'Concluir' : 'Excluir nota', () => {
                if (!permitido() || tarefa.usuario !== usuarioAtual) return;
                const atual = ler();
                const original = atual.tarefas.find(t => t.id === tarefa.id);
                if (!original) return;
                if (original.quando && original.repetir !== 'nunca') {
                    const proximo = new Date(original.quando);
                    do { proximo.setDate(proximo.getDate() + (original.repetir === 'semana' ? 7 : 1)); }
                    while (proximo.getTime() <= Date.now() || (original.repetir === 'expediente' && proximo.getDay() === 0));
                    original.quando = proximo.getTime();
                } else atual.tarefas = atual.tarefas.filter(t => t.id !== tarefa.id);
                if (!salvar(atual)) return;
                no.remove();
                mostrarAgenda();
            });
            acoes.append(concluir);
            if (tarefa.cliente) acoes.append(botao('Ver conta e cobrança', () => {
                if (permitido() && tarefa.usuario === usuarioAtual) mostrarConta(tarefa.cliente);
            }));
            item.append(titulo, texto, acoes);
            no.append(item);
        }
        return no;
    }

    function editarTarefa({ titulo = '', data, nota = false, cliente = '', repetir = 'nunca' } = {}) {
        const dono = usuarioAtual;
        const no = card(nota ? 'Nova nota pessoal' : 'Novo lembrete');
        const form = document.createElement('form');
        form.className = 'caramelo-agente-form';
        const campoRotulado = (rotulo, elemento) => {
            const label = document.createElement('label');
            label.append(rotulo, elemento);
            form.append(label);
        };
        const assunto = document.createElement(nota ? 'textarea' : 'input');
        assunto.required = true;
        assunto.maxLength = 240;
        assunto.value = titulo;
        campoRotulado(nota ? 'Nota' : 'O que devo lembrar?', assunto);
        const quando = document.createElement('input');
        quando.type = 'datetime-local';
        quando.required = !nota;
        if (data) {
            const local = new Date(data.getTime() - data.getTimezoneOffset() * 60000);
            quando.value = local.toISOString().slice(0, 16);
        }
        const frequencia = document.createElement('select');
        [['nunca', 'Uma vez'], ['semana', 'Toda semana'], ['expediente', 'Segunda a sábado']].forEach(([value, label]) => frequencia.add(new Option(label, value)));
        frequencia.value = repetir;
        if (!nota) { campoRotulado('Data e hora', quando); campoRotulado('Repetição', frequencia); }
        const confirmar = botao(nota ? 'Salvar nota' : 'Salvar lembrete', () => {}, 'btn-assistente-principal');
        confirmar.type = 'submit';
        form.append(confirmar);
        form.addEventListener('submit', event => {
            event.preventDefault();
            if (!permitido() || usuarioAtual !== dono) return;
            const horario = nota ? null : new Date(quando.value).getTime();
            if (!assunto.value.trim() || (!nota && !Number.isFinite(horario))) return;
            const estado = ler();
            if (estado.tarefas.length >= 200) return mensagem('Conclua alguns lembretes para liberar espaço na agenda.');
            estado.tarefas.push({ id: crypto.randomUUID(), usuario: dono, titulo: assunto.value.trim(), quando: horario, cliente, repetir: frequencia.value });
            if (!salvar(estado)) return;
            form.remove();
            mensagem(nota ? 'Nota salva.' : 'Lembrete salvo para ' + dataHora.format(horario) + '.');
        });
        no.append(form);
        assunto.focus();
    }

    function prepararLembrete(frase) {
        const original = frase.replace(/^.*?\b(?:lembre(?:-?me)?|lembra|lembrar|lembrete)\b/i, '').trim();
        const texto = normal(frase);
        const hora = /\b(?:as\s*)?(\d{1,2})(?:\s*[:h]\s*(\d{2})?|\s+horas?\b)/.exec(texto);
        const dia = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(texto);
        const data = new Date();
        const relativo = /\b(?:hoje|amanha)\b/.test(texto);
        const temData = relativo || Boolean(dia);
        if (dia) {
            data.setFullYear(Number(dia[3] || data.getFullYear()), Number(dia[2]) - 1, Number(dia[1]));
            if (data.getMonth() !== Number(dia[2]) - 1 || data.getDate() !== Number(dia[1])) return mensagem('Confira a data do lembrete.');
        } else if (/\bamanha\b/.test(texto)) data.setDate(data.getDate() + 1);
        if (hora && (+hora[1] > 23 || +(hora[2] || 0) > 59)) return mensagem('Informe um horário válido.');
        data.setHours(hora ? Number(hora[1]) : 9, Number(hora?.[2] || 0), 0, 0);
        const cliente = /\bcobrar\s+(.+?)(?:[.!?]|$)/i.exec(frase)?.[1].trim() || '';
        const titulo = cliente ? 'Cobrar ' + cliente : original.replace(/^(?:de\s+)?(?:hoje|amanhã)?\s*(?:às\s*\d{1,2}(?:[:h]\d{0,2})?\s*)?(?:de\s+)?/i, '').trim();
        editarTarefa({ titulo, data: temData ? data : undefined, cliente,
            repetir: /segunda a sabado/.test(texto) ? 'expediente' : /toda semana/.test(texto) ? 'semana' : 'nunca' });
    }

    function conferirAgenda() {
        if (!permitido()) return;
        const estado = ler();
        const vencidos = estado.tarefas.filter(t => t.quando && t.quando <= Date.now() && !vistos.has(t.id + ':' + t.quando));
        if (!vencidos.length) return;
        const avisou = dialogo.open || (estado.alertas && window.Notification?.permission === 'granted');
        if (!avisou) return;
        vencidos.forEach(t => vistos.add(t.id + ':' + t.quando));
        const texto = vencidos.length + (vencidos.length === 1 ? ' lembrete vencido' : ' lembretes vencidos');
        if (dialogo.open) card(texto, [], [['Ver agenda', mostrarAgenda]]);
        else void notificar(texto).catch(() => { vencidos.forEach(t => vistos.delete(t.id + ':' + t.quando)); });
    }

    async function notificar(texto) {
        const opcoes = { body: texto + ' na sua agenda.', tag: 'caramelo-agenda' };
        if (navigator.serviceWorker) {
            registroNotificacoes ??= navigator.serviceWorker.register('./caramelo-notificacoes.js')
                .then(() => navigator.serviceWorker.ready)
                .catch(error => { registroNotificacoes = null; throw error; });
            const registro = await registroNotificacoes;
            await registro.showNotification('Caramelo', opcoes);
        } else new Notification('Caramelo', opcoes);
    }

    function resumo() {
        const loja = lojaAtual;
        const dia = dadosDoDia();
        const caixa = estadoCaixa();
        const atacado = loja === '2';
        const fiado = dia.porTipo.fiado || 0;
        const metricas = [
            [atacado ? 'Vendas sem fiado' : 'Vendas de hoje', dia.totalVendas - fiado],
        ];
        if (atacado) metricas.push(['Fiado recebido', dia.fiadoRecebido], ['Vendas no fiado', fiado]);
        const lembretes = ler().tarefas.filter(t => t.quando && t.quando <= Date.now()).length;
        const baixo = listaRepor(Infinity).length;
        const atrasadas = atacado ? devedoresDaLoja().filter(x => x.s.atrasada).length : 0;
        const os = atacado ? [] : Object.values(cacheConsertos).filter(c => (c.loja || '1') === loja && c.status !== 'concluido');
        const prontas = os.filter(c => c.status === 'pronto').length;
        const avisos = [
            temPendenciasLoja() && 'Lançamentos aguardando envio',
            lembretes && (lembretes === 1 ? '1 lembrete vencido' : lembretes + ' lembretes vencidos'),
            baixo && (baixo === 1 ? '1 item com estoque baixo' : baixo + ' itens com estoque baixo'),
            atrasadas && (atrasadas === 1 ? '1 cobrança atrasada' : atrasadas + ' cobranças atrasadas'),
            os.length && (os.length === 1 ? '1 ordem de serviço aberta' : os.length + ' ordens de serviço abertas') +
                (prontas ? ' · ' + prontas + (prontas === 1 ? ' pronta para retirada' : ' prontas para retirada') : ''),
        ].filter(Boolean);
        const no = card('Resumo de hoje', [], [
            ['Ver caixa', () => irCaixa(loja, 'inicio')], ['Para amanhã', () => operacao.listar('venda', loja)], ['Minha agenda', mostrarAgenda],
            ['Reposição', () => estoque('reposicao')], ...(atacado ? [['Cobranças', () => operacao('fiado')]] : [['Consertos', () => operacao('consertos')]]),
        ]);
        no.classList.add('caramelo-resumo');
        const titulo = no.querySelector('p');
        const cabecalho = document.createElement('header');
        titulo.before(cabecalho);
        const heading = document.createElement('h3');
        heading.textContent = titulo.textContent;
        titulo.remove();
        const local = document.createElement('span');
        local.textContent = nomeLoja(loja);
        cabecalho.append(heading, local);
        const valores = document.createElement('dl');
        valores.className = 'caramelo-resumo-valores';
        const destaque = ['Dinheiro esperado na gaveta', dia.esperado];
        [destaque, ...metricas].forEach(([rotulo, valor], index) => {
            const item = document.createElement('div');
            const dt = document.createElement('dt');
            const dd = document.createElement('dd');
            dt.textContent = rotulo;
            dd.textContent = brl(valor);
            item.append(dt, dd);
            if (index === 0) {
                const estado = document.createElement('dd');
                estado.className = 'caramelo-resumo-estado';
                estado.textContent = { aberto: 'Caixa aberto', fechado: 'Caixa fechado', nao_aberto: 'Aguardando abertura' }[caixa.estado] || caixa.estado;
                item.append(estado);
            }
            valores.append(item);
        });
        cabecalho.after(valores);
        if (avisos.length) {
            const atencao = document.createElement('ul');
            atencao.className = 'caramelo-resumo-avisos';
            atencao.setAttribute('aria-label', 'Atenção hoje');
            avisos.forEach(aviso => {
                const item = document.createElement('li');
                item.textContent = aviso;
                atencao.append(item);
            });
            valores.after(atencao);
        }
        return no;
    }

    function estoque(modo, filtro = '', loja = lojaAtual) {
        if (!podeAba('estoque') || !podeVer(loja)) return mensagem('Sua conta não pode consultar o estoque desta loja.');
        const oposta = loja === '1' ? '2' : '1';
        const itens = Object.entries(cacheProdutos).filter(([, p]) => lojaDoProduto(p) === loja);
        const termo = normal(filtro);
        const comTermo = itens.filter(([, p]) => normal(p.nome).includes(termo));
        if (modo === 'comparar') {
            if (!podeVer(oposta)) return mensagem('Sua conta tem acesso somente ao estoque desta loja.');
            if (!termo) return card('Digite o nome da peça para comparar.', ['Exemplo “Comparar estoque de tela A54”.']);
            const pares = Object.values(cacheProdutos).filter(p => [loja, oposta].includes(lojaDoProduto(p)) && normal(p.nome).includes(termo));
            return card('Comparação de estoque', pares.length ? pares.slice(0, 14).map(p => p.nome + ' · ' + nomeLoja(lojaDoProduto(p)) + ' · ' + p.quantidade + ' un.') : ['Nenhum produto encontrado nas lojas.']);
        }
        const vendidos = unidadesVendidas(30);
        const selecionados = modo === 'reposicao' ? (loja === lojaAtual ? listaRepor(Infinity).map(({ id, p, vendidos: qtd }) => [id, p, qtd]) : itens.filter(([,p]) => estoqueBaixo(p)).sort(([,a],[,b]) => a.quantidade - b.quantidade))
            : comTermo.filter(([id, p]) => modo !== 'parado' || p.quantidade > 0 && !vendidos[id] && !vendidos['n:' + String(p.nome || '').toLowerCase()]).map(([id, p]) => [id, p]);
        const rotulos = { reposicao: 'Itens para repor', parado: 'Estoque sem vendas nos últimos 30 dias', contagem: 'Lista de contagem de estoque' };
        return card(rotulos[modo] + ' · ' + nomeLoja(loja), selecionados.length ? selecionados.slice(0, 10).map(([, p, qtd]) =>
            p.nome + ' · ' + p.quantidade + ' un.' + (qtd ? ' · ' + qtd + ' vendidas em 30 dias' : '')) : ['Nenhum item encontrado.'], [
            ['Baixar lista em CSV', () => baixarCSV('caramelo-' + modo, [['Peça', 'Em estoque', ...(modo === 'contagem' ? ['Quantidade contada'] : [])], ...selecionados.map(([, p]) => [p.nome, p.quantidade, ...(modo === 'contagem' ? [''] : [])])])],
            ['Abrir estoque', () => ir('estoque', loja, modo === 'reposicao' ? esVerRepor : undefined)],
            ...(modo === 'reposicao' ? [['Preparar pedido', () => ir('pedidos', loja, () => {
                porId('modeloPedido').value = selecionados[0]?.[1].nome || '';
                porId('qtdPedido').focus();
            })]] : []),
        ]);
    }

    function relatorio(texto) {
        const loja = /\batacado\b/.test(texto) ? '2' : /\bshopping\b/.test(texto) ? '1' : lojaAtual;
        if (!podeAba('relatorios') || !podeVer(loja)) return mensagem('Sua conta não pode consultar esse relatório.');
        const dias = Number(/\b(\d{1,3})\s+dias\b/.exec(texto)?.[1] || 0);
        const data = new Date();
        data.setHours(0, 0, 0, 0);
        if (dias > 1) data.setDate(data.getDate() - dias + 1);
        const r = relResumo(loja, { ini: data.getTime() });
        const pagamentos = Object.entries(r.porPag).map(([tipo, valor]) => (formas[tipo] || tipo) + ' · ' + brl(valor));
        const linhas = [
            'Faturamento ' + brl(r.faturamento) + ' · ' + r.vendas + ' vendas',
            'Ticket médio ' + (r.vendas ? brl(r.ticket) : '—'),
            'Margem bruta dos itens com custo ' + (r.margem === null ? 'sem custo cadastrado' : new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(r.margem)),
            ...(r.top.length ? ['Mais vendidos em valor · ' + r.top.map(p => p.nome).join(', ')] : []), ...pagamentos,
        ];
        return card('Relatório · ' + nomeLoja(loja) + ' · ' + (dias > 1 ? dias + ' dias' : 'Hoje'), linhas, [
            ['Baixar CSV', () => baixarCSV('relatorio-caramelo', [['Indicador', 'Valor'], ['Vendas', r.vendas], ['Faturamento', r.faturamento], ['Ticket médio', r.ticket], ...Object.entries(r.porPag)])],
            ['Abrir Relatórios', () => ir('relatorios', loja)],
        ]);
    }

    function operacao(modo, busca = '') {
        const loja = lojaAtual;
        const termo = normal(busca);
        if (modo === 'fiado') {
            if (!podeVer('2') || !podeAba('fiado')) return mensagem('Sua conta não pode consultar o fiado.');
            if (termo) return mostrarConta(busca);
            const atuais = Object.entries(cacheFiado).filter(([, c]) => c.loja === '2' && c.saldoDevedor > 0)
                .sort(([, a], [, b]) => b.saldoDevedor - a.saldoDevedor);
            return card('Fiado a receber · Atacado', atuais.slice(0, 8).map(([, c]) => c.nome + ' · ' + brl(c.saldoDevedor)), [
                ...atuais.slice(0, 3).map(([, c]) => [c.nome, () => mostrarConta(c.nome)]), ['Abrir Fiado', () => ir('fiado', '2')],
            ]);
        }
        if (!podeAba(modo)) return mensagem('Sua conta não tem acesso a essa área.');
        if (modo === 'consertos') {
            const prontos = /^(?:prontos|para retirar|aguardando retirada)$/.test(termo);
            const pecas = /^(?:aguardando peca|aguardando pecas|sem peca)$/.test(termo);
            const dias = /(?:ha|mais de)\s+(\d+)\s+dias/.exec(termo)?.[1];
            const limite = dias ? Date.now() - Number(dias) * 86400000 : 0;
            const ordens = Object.values(cacheConsertos).filter(c => (c.loja || '1') === loja).filter(c => {
                if (prontos) return c.status === 'pronto';
                if (pecas) return c.status === 'peca';
                if (limite) return !['pronto', 'concluido'].includes(c.status) && tsData(c.data) > 0 && tsData(c.data) <= limite;
                return termo
                ? [c.nome, c.modelo, c.numeroOS].some(s => normal(s).includes(termo))
                : c.status !== 'concluido';
            });
            const avisos = ordens.filter(c => c.status === 'pronto' && telWhats(c.telefone)).slice(0, 3).map(c => [
                'Preparar aviso · ' + c.numeroOS, () => {
                    const atual = Object.values(cacheConsertos).find(os => os.numeroOS === c.numeroOS && (os.loja || '1') === loja);
                    if (!atual || atual.status !== 'pronto' || !podeVer(loja)) return mensagem('Confira o status dessa ordem em Consertos.');
                    const tel = telWhats(atual.telefone);
                    if (!tel) return mensagem('Esta ordem está sem telefone válido.');
                    const rascunho = 'Olá, ' + atual.nome + '! Seu ' + atual.modelo + ' (' + atual.numeroOS + ') está pronto para retirada na Calvin Cell.';
                    card('Aviso de retirada · ' + atual.numeroOS, [rascunho], [['Abrir WhatsApp', () => window.open(
                        'https://wa.me/' + tel + '?text=' + encodeURIComponent(rascunho), '_blank', 'noopener,noreferrer',
                    )]]);
                },
            ]);
            return card('Consertos · ' + nomeLoja(loja), ordens.length ? ordens.slice(0, 10).map(c =>
                [c.numeroOS, c.nome, c.modelo, STATUS_OS.find(s => s.v === c.status)?.rotulo || c.status].filter(Boolean).join(' · ')) : ['Nenhuma ordem de serviço encontrada.'], [
                ...avisos,
                ['Abrir Consertos', () => ir('consertos', loja, () => {
                    filtroOS = prontos ? 'pronto' : pecas ? 'peca' : null;
                    porId('buscaOS').value = prontos || pecas || limite ? '' : busca;
                    carregarConsertos();
                })],
            ]);
        }
        const entregas = Object.values(cacheEntregas).filter(e => (e.loja || '2') === loja && !e.comissaoPaga);
        return card('Entregas e repasses · ' + nomeLoja(loja), entregas.length ? entregas.slice(0, 10).map(e =>
            [e.entregador, e.cliente, brl(comissaoDe(e))].filter(Boolean).join(' · ')) : ['Nenhum repasse pendente nesta loja.'],
            loja === '2' ? [['Abrir Entregas', () => ir('entregas', loja)]] : []);
    }

    function prepararCaixa(texto, frase) {
        const loja = /\batacado\b/.test(texto) ? '2' : /\bshopping\b/.test(texto) ? '1' : lojaAtual;
        if (!podeVer(loja) || !podeAba('caixa')) return mensagem('Sua conta não tem acesso a esse caixa.');
        if (/\bfechamento|gaveta\b/.test(texto)) {
            const linhas = loja === lojaAtual ? [
                'Dinheiro esperado ' + brl(dadosDoDia().esperado),
                temPendenciasLoja() ? 'Envie os lançamentos que estão na fila antes de fechar.' : 'Nenhum lançamento na fila de envio.',
            ] : [];
            return card('Preparar fechamento · ' + nomeLoja(loja), linhas, [
                ['Conferir gaveta', () => irCaixa(loja, 'fechamento')],
                ['Extrato', () => irCaixa(loja, 'extrato')],
            ]);
        }
        const despesa = /\bdespesa\b/.test(texto);
        const recibo = /\brecibo\b/.test(texto);
        const devolucao = /\bdevolucao\b/.test(texto);
        if (recibo) {
            const busca = normal(frase.split(/\brecibo\b/i).slice(1).join(' '))
                .replace(/^(?:(?:da|de)\s+)?(?:venda\s+)?/, '').replace(/\s+(?:no|na|do|da)\s+(?:atacado|shopping)[!?\.]?$/, '');
            const vendas = Object.entries(cacheVendas).filter(([id, v]) => v.loja === loja && ativa(v) && (
                busca ? /^#?\d+$/.test(busca) && id.endsWith(busca.replace(/^#/, '')) || normal([v.cliente, resumoItens(v)].join(' ')).includes(busca)
                    : (v.data || '').startsWith(hojeStr())
            )).sort(([a], [b]) => Number(b) - Number(a)).slice(0, 5);
            return card('Recibos · ' + nomeLoja(loja), vendas.length ? vendas.map(([, v]) =>
                [v.data, resumoItens(v), brl(v.valor)].filter(Boolean).join(' · ')) : ['Nenhuma venda encontrada.'], [
                ...vendas.map(([id]) => ['Ver recibo ' + id.slice(-6), () => ir('caixa', loja, () => {
                    const atual = cacheVendas[id];
                    if (atual?.loja === loja && ativa(atual)) void reciboVenda(id);
                })]),
                ['Abrir extrato', () => irCaixa(loja, 'extrato')],
            ]);
        }
        const rascunho = /\bdespesa\s+(?:de\s+)?(.+)$/i.exec(frase)?.[1] || '';
        const valor = /(?:r\$\s*)(\d+(?:[.,]\d{1,2})?)/i.exec(rascunho);
        const descricao = rascunho.replace(/\s+(?:no|na|do|da)\s+(?:atacado|shopping)[!?\.]?$/i, '')
            .replace(/\s*(?:por|de)?\s*r\$\s*\d+(?:[.,]\d{1,2})?/i, '').trim();
        return card((devolucao ? 'Preparar devolução' : 'Preparar despesa') + ' · ' + nomeLoja(loja), descricao ? [descricao] : [], [
            [devolucao ? 'Escolher venda e itens' : 'Revisar despesa', () => {
                if (devolucao) ir('devolucoes', loja, () => dvIniciar('devolucao'));
                else if (despesa) {
                    irCaixa(loja, 'despesas');
                    if (lojaAtual === loja && porId('caixa')?.classList.contains('active')) {
                        porId('despesaDescricao').value = descricao;
                        if (valor) porId('despesaValor').value = valor[1].replace(',', '.');
                        porId('despesaDescricao').focus();
                    }
                }
            }],
        ]);
    }

    function preferencias() {
        const estado = ler();
        const linhas = ['Agenda e preferências ficam neste navegador, por conta.'];
        if (estado.loja) linhas.push('Loja preferida · ' + nomeLoja(estado.loja));
        return card('Preferências do Caramelo', linhas, [
            ['Salvar ' + nomeLoja(lojaAtual) + ' como preferida', () => {
                const novo = ler();
                novo.loja = lojaAtual;
                if (salvar(novo)) mensagem('Loja preferida salva.');
            }],
            ...(estado.loja && podeVer(estado.loja) && estado.loja !== lojaAtual ? [['Ir à loja preferida', () => ir('painel', estado.loja)]] : []),
            ['Ativar alertas com o site aberto', async () => {
                const dono = usuarioAtual;
                try {
                    if (!window.Notification || await Notification.requestPermission() !== 'granted') {
                        mensagem('Este navegador não liberou notificações. Você pode exportar os lembretes para o calendário.');
                        return;
                    }
                    if (!permitido() || usuarioAtual !== dono) return;
                    if (salvar({ ...ler(), alertas: true })) mensagem('Notificações habilitadas enquanto o sistema estiver aberto.');
                } catch { mensagem('Não consegui ativar notificações neste navegador. Você pode exportar os lembretes para o calendário.'); }
            }],
        ]);
    }

    async function lerImagem(file) {
        if (!file || !file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) return mensagem('Selecione uma imagem de até 12 MB.');
        const dono = usuarioAtual;
        const no = card('Lendo a imagem neste aparelho…');
        let worker;
        try {
            ocr ??= import('https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js').catch(error => { ocr = null; throw error; });
            const { default: tesseract } = await ocr;
            worker = await tesseract.createWorker('por', 1, {
                workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',
                corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
                langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/por@1.0.0/4.0.0_best_int',
            });
            const { data } = await worker.recognize(file);
            if (!dialogo.open || usuarioAtual !== dono || !no.isConnected) return;
            no.remove();
            const texto = data.text.trim();
            if (!texto) return mensagem('Não encontrei texto legível nessa imagem.');
            card('Texto extraído', [texto.slice(0, 2500)], [['Usar no rascunho', () => { campo.value = texto.slice(0, campo.maxLength); campo.focus(); }]]);
        } catch {
            if (no.isConnected && usuarioAtual === dono) { no.remove(); mensagem('Não consegui carregar ou executar a leitura da imagem neste navegador.'); }
        } finally { if (worker) await worker.terminate(); }
    }

    function ditar() {
        const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Speech || !('processLocally' in Speech.prototype)) return mensagem('O ditado local não está disponível neste navegador. Você ainda pode digitar ou ler uma imagem.');
        const dono = usuarioAtual;
        const voz = new Speech();
        voz.lang = 'pt-BR';
        voz.processLocally = true;
        voz.onresult = e => {
            if (!dialogo.open || usuarioAtual !== dono) return;
            campo.value = [campo.value, e.results[0][0].transcript].filter(Boolean).join(' ').slice(0, campo.maxLength);
            campo.focus();
        };
        voz.onerror = () => { if (dialogo.open && usuarioAtual === dono) mensagem('O reconhecimento local em português requer suporte e pacote de voz no navegador.'); };
        dialogo.addEventListener('close', () => voz.abort(), { once: true });
        try { voz.start(); } catch { mensagem('Não consegui iniciar o microfone.'); }
    }

    async function diagnosticoDoDia(ontem = false) {
        if (usuarioAtual !== 'davi' || !podeAba('atividades')) return mensagem('O diagnóstico do Caramelo é restrito à administração.');
        const dia = new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit' })
            .format(new Date(Date.now() - (ontem ? 86400000 : 0)));
        try {
            const dados = (await db.ref('caramelo_diagnosticos/' + dia).once('value')).val() || {};
            if (usuarioAtual !== 'davi' || !dialogo.open) return;
            const estados = { precisa_detalhes:'Precisaram de detalhes', previa_aberta:'Prévias abertas', confirmado:'Operações confirmadas',
                cancelado:'Cancelamentos', falha_ao_salvar:'Falhas ao salvar', erro:'Erros de encaminhamento', interrompido:'Interrupções', roteado:'Pedidos encaminhados', indisponivel:'Indisponíveis' };
            const grupos = Object.entries(estados).map(([id, label]) => [label, Object.values(dados).filter(r => r.resultado === id).length])
                .filter(([,n]) => n > 0);
            const motivos = Object.values(dados).filter(r => ['precisa_detalhes','erro','falha_ao_salvar'].includes(r.resultado));
            const tipos = Object.entries(motivos.reduce((s,r) => ({ ...s, [r.tipo]:(s[r.tipo] || 0) + 1 }), {})).sort((a,b) => b[1]-a[1]).slice(0,3);
            card('Diagnóstico privado · ' + dia, [
                ...(grupos.length ? grupos.map(([r,n]) => r + ' · ' + n) : ['Nenhum diagnóstico registrado neste dia.']),
                ...tipos.map(([tipo,n]) => 'Ponto de atenção · ' + tipo + ' · ' + n),
            ]);
        } catch { if (usuarioAtual === 'davi' && dialogo.open) mensagem('Não foi possível consultar o diagnóstico. Confira as permissões do Firebase.'); }
    }

    function ferramentas() {
        const no = card('Ferramentas do Caramelo', [], [
            ['Minha agenda', mostrarAgenda], ['Resumo do dia', resumo], ['Reposição', () => estoque('reposicao')],
            ['Agenda compartilhada', () => operacao.listar('agenda')], ['Para amanhã', () => operacao.listar('venda')],
            ['Orçamentos', () => operacao.listar('orcamento')], ['Avisos de reposição', () => operacao.listar('alerta')],
            ['Fiado', () => operacao('fiado')], ['Fila de cobrança', () => ir('fiado', '2', abrirFilaCobranca)], ['Consertos', () => operacao('consertos')], ['Entregas', () => operacao('entregas')],
            ['Relatório de hoje', () => relatorio('hoje')], ['Fechamento', () => prepararCaixa('fechamento', 'Fechamento')],
            ['Ditar mensagem', ditar], ['Conversa livre', () => { campo.value = 'Converse sobre '; campo.focus(); }],
            ...(usuarioAtual === 'davi' ? [['Diagnóstico privado', () => void diagnosticoDoDia()]] : []),
            ['Preferências', preferencias],
        ]);
        const imagem = document.createElement('input');
        imagem.type = 'file';
        imagem.accept = 'image/*';
        imagem.hidden = true;
        imagem.addEventListener('change', () => { if (imagem.files[0]) void lerImagem(imagem.files[0]); imagem.value = ''; });
        no.querySelector('.caramelo-agente-acoes').append(botao('Ler imagem', () => imagem.click()), imagem);
    }

    function responderConversa(frase) {
        if (!permitido()) return false;
        const saudacao = normal(frase).replace(/[!?.\s]+$/g, '').replace(/,?\s+caramelo$/, '');
        if (/^(?:oi|ola|bom dia|boa tarde|boa noite)$/.test(saudacao)) { card('Oi! O que vamos resolver hoje?', [], [['Resumo do dia', resumo], ['Minha agenda', mostrarAgenda], ['Ferramentas', ferramentas]]); return true; }
        if (/^(?:(?:eu\s+)?te amo(?:\s+muito)?|(?:eu\s+)?amo voce|adoro voce)$/.test(saudacao)) {
            mensagem('Aww, valeu pelo carinho! 🐾 Tô aqui com você.');
            return true;
        }
        if (/^(?:obrigad[oa](?:\s+muito)?|muito obrigad[oa]|valeu|brigad[oa])$/.test(saudacao)) {
            mensagem('De nada! Se precisar, é só chamar. 🐾');
            return true;
        }
        if (/^(?:tudo bem|como voce (?:esta|ta)|oi\s*,?\s+tudo bem)$/.test(saudacao)) {
            mensagem('Tudo bem por aqui! 🐾 E por aí, como tá o seu dia?');
            return true;
        }
        return false;
    }

    function responder(frase) {
        if (!permitido()) return false;
        frase = frase.replace(/^\s*(?:oi[, ]+)?caramelo[,!:\s]+/i, '').trim();
        const texto = normal(frase);
        if (/^(?:converse|conversar)\b/.test(texto)) conversar(frase.replace(/^\S+\s*[:\-]?\s*/, ''));
        else if (/\b(?:lembra|lembre|lembrar|lembrete)\b/.test(texto) && !/^meus lembretes/.test(texto)) prepararLembrete(frase);
        else if (/^(?:anot(?:a|e|ar)|salv(?:a|e|ar) nota)\b/.test(texto)) editarTarefa({ nota: true, titulo: frase.replace(/^[^\s]+\s*(?:nota\s*)?[:\-]?\s*/i, '') });
        else if (/\b(?:minha agenda|meus lembretes|minhas notas|tarefas de hoje)\b/.test(texto)) mostrarAgenda();
        else if (/^(?:resumo|o que (?:falta|preciso fazer))\b/.test(texto) && !/relatorio|dias/.test(texto)) resumo();
        else if (/^(?:diagnostico(?: do caramelo)?|erros do caramelo)\b/.test(texto)) void diagnosticoDoDia(/\bontem\b/.test(texto));
        else if (/^(?:preferencias|configuracoes|memoria)\b/.test(texto)) preferencias();
        else if (/^(?:ajuda|ferramentas|o que voce (?:faz|pode fazer))\b/.test(texto)) ferramentas();
        else if (/\bcomparar (?:o )?estoque\b/.test(texto)) estoque('comparar', frase.replace(/^.*?\bestoque\b(?:\s+(?:de|das?|dos?))?\s*/i, ''));
        else if (/\b(?:estoque parado|estoque sem vendas|estoque sem giro)\b/.test(texto)) estoque('parado');
        else if (/\b(?:contagem|inventario)\b/.test(texto) && !/\bgaveta\b/.test(texto)) estoque('contagem');
        else if (/\b(?:repor|estoque baixo|precisa de reposicao|pedido (?:de pecas|ao fornecedor)|lista de reposicao)\b/.test(texto) && !/\b(?:arte|campanha)\b/.test(texto)) {
            const loja = /\bshopping\b/.test(texto) ? '1' : /\batacado\b/.test(texto) ? '2' : lojaAtual;
            estoque('reposicao', '', loja);
        }
        else if (/\b(?:ticket medio|margem|faturamento|relatorio|mais vendidos|formas de pagamento)\b/.test(texto)) relatorio(texto);
        else if (/^(?:e (?:o )?saldo|quanto (?:ele|ela) deve)[?.!\s]*$/.test(texto) && ultimaConsulta?.usuario === usuarioAtual && ultimaConsulta.loja === '2') mostrarConta(ultimaConsulta.cliente);
        else if (/^(?:receber|registrar pagamento de)\s+fiado\b/.test(texto)) {
            const cliente = frase.replace(/^(?:receber|registrar pagamento de)\s+fiado(?:\s+(?:do|de|da))?\s*/i, '').trim();
            if (!podeVer('2') || !podeAba('fiado')) mensagem('Sua conta não pode consultar o fiado.');
            else if (cliente) mostrarConta(cliente);
            else card('Receber fiado · Atacado', [], [['Escolher cliente', () => irCaixa('2', 'receber')]]);
        }
        else if (/\b(?:fiado recebido|vendas? no fiado|fiado vendido)\b/.test(texto)) {
            if (!podeVer('2') || !podeAba('fiado')) mensagem('Sua conta não pode consultar o fiado.');
            else {
                const inicio = new Date();
                inicio.setHours(0, 0, 0, 0);
                const hoje = relResumo('2', { ini: inicio.getTime() });
                card('Fiado de hoje · Atacado', ['Fiado recebido ' + brl(hoje.fiadoPago), 'Vendas no fiado ' + brl(hoje.porPag.fiado || 0)], [['Abrir Fiado', () => ir('fiado', '2')]]);
            }
        }
        else if (/^(?:fila de cobranca|quem cobrar(?: hoje)?|cobrar (?:todos os )?atrasados)\b/.test(texto)) ir('fiado', '2', abrirFilaCobranca);
        else if (/^(?:fiado|cobrancas|cobrar|quem (?:deve|esta devendo)|conta do cliente)\b/.test(texto)) {
            const busca = frase.replace(/^(?:fiado|cobranças|cobrar|quem (?:deve|está devendo)|conta do cliente)(?:\s+(?:de|do|da))?\s*/i, '').replace(/[.!?]$/, '');
            operacao('fiado', busca);
        }
        else if (/^(?:(?:ver|buscar|consultar|localizar)\s+)?(?:consertos?|os|ordem de servico)\b/.test(texto)) operacao('consertos', frase.replace(/^.*?\b(?:consertos?|os|ordem de serviço)\b\s*#?\s*/i, ''));
        else if (/\b(?:entregas|repasses|repasse)\b/.test(texto)) operacao('entregas');
        else if (/\b(?:fech(?:ar|a|e) (?:o )?caixa)\b/.test(texto)) prepararCaixa(texto + ' fechamento', frase);
        else if (/\b(?:fechamento|gaveta|recibo|despesa|devolucao)\b/.test(texto)) prepararCaixa(texto, frase);
        else return false;
        return true;
    }

    document.addEventListener('calvin:loja', () => { ultimaConsulta = null; });
    window.setInterval(conferirAgenda, 30000);
    return { responder, responderConversa, resumo, mostrarAgenda, ferramentas, conferirAgenda };
};

