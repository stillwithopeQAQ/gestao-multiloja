/* Assistente de peças da demonstração. Cada loja usa seu próprio catálogo. */
(() => {
    'use strict';

    const dialogo = document.getElementById('assistentePecas');
    const abrir = document.getElementById('abrirAssistentePecas');
    const mensagens = document.getElementById('assistenteMensagens');
    const feed = document.getElementById('assistenteFeed');
    const inicio = document.getElementById('assistenteInicio');
    const form = document.getElementById('assistenteForm');
    const campo = document.getElementById('assistentePergunta');
    const sugestoesBusca = document.getElementById('assistenteSugestoes');
    const chipsBusca = document.getElementById('assistenteChips');
    const filtros = [];
    const painel = document.getElementById('assistentePainel');
    const alternarPainel = document.getElementById('assistenteAlternarPainel');
    const navegacao = document.getElementById('assistenteNavegacao');
    const recentes = document.getElementById('assistenteRecentes');
    const modoConversa = document.getElementById('assistenteModo');
    const normalizar = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const formatoPreco = p => p === null || p === undefined ? 'A consultar' : brl(p);
    const podeConsultar = () => Boolean(usuarioAtual && typeof CalvinAcessos !== 'undefined' && (CalvinAcessos.podeUsarAssistentePecas ? CalvinAcessos.podeUsarAssistentePecas() : CalvinAcessos.podeUsarCaramelo()) && podeVer(lojaAtual) && lojaAtual !== '3');
    const podeEditar = () => podeConsultar() && CalvinAcessos.podeEditarEstoque() && lojaAtual === '2';
    const nomeLoja = loja => loja === '2' ? 'Atacado' : 'Shopping';
    const produtosDaLoja = loja => Object.entries(cacheProdutos).filter(([, p]) => lojaDoProduto(p) === loja);
    let sessao = '';
    let gravando = false;
    let conversaPronta;
    const operacao = window.iniciarCarameloOperacao({
        dialogo, mensagem, botao, acoes, tabela, selecionar, campoAssistente, normalizar, interpretar, copiar,
        consultar, produtosDaLoja, mostrarConsulta, abrirCarrinho, fecharJanela,
    });
    function conversaNativa(texto) {
        if (agente.responderConversa(texto)) return;
        const aviso = mensagem('Para esta pergunta, o modo nativo oferece as ferramentas da loja. Você pode consultar peças, ver a agenda ou pedir um resumo do dia.');
        acoes(aviso, botao('Ferramentas', agente.ferramentas), botao('Resumo do dia', agente.resumo)).className = 'caramelo-agente-acoes';
    }

    function carregarConversa() {
        conversaPronta ??= import('./caramelo-conversa.js')
            .then(({ criarConversaCaramelo }) => criarConversaCaramelo({
                dialogo, mensagem, nativo: conversaNativa,
                atualizarModo: texto => { modoConversa.textContent = texto; },
            }))
            .catch(error => { conversaPronta = null; throw error; });
        return conversaPronta;
    }

    function conversar(texto, sugerir) {
        const palavras = normalizar(texto);
        if (/\b(?:cpf|cnpj|rg|senha)\b/.test(palavras) || /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/i.test(texto)) {
            const aviso = mensagem('Para consultar cadastros ou dados de clientes, use as ferramentas da loja.');
            acoes(aviso, botao('Ferramentas', agente.ferramentas)).className = 'caramelo-agente-acoes';
            return;
        }
        const chave = usuarioAtual + ':' + lojaAtual;
        void carregarConversa().then(enviar => {
            if (dialogo.open && chave === usuarioAtual + ':' + lojaAtual) enviar(texto, sugerir);
        }).catch(() => {
            if (dialogo.open && chave === usuarioAtual + ':' + lojaAtual) mensagem('A conversa livre está indisponível. Você ainda pode usar as ferramentas da loja.');
        });
    }
    const agente = window.iniciarCarameloPessoal({
        mensagem, botao, baixar, campo, dialogo, fechar: () => fecharJanela(false, false),
        conversar, operacao,
    });

    function normalizarConsulta(texto) {
        return normalizar(texto)
            .replace(/\biphones\b/g, 'iphone')
            .replace(/\b(\d{1,2})\s+peo\b/g, '$1 pro')
            .replace(/\b(iphone|galaxy|moto)\s*(?=\d)/g, '$1 ')
            .replace(/\b(\d{1,2})\s*(pro|max|plus|mini)\b/g, '$1 $2')
            .replace(/\b([cs]) aro\b/g, (_, letra) => (letra === 'c' ? 'com' : 'sem') + ' aro');
    }

    function pedeImagem(texto) {
        const pedido = normalizar(texto).replace(/^(?:(?:por favor|caramelo|pode|poderia|quero|eu quero|gostaria de) )+/, '');
        return /^(?:desenh(?:a|e|ar)|ilustr(?:a|e|ar))\b/.test(pedido) ||
            (/^(?:cri(?:a|e|ar)|ger(?:a|e|ar)|fa(?:z|ca|zer)|mont(?:a|e|ar)|produz(?:a|ir)?)\b/.test(pedido) &&
                /\b(?:imag(?:em|ens)|arte|cartaz|banner|ilustracao|foto|campanha)\b/.test(pedido));
    }

    function interpretar(frase) {
        const texto = String(frase).trim();
        const normal = normalizarConsulta(texto);
        const tipo = /^(?:(?:por favor|pode|quero|preciso) )*(?:atualiz\w*|alter\w*|mud\w*|reajust\w*|edit\w*|corrig\w*|(?:coloca\w*|deixa\w*) (?=.*(?:valor|preco|r\s+\d)))\b/.test(normal) ? 'atualizar'
            : /\b(lista|listar|liste|tabela|catalogo)\b/.test(normal) ? 'lista' : 'consulta';
        const precoMatch = texto.match(/\b(?:para|por)\s*(?:r\$\s*)?(\d+(?:[.,]\d{3})*(?:[.,]\d{1,2})?)\s*(?:reais?)?\s*[.!?]?$/i)
            || (tipo === 'atualizar' ? texto.match(/r\$\s*(\d+(?:[.,]\d{3})*(?:[.,]\d{1,2})?)\s*[.!?]?$/i) : null);
        const valor = precoMatch?.[1];
        const preco = valor ? Number(valor.includes(',') ? valor.replace(/\./g, '').replace(',', '.') : valor.replace(/\.(?=\d{3}(?:\.|$))/g, '')) : null;
        const termo = precoMatch ? normalizarConsulta(texto.slice(0, precoMatch.index)) : normal;
        const categoria = /\b(tela[s]?|frontal|frontais)\b/.test(termo) ? 'frontais'
            : /\bbaterias?\b/.test(termo) ? 'baterias' : /\bdocks?\b/.test(termo) ? 'docks e conectores'
            : /\btampas?\b/.test(termo) ? 'componentes de reparo' : /\bdisplays?\b/.test(termo) ? 'displays'
            : /\btouch\b/.test(termo) ? 'touch' : '';
        let palavras = termo.replace(/\b(?:com|e seus) (?:os )?(?:valores|precos)\b/g, '').split(' ').filter(p => p && !/^(quero|qual|quais|quanto|ta|esta|custa|custam|tem|mostra|mostre|me|diga|o|a|as|os|um|uma|do|da|das|dos|de|no|na|da|em|e|para|por|nome|modelo|valor|valores|preco|precos|estoque|disponivel|disponiveis|todas|todos|toda|todo|completa|completo|peca|pecas|atualiz\w*|alter\w*|mud\w*|reajust\w*|edit\w*|corrig\w*|coloca\w*|deixa\w*|gere|gera|crie|criar|faz|faca|fazer|montar|monte|lista|listar|liste|tabela|catalogo|cliente|clientes|enviar|oferta|promocao|promocional|imagem|arte|cartaz|tel[a-z]*|frontal|frontais|baterias?|docks?|tampas?|simples|traseiras?|displays?|touch|hoje|agora|real|reais)$/.test(p));
        const variante = /\b(com|sem)\s+aro\b/.exec(termo)?.[0] || '';
        if (variante) palavras = palavras.filter(p => !['com', 'sem', 'aro'].includes(p));
        if (categoria === 'frontais' && /^\d{1,2}(?: (?:pro|max|plus|mini|g|s))*$/.test(palavras.join(' '))) palavras.unshift('iphone');
        return { tipo, preco, categoria, palavras, variante, simples: categoria === 'componentes de reparo' && /\bsimples\b/.test(termo), lote: /\b(todas|todos|toda|todo)\b/.test(termo),
            selecaoAmpla: tipo === 'lista' && !categoria && !palavras.length && /\b(todas|todos|completa|completo)\b/.test(termo) };
    }

    function termoParecido(termo, candidato) {
        if (termo === candidato) return true;
        if (termo.length < 4 || /\d/.test(termo + candidato) || Math.abs(termo.length - candidato.length) > 1) return false;
        let i = 0;
        while (i < termo.length && termo[i] === candidato[i]) i++;
        if (termo.length > candidato.length) return termo.slice(i + 1) === candidato.slice(i);
        if (termo.length < candidato.length) return termo.slice(i) === candidato.slice(i + 1);
        return termo.slice(i + 1) === candidato.slice(i + 1) ||
            (termo[i] === candidato[i + 1] && termo[i + 1] === candidato[i] && termo.slice(i + 2) === candidato.slice(i + 2));
    }

    function consultar(registros, pedido, aproximar = false) {
        if (!pedido.categoria && !pedido.palavras.length && !pedido.selecaoAmpla) return [];
        return registros.filter(([, p]) => {
            const caminho = caminhoEstoque(p).map(normalizar);
            if (pedido.categoria && caminho[0] !== pedido.categoria) return false;
            if (pedido.categoria === 'componentes de reparo' && caminho[1] !== 'tampas' && !/\btampa\b/.test(normalizar(p.nome))) return false;
            const nome = normalizarConsulta(p.nome);
            if (pedido.simples && !/\bsimples\b/.test(nome)) return false;
            const texto = ' ' + [nome, ...caminho].join(' ') + ' ';
            if (pedido.variante && !texto.includes(' ' + pedido.variante + ' ')) return false;
            if (!pedido.palavras.every(palavra => texto.includes(' ' + palavra + ' ') ||
                (aproximar && texto.trim().split(' ').some(candidato => termoParecido(palavra, candidato))))) return false;
            const modelo = pedido.palavras.indexOf('iphone');
            const termosModelo = modelo >= 0 ? pedido.palavras.slice(modelo + 1) : [];
            if (termosModelo.length && /^\d/.test(termosModelo[0])) {
                const modeloConsultado = termosModelo.join(' ').match(/^\d{1,2}(?:\s+(?:pro|max|plus|mini|g|s)\b)*/)?.[0];
                const modelosDoItem = nome.split(/\biphone\b/).slice(1).join(' ');
                const doItem = modelosDoItem.match(/\b\d{1,2}(?:\s+(?:pro|max|plus|mini|g|s)\b)*/g) || [];
                if (!doItem.includes(modeloConsultado)) return false;
            }
            return true;
        }).sort(([, a], [, b]) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }) || (a.preco ?? Infinity) - (b.preco ?? Infinity));
    }

    function disponibilidade(p) {
        const estado = statusEstoqueDemo(p);
        if (estado === 'retirada') return 'Sob pedido · 1 dia útil';
        return estado === 'zero' ? 'Sem estoque' : 'Disponível';
    }

    function mensagem(texto, enviada = false) {
        const acompanhar = enviada || feed.scrollHeight - feed.clientHeight - feed.scrollTop <= 48;
        const linha = document.createElement('article');
        linha.className = 'assistente-msg' + (enviada ? ' enviada' : '');
        linha.dataset.from = enviada ? 'user' : 'assistant';
        linha.setAttribute('aria-label', enviada ? 'Sua mensagem' : 'Resposta do Caramelo');
        if (!enviada) {
            const autoria = document.createElement('div');
            autoria.className = 'assistente-autoria';
            autoria.setAttribute('aria-hidden', 'true');
            const imagem = document.createElement('img');
            imagem.src = 'images/caramelo.png';
            imagem.alt = '';
            imagem.width = imagem.height = 24;
            autoria.append(imagem, 'Caramelo');
            linha.append(autoria);
        }
        if (texto) {
            const p = document.createElement('p');
            if (enviada) p.textContent = texto;
            else for (const [i, trecho] of String(texto).split(/\*\*([^*\n]+)\*\*/g).entries()) {
                if (i % 2) {
                    const forte = document.createElement('strong');
                    forte.textContent = trecho;
                    p.append(forte);
                } else p.append(trecho);
            }
            linha.append(p);
        }
        inicio.hidden = true;
        mensagens.append(linha);
        if (acompanhar) requestAnimationFrame(() => { feed.scrollTop = feed.scrollHeight; });
        return linha;
    }

    function mostrarAtalhos(abertos) {
        if (!abertos && painel.contains(document.activeElement)) alternarPainel.focus();
        painel.hidden = !abertos;
        alternarPainel.setAttribute('aria-expanded', String(abertos));
    }

    function atualizarPosicaoConversa() {
        recentes.hidden = feed.scrollHeight - feed.clientHeight - feed.scrollTop <= 48;
        let atual = navegacao.firstElementChild;
        for (const item of navegacao.children) {
            if (item.pergunta.getBoundingClientRect().top > feed.getBoundingClientRect().top + 48) break;
            atual = item;
        }
        for (const item of navegacao.children) {
            if (item === atual) item.setAttribute('aria-current', 'true');
            else item.removeAttribute('aria-current');
        }
    }

    function atualizarNavegacao() {
        navegacao.replaceChildren();
        const perguntas = [...mensagens.querySelectorAll(':scope > .enviada')];
        perguntas.forEach((pergunta, i) => {
            const texto = pergunta.textContent.trim();
            const previa = texto.length > 56 ? texto.slice(0, 55) + '…' : texto;
            const item = botao('', () => {
                const topo = pergunta.getBoundingClientRect().top - feed.getBoundingClientRect().top + feed.scrollTop;
                feed.scrollTo({top: Math.max(0, topo - 16), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
            }, 'assistente-marco');
            item.title = previa;
            item.setAttribute('aria-label', 'Pergunta ' + (i + 1) + ': ' + previa);
            item.pergunta = pergunta;
            navegacao.append(item);
        });
        navegacao.hidden = perguntas.length < 2;
        atualizarPosicaoConversa();
    }

    function botao(texto, acao, classe = 'btn-ghost') {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = classe;
        b.textContent = texto;
        b.addEventListener('click', acao);
        return b;
    }

    function renderizarFiltros() {
        chipsBusca.replaceChildren();
        filtros.forEach((termo, i) => {
            const chip = botao(termo + ' ×', () => {
                filtros.splice(i, 1);
                renderizarFiltros();
                campo.focus();
                sugerirBusca();
            }, 'assistente-chip');
            chip.setAttribute('aria-label', 'Remover filtro ' + termo);
            chipsBusca.append(chip);
        });
        chipsBusca.hidden = filtros.length === 0;
    }

    function sugerirBusca() {
        sugestoesBusca.replaceChildren();
        const texto = campo.value.trim();
        const consulta = interpretar(texto);
        const livre = consulta.tipo === 'consulta' && !/\b(vend\w*|cadastr\w*|adicion\w*|arte|campanha|whatsapp)\b/.test(normalizar(texto));
        if (!podeConsultar() || !livre || filtros.length >= 3) {
            sugestoesBusca.hidden = true;
            return;
        }
        const registros = produtosDaLoja(lojaAtual);
        const termos = texto
            ? [...new Set(consultar(registros, consulta, true).map(([, p]) => p.nome))].slice(0, 6)
            : [...new Set(registros.map(([, p]) => caminhoEstoque(p)[0]).filter(Boolean))]
                .sort((a, b) => a.localeCompare(b, 'pt-BR')).slice(0, 6);
        for (const termo of termos) {
            if (filtros.some(item => normalizar(item) === normalizar(termo))) continue;
            sugestoesBusca.append(botao(termo, () => {
                filtros.push(termo);
                campo.value = '';
                renderizarFiltros();
                campo.focus();
                sugestoesBusca.hidden = true;
            }, 'assistente-chip'));
        }
        sugestoesBusca.hidden = !sugestoesBusca.childElementCount;
    }

    function acoes(no, ...botoes) {
        const barra = document.createElement('div');
        barra.className = 'assistente-acoes';
        barra.append(...botoes);
        no.append(barra);
        return barra;
    }

    function abrirAtacadoPara(acao, continuar) {
        const no = mensagem('Selecione Atacado para ' + acao + '.');
        if (podeConsultar() && lojaAtual === '1') {
            acoes(no, botao('Mudar para Atacado', () => {
                if (!podeConsultar() || lojaAtual !== '1') return;
                escolherLoja('2');
                if (!podeEditar()) return;
                mostrarJanela({currentTarget: abrir});
                continuar();
            }));
        }
        return no;
    }

    function tabela(no, colunas, linhas) {
        const area = document.createElement('div');
        area.className = 'assistente-tabela';
        area.innerHTML = '<table><thead><tr>' + colunas.map(col => '<th scope="col">' + esc(col) + '</th>').join('') +
            '</tr></thead><tbody>' + linhas.map(linha => '<tr>' + linha.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
        no.append(area);
        return area;
    }

    function baixar(blob, nome) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = nome;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function copiar(texto, nota) {
        try {
            await navigator.clipboard.writeText(texto);
            nota.textContent = 'Copiado.';
        } catch {
            nota.textContent = 'Selecione o conteúdo da prévia e copie.';
        }
    }

    function listaCliente(linhas, modo = 'texto', incluirRetirada = true) {
        const escolhidas = linhas.filter(([, p]) => incluirRetirada || statusEstoqueDemo(p) !== 'retirada');
        const dados = escolhidas.map(([, p]) => [p.nome, formatoPreco(p.preco), disponibilidade(p)]);
        const cabecalhos = ['Peça / variante', 'Preço', 'Disponibilidade'];
        const texto = modo === 'tabela'
            ? [cabecalhos, ...dados].map(linha => linha.join('\t')).join('\n')
            : dados.map(([nome, preco, estado]) => nome + ' — ' + preco + ' · ' + estado).join('\n');
        return { escolhidas, dados, cabecalhos, texto };
    }

    const ITENS_POR_PNG = 16;

    function agruparLista(linhas, incluirRetirada, separar) {
        const grupos = new Map();
        for (const linha of linhas) {
            const produto = linha[1];
            if (!incluirRetirada && statusEstoqueDemo(produto) === 'retirada') continue;
            const categoria = separar ? (caminhoEstoque(produto)[0] || 'Sem categoria') : '';
            if (!grupos.has(categoria)) grupos.set(categoria, []);
            grupos.get(categoria).push(linha);
        }
        return [...grupos].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([categoria, itens]) => ({
            categoria, ...listaCliente(itens)
        }));
    }

    function paginasLista(grupos) {
        return grupos.flatMap(({categoria, dados}) => Array.from(
            {length: Math.ceil(dados.length / ITENS_POR_PNG)},
            (_, i) => ({categoria, dados: dados.slice(i * ITENS_POR_PNG, (i + 1) * ITENS_POR_PNG)})
        ));
    }

    function desenharListaPng(canvas, dados, pagina, total, categoria = '') {
        const g = canvas.getContext('2d');
        if (!g || !dados.length) return false;
        const largura = 1080, margem = 56, direita = largura - margem;
        const limiteTexto = 640, alturaLinha = 28;
        const quebrar = texto => {
            g.font = '600 25px Inter, Arial, sans-serif';
            const linhas = [];
            String(texto).split(/\s+/).forEach(palavra => {
                const anterior = linhas.at(-1);
                if (anterior && g.measureText(anterior + ' ' + palavra).width <= limiteTexto) linhas[linhas.length - 1] += ' ' + palavra;
                else linhas.push(palavra);
            });
            return linhas.length > 3 ? [...linhas.slice(0, 2), linhas.slice(2).join(' ')] : linhas;
        };
        const itens = dados.map(([nome, preco, disponibilidade]) => ({ nome: quebrar(nome), preco, disponibilidade }));
        const alturas = itens.map(item => 54 + item.nome.length * alturaLinha);
        canvas.width = largura;
        canvas.height = 232 + alturas.reduce((s, n) => s + n, 0);
        g.fillStyle = '#fff'; g.fillRect(0, 0, largura, canvas.height);
        g.fillStyle = '#ac1b31'; g.fillRect(0, 0, largura, 12);
        g.fillStyle = '#221f25'; g.font = '700 35px Inter, Arial, sans-serif'; g.fillText('Calvin Cell', margem, 76);
        g.font = '600 30px Inter, Arial, sans-serif'; g.fillText(categoria || 'Lista de preços', margem, 124, direita - margem);
        g.fillStyle = '#645e68'; g.font = '500 22px Inter, Arial, sans-serif';
        g.fillText('Página ' + pagina + ' de ' + total, margem, 161);
        let y = 184;
        itens.forEach((item, i) => {
            g.fillStyle = '#e6e4e8'; g.fillRect(margem, y, direita - margem, 2);
            g.fillStyle = '#221f25'; g.font = '600 25px Inter, Arial, sans-serif';
            item.nome.forEach((linha, j) => g.fillText(linha, margem, y + 36 + j * alturaLinha, limiteTexto));
            g.textAlign = 'right'; g.fillText(item.preco, direita, y + 36, 240); g.textAlign = 'left';
            g.fillStyle = '#645e68'; g.font = '500 21px Inter, Arial, sans-serif';
            g.fillText(item.disponibilidade, margem, y + 36 + item.nome.length * alturaLinha);
            y += alturas[i];
        });
        return true;
    }

    // Os PNGs já são comprimidos. O ZIP só empacota os arquivos.
    function zipImagens(arquivos) {
        const tabelaCrc = Array.from({ length: 256 }, (_, n) => {
            for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
            return n;
        });
        const encoder = new TextEncoder();
        const blocos = [], diretorio = [];
        let offset = 0, tamanhoDiretorio = 0;
        arquivos.forEach(({ nome, dados }) => {
            const nomeBytes = encoder.encode(nome);
            let crc = -1;
            for (const byte of dados) crc = tabelaCrc[(crc ^ byte) & 255] ^ (crc >>> 8);
            crc = (crc ^ -1) >>> 0;
            const local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true);
            local.setUint16(4, 20, true);
            local.setUint32(14, crc, true);
            local.setUint32(18, dados.length, true);
            local.setUint32(22, dados.length, true);
            local.setUint16(26, nomeBytes.length, true);
            blocos.push(local.buffer, nomeBytes, dados);
            const central = new DataView(new ArrayBuffer(46));
            central.setUint32(0, 0x02014b50, true);
            central.setUint16(4, 20, true);
            central.setUint16(6, 20, true);
            central.setUint32(16, crc, true);
            central.setUint32(20, dados.length, true);
            central.setUint32(24, dados.length, true);
            central.setUint16(28, nomeBytes.length, true);
            central.setUint32(42, offset, true);
            diretorio.push(central.buffer, nomeBytes);
            offset += 30 + nomeBytes.length + dados.length;
            tamanhoDiretorio += 46 + nomeBytes.length;
        });
        const fim = new DataView(new ArrayBuffer(22));
        fim.setUint32(0, 0x06054b50, true);
        fim.setUint16(8, arquivos.length, true);
        fim.setUint16(10, arquivos.length, true);
        fim.setUint32(12, tamanhoDiretorio, true);
        fim.setUint32(16, offset, true);
        return new Blob([...blocos, ...diretorio, fim.buffer], { type:'application/zip' });
    }

    async function baixarPaginasPng(paginas, progresso) {
        const canvas = document.createElement('canvas'), arquivos = [];
        const total = paginas.length;
        for (let i = 0; i < total; i++) {
            const {categoria, dados} = paginas[i];
            if (!desenharListaPng(canvas, dados, i + 1, total, categoria)) throw Error('Canvas indisponível');
            const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            if (!png) throw Error('PNG indisponível');
            arquivos.push({ nome: 'calvin-cell-precos-p' + String(i + 1).padStart(2, '0') + '.png', dados: new Uint8Array(await png.arrayBuffer()) });
            progresso(i + 1, total);
        }
        baixar(zipImagens(arquivos), 'calvin-cell-lista-png.zip');
    }

    function gerarLista(linhas, listaCompleta = false) {
        const no = mensagem();
        no.classList.add('assistente-painel-lista');
        if (listaCompleta) no.dataset.listaCompleta = '';
        const topo = document.createElement('div');
        topo.className = 'assistente-lista-topo';
        const titulo = document.createElement('strong');
        titulo.textContent = listaCompleta ? 'Lista de todos os produtos · ' + nomeLoja(lojaDoProduto(linhas[0][1])) : 'Lista para cliente';
        const fechar = botao('×', () => {
            no.remove();
            inicio.hidden = mensagens.childElementCount > 0;
            if (listaCompleta && !painel.hidden) document.getElementById('assistenteListaCompleta').focus();
            else campo.focus();
        }, 'btn-ghost assistente-lista-fechar');
        fechar.setAttribute('aria-label', 'Fechar painel da lista');
        fechar.title = 'Fechar lista';
        topo.append(titulo, fechar);
        no.append(topo);
        const formato = document.createElement('select');
        formato.setAttribute('aria-label', 'Formato da lista');
        formato.innerHTML = '<option value="texto">Texto</option><option value="tabela">Tabela</option><option value="png">Imagem PNG</option>';
        const opcao = document.createElement('label');
        opcao.className = 'assistente-lista-retirada';
        const incluir = document.createElement('input');
        incluir.type = 'checkbox';
        incluir.setAttribute('role', 'switch');
        incluir.checked = true;
        const trilho = document.createElement('span');
        trilho.className = 'assistente-lista-trilho';
        trilho.setAttribute('aria-hidden', 'true');
        opcao.append(incluir, trilho, 'Incluir retirada');
        const categoria = document.createElement('select');
        categoria.setAttribute('aria-label', 'Categoria da lista');
        categoria.add(new Option('Todas as categorias', ''));
        for (const grupo of agruparLista(linhas, true, listaCompleta)) {
            if (grupo.categoria) categoria.add(new Option(grupo.categoria, grupo.categoria));
        }
        categoria.hidden = !listaCompleta;
        acoes(no, categoria, formato, opcao).classList.add('assistente-lista-filtros');
        const previa = document.createElement('div'), nota = document.createElement('p');
        nota.className = 'assistente-nota';
        nota.setAttribute('role', 'status');
        no.append(previa, nota);
        const canvas = document.createElement('canvas');
        canvas.className = 'assistente-lista-png';
        canvas.setAttribute('role', 'img');
        let pagina = 1, total = 1, pngPronto = false;
        const pg = document.createElement('input');
        pg.type = 'number'; pg.min = '1'; pg.step = '1';
        pg.setAttribute('aria-label', 'Página do PNG');
        const indicador = document.createElement('span');
        const anterior = botao('Anterior', () => { pagina--; mostrar(); });
        const seguinte = botao('Próxima', () => { pagina++; mostrar(); });
        const navegacao = document.createElement('div');
        navegacao.className = 'assistente-lista-paginas';
        navegacao.append(anterior, pg, indicador, seguinte);
        pg.addEventListener('change', () => { pagina = Math.trunc(Number(pg.value)) || 1; mostrar(); });
        const conteudo = () => {
            const grupos = agruparLista(linhas, incluir.checked, listaCompleta)
                .filter(grupo => !categoria.value || grupo.categoria === categoria.value);
            const cabecalhos = ['Peça / variante', 'Preço', 'Disponibilidade'];
            return {
                grupos, escolhidas: grupos.flatMap(g => g.escolhidas), paginas: paginasLista(grupos),
                cabecalhos: listaCompleta ? ['Categoria', ...cabecalhos] : cabecalhos,
                dados: grupos.flatMap(g => g.dados.map(linha => listaCompleta ? [g.categoria, ...linha] : linha)),
                texto: grupos.map(g => g.categoria ? g.categoria.toUpperCase() + '\n' + g.texto : g.texto).join('\n\n')
            };
        };
        const copiarLista = botao('Copiar lista', () => { const v = conteudo(); if (v.escolhidas.length) copiar(v.texto, nota); });
        const exportar = botao('Baixar', () => {
            const v = conteudo();
            if (!v.escolhidas.length) return;
            if (formato.value === 'png') {
                const nome = 'calvin-cell-precos-p' + String(pagina).padStart(2, '0') + '.png';
                if (pngPronto) canvas.toBlob(blob => { if (blob) baixar(blob, nome); }, 'image/png');
                return;
            }
            if (formato.value === 'texto') return baixar(new Blob([v.texto], {type:'text/plain;charset=utf-8'}), 'calvin-cell-precos.txt');
            const csv = [v.cabecalhos, ...v.dados].map(l => l.map(c => '"' + (/^[=+\-@]/.test(c) ? "'" : '') + c.replaceAll('"','""') + '"').join(';')).join('\r\n');
            baixar(new Blob(['\ufeff', csv], {type:'text/csv;charset=utf-8'}), 'calvin-cell-precos.csv');
        });
        let juntando = false;
        const baixarTodos = botao('Baixar todos os PNGs (ZIP)', async () => {
            if (juntando) return;
            const paginas = conteudo().paginas;
            juntando = true;
            baixarTodos.disabled = true;
            categoria.disabled = formato.disabled = incluir.disabled = true;
            try {
                await baixarPaginasPng(paginas, (atual, maximo) => { nota.textContent = 'Gerando PNG ' + atual + ' de ' + maximo; });
                nota.textContent = 'ZIP pronto para baixar.';
            } catch {
                nota.textContent = 'Não foi possível gerar o ZIP. Você ainda pode baixar a página individual.';
            } finally {
                juntando = false;
                baixarTodos.disabled = false;
                categoria.disabled = formato.disabled = incluir.disabled = false;
            }
        });
        acoes(no, copiarLista, exportar, baixarTodos, botao('WhatsApp', () => prepararWhatsApp(conteudo().escolhidas, listaCompleta)));
        function mostrar() {
            const resultado = conteudo();
            previa.replaceChildren();
            nota.textContent = resultado.escolhidas.length + ' produto(s) na lista';
            pngPronto = false;
            copiarLista.hidden = formato.value === 'png';
            baixarTodos.hidden = formato.value !== 'png' || resultado.paginas.length <= 1;
            exportar.textContent = formato.value === 'png' ? 'Baixar página PNG' : 'Baixar';
            exportar.disabled = copiarLista.disabled = !resultado.escolhidas.length;
            if (!resultado.escolhidas.length) return;
            if (formato.value === 'png') {
                total = resultado.paginas.length;
                pagina = Math.max(1, Math.min(total, pagina));
                const atual = resultado.paginas[pagina - 1];
                pngPronto = desenharListaPng(canvas, atual.dados, pagina, total, atual.categoria);
                exportar.disabled = !pngPronto;
                canvas.hidden = !pngPronto;
                canvas.setAttribute('aria-label', 'Lista de preços, página ' + pagina + ' de ' + total);
                pg.value = pagina;
                pg.max = total;
                indicador.textContent = 'de ' + total;
                anterior.disabled = pagina === 1;
                seguinte.disabled = pagina === total;
                navegacao.hidden = total < 2;
                previa.append(navegacao, canvas);
            } else if (formato.value === 'tabela') {
                for (const grupo of resultado.grupos) {
                    if (grupo.categoria) {
                        const titulo = document.createElement('h3');
                        titulo.className = 'assistente-grupo-titulo';
                        titulo.textContent = grupo.categoria;
                        previa.append(titulo);
                    }
                    tabela(previa, grupo.cabecalhos, grupo.dados);
                }
            }
            else {
                const texto = document.createElement('textarea');
                texto.readOnly = true;
                texto.setAttribute('aria-label', 'Texto para enviar ao cliente');
                texto.value = resultado.texto;
                previa.append(texto);
            }
        }
        const reiniciar = () => { pagina = 1; mostrar(); };
        formato.addEventListener('change', reiniciar);
        incluir.addEventListener('change', reiniciar);
        categoria.addEventListener('change', reiniciar);
        mostrar();
        no.scrollIntoView({block: 'nearest'});
    }

    function mostrarListaCompleta() {
        if (!podeConsultar()) return;
        const aberta = mensagens.querySelector('[data-lista-completa]');
        if (aberta) {
            aberta.scrollIntoView({block: 'nearest'});
            aberta.querySelector('.assistente-lista-fechar').focus({preventScroll: true});
            return;
        }
        const registros = produtosDaLoja(lojaAtual);
        const linhas = consultar(registros, { categoria: '', palavras: [], variante: '', selecaoAmpla: true });
        if (!linhas.length) return mensagem('Nenhum produto cadastrado em ' + nomeLoja(lojaAtual) + '.');
        gerarLista(linhas, true);
    }

    let ultimaListaVisivel;
    function mostrarConsulta(linhas, loja, pedido = interpretar(linhas[0][1].nome)) {
        ultimaListaVisivel = { contexto: usuarioAtual + ':' + lojaAtual, loja, linhas, pedido };
        operacao.lembrar(linhas, loja, pedido);
        const pronta = linhas.find(([, p]) => p.quantidade > 0 && statusEstoqueDemo(p) !== 'retirada');
        const resposta = pronta ? pronta[1].nome + ' · ' + pronta[1].quantidade + ' em estoque · ' + formatoPreco(pronta[1].preco) : 'Nenhuma variante para pronta entrega.';
        const no = mensagem(nomeLoja(loja) + ' · ' + linhas.length + (linhas.length === 1 ? ' variante. ' : ' variantes. ') + resposta);
        tabela(no, ['#', 'Peça / variante', 'Preço', 'Disponíveis', 'Disponibilidade'], linhas.map(([, p], i) => {
            const reservadas = Object.values(p.reservasCaramelo || {}).reduce((soma, r) => soma + r.quantidade, 0);
            const saldo = reservadas ? p.quantidade + ' livres / ' + (p.quantidade + reservadas) + ' físicas' : String(p.quantidade);
            return [String(i + 1), p.nome, formatoPreco(p.preco), statusEstoqueDemo(p) === 'retirada' ? '—' : saldo,
                disponibilidade(p) + (reservadas ? ' · ' + reservadas + ' reservadas' : '')];
        }));
        const barra = acoes(no, botao('Lista para cliente', () => gerarLista(linhas)), botao('WhatsApp', () => prepararWhatsApp(linhas)));
        if (loja === lojaAtual) barra.append(botao('Preparar venda', () => mostrarVenda(linhas, {qtd:1,forma:''})));
    }

    function selecionar(linhas, rotulo) {
        const seletor = document.createElement('select');
        seletor.setAttribute('aria-label', rotulo);
        if (linhas.length > 1) seletor.append(new Option('Escolha uma variante', ''));
        linhas.forEach(([id,p]) => seletor.append(new Option(p.nome + ' · ' + formatoPreco(p.preco), id)));
        return seletor;
    }

    function planoPrecos(linhas, preco) {
        return linhas.map(([id,p]) => ({ id, nome: p.nome, anterior: p.preco ?? null, novo: preco })).filter(p => p.anterior !== p.novo);
    }

    function gravarPrecos(plano, conta, loja) {
        return new Promise((resolve, reject) => {
            if (!podeConsultar() || lojaAtual !== loja || !podeVer(loja) || conta !== usuarioAtual || !plano.length) return resolve(false);
            const ts = Date.now();
            db.ref('produtos').transaction(produtos => {
                if (!produtos || !plano.every(p => {
                    const atual = produtos[p.id];
                    return atual && lojaDoProduto(atual) === loja && atual.nome === p.nome && (atual.preco ?? null) === p.anterior;
                })) return;
                for (const p of plano) {
                    const produto = produtos[p.id];
                    anotarMudancaEstoque(produto, produto.quantidade, p.novo, conta, ts);
                    produto.preco = p.novo;
                }
                return produtos;
            }, (erro, sucesso) => erro ? reject(erro) : resolve(sucesso));
        });
    }

    function atualizar(linhas, pedido, estado = () => {}) {
        const loja = lojaAtual;
        if (!(pedido.preco > 0)) return mensagem('Informe um preço maior que zero. Exemplo: atualizar a tela A54 para R$ 90,00.');
        const diagnosticar = diagnosticoComEstado(loja, 'atualizar', estado, 'Preços atualizados');
        diagnosticar('previa_aberta');
        const no = mensagem(pedido.lote ? 'Confirme a alteração em lote' : 'Confirme a alteração de preço');
        const busca = pedido.lote ? null : selecionar(linhas, 'Variante para atualizar');
        const previa = document.createElement('div');
        if (busca && linhas.length > 1) no.append(busca);
        no.append(previa);
        const conta = usuarioAtual;
        let plano = [];
        const confirmar = botao('Confirmar preço', async () => {
            if (gravando || !plano.length) return;
            const aprovado = plano.slice();
            gravando = true;
            confirmar.disabled = true;
            if (busca) busca.disabled = true;
            let gravou = false;
            try {
                gravou = await gravarPrecos(aprovado, conta, loja);
                if (!gravou) {
                    diagnosticar('falha_ao_salvar');
                    mensagem('O preço, o cadastro ou o acesso mudou. Faça uma nova consulta antes de confirmar.');
                    return;
                }
                diagnosticar('confirmado');
                await logAcao('Alterou preços pelo Assistente', aprovado.length + ' item(ns) → ' + brl(pedido.preco), loja);
                mensagem(aprovado.length + ' preço(s) atualizados · ' + nomeLoja(loja) + '.');
            } catch {
                if (!gravou) diagnosticar('falha_ao_salvar');
                mensagem(gravou ? 'Os preços e o histórico por produto foram gravados.' : 'A alteração não foi gravada.');
            } finally {
                gravando = false;
            }
        }, 'btn-assistente-principal');
        confirmar.textContent = pedido.lote ? 'Confirmar alteração em lote' : 'Confirmar preço';
        acoes(no, confirmar, botao('Cancelar alteração', () => { if (!gravando && !confirmar.disabled) diagnosticar('cancelado'); if (!gravando) no.remove(); }));
        function mostrar() {
            plano = planoPrecos(pedido.lote ? linhas : linhas.filter(([id]) => id === busca.value), pedido.preco);
            previa.replaceChildren();
            confirmar.disabled = !plano.length;
            if (!plano.length) {
                previa.textContent = busca && !busca.value ? 'Escolha uma variante para ver o preço anterior e o novo.' : 'O preço informado já está cadastrado.';
                return;
            }
            const resumo = document.createElement('p');
            resumo.textContent = plano.length + ' produto(s) · novo preço ' + brl(pedido.preco);
            previa.append(resumo);
            tabela(previa, ['Peça / variante', 'Preço anterior', 'Novo preço'], plano.map(p => [p.nome, formatoPreco(p.anterior), brl(p.novo)]));
        }
        busca?.addEventListener('change', mostrar);
        mostrar();
    }


    function textoWhatsApp(linhas, incluirRetirada = true, separar = false) {
        const grupos = agruparLista(linhas, incluirRetirada, separar);
        return grupos.length ? '*Calvin Cell · Cotação*\n\n' + grupos.map(({categoria, dados}) =>
            (categoria ? '*' + categoria + '*\n' : '') + dados.map(([nome, preco, estado]) =>
                '• ' + nome + ' — ' + preco + ' · ' + estado).join('\n')).join('\n\n') : '';
    }

    function prepararWhatsApp(linhas, separar = false) {
        const no = mensagem('Mensagem para WhatsApp');
        const label = document.createElement('label'), incluir = document.createElement('input');
        incluir.type = 'checkbox'; incluir.checked = true;
        label.append(incluir, ' Incluir retirada');
        const previa = document.createElement('textarea'), nota = document.createElement('p');
        previa.readOnly = true; previa.setAttribute('aria-label', 'Mensagem para o cliente');
        nota.className = 'assistente-nota'; nota.setAttribute('role', 'status');
        no.append(label, previa, nota);
        const enviar = botao('Abrir no WhatsApp', () => {
            if (!previa.value) return;
            window.open('https://wa.me/?text=' + encodeURIComponent(previa.value), '_blank', 'noopener,noreferrer');
        }, 'btn-assistente-principal');
        const copiarMsg = botao('Copiar mensagem', () => copiar(previa.value, nota));
        function mostrar() {
            previa.value = textoWhatsApp(linhas, incluir.checked, separar);
            const muitoLonga = encodeURIComponent(previa.value).length > 6500;
            enviar.disabled = !previa.value || muitoLonga;
            copiarMsg.disabled = !previa.value;
            nota.textContent = muitoLonga ? 'Mensagem longa. Copie ou selecione uma lista menor para abrir no WhatsApp.' : '';
        }
        incluir.addEventListener('change', mostrar);
        acoes(no, copiarMsg, enviar);
        mostrar();
    }

    function campoAssistente(formulario, nome, rotulo, opcoes = {}) {
        const label = document.createElement('label');
        label.textContent = rotulo;
        const campo = document.createElement(opcoes.itens ? 'select' : 'input');
        campo.name = nome;
        if (opcoes.itens) {
            opcoes.itens.forEach(([v, r]) => campo.append(new Option(r, v)));
        } else {
            campo.type = opcoes.tipo || 'text';
            if (opcoes.min !== undefined) campo.min = opcoes.min;
            if (opcoes.step) campo.step = opcoes.step;
            if (opcoes.max) campo.maxLength = opcoes.max;
        }
        campo.required = Boolean(opcoes.obrigatorio);
        campo.value = opcoes.valor ?? '';
        label.append(campo); formulario.append(label);
        return campo;
    }

    function dadosCadastro(frase) {
        const pedido = interpretar(frase);
        const nome = frase.replace(/^\s*(?:(?:eu\s+)?quero\s+)?(?:cadastr\w*|adicion\w*|inclu\w*)\s+(?:(?:a|o|uma?|pe[çc]a|produto)\s+)*/i, '')
            .split(/\s+(?:por|para)\s*(?:r\$\s*)?\d|\s+com\s+\d+\s*(?:unidades?|un\b)|\s+no\s+atacado\s*$/i)[0].trim();
        const qtd = frase.match(/\b(\d+)\s*(?:unidades?|un\b)/i)?.[1];
        const preco = pedido.preco ?? interpretar(frase.replace(/\s*[,.]?\s*com\s+\d+\s*(?:unidades?|un\b).*$/i,'').replace(/\s+no\s+atacado\s*$/i,'')).preco;
        const sugestoes = { frontais: 'Frontais', baterias: 'Baterias', displays: 'Displays', touch: 'Touch', 'docks e conectores': 'Docks e conectores', 'componentes de reparo': 'Componentes de reparo' };
        return { nome, preco, quantidade: qtd ?? 3, categoria: sugestoes[pedido.categoria] || '' };
    }

    function cadastrarEstoque(dados, conta) {
        return new Promise((resolve, reject) => {
            if (!podeEditar() || conta !== usuarioAtual) return resolve({ sucesso: false, motivo: 'acesso' });
            let duplicata = '';
            db.ref('produtos').transaction(produtos => {
                if (!produtos) return;
                duplicata = Object.keys(produtos).find(k => lojaDoProduto(produtos[k]) === '2' &&
                    normalizar(produtos[k].nome) === normalizar(dados.nome)) || '';
                if (duplicata) return;
                let id = Date.now();
                while (produtos[id]) id++;
                produtos[id] = dados;
                return produtos;
            }, (erro, salvo) => erro ? reject(erro) : resolve({ sucesso: salvo, duplicata }));
        });
    }

    function mostrarCadastro(frase = '') {
        if (!podeEditar()) return abrirAtacadoPara('cadastrar peças', () => mostrarCadastro(frase));
        const no = mensagem('Cadastrar peça no Atacado');
        const conta = usuarioAtual, dados = dadosCadastro(frase);
        const formCadastro = document.createElement('div');
        formCadastro.className = 'assistente-campos';
        no.append(formCadastro);
        const nome = campoAssistente(formCadastro, 'nome', 'Nome e variante', { valor: dados.nome, max: 160, obrigatorio:true });
        const categoria = campoAssistente(formCadastro, 'categoria', 'Categoria', { valor:dados.categoria, max: 80, obrigatorio:true });
        const marca = campoAssistente(formCadastro, 'marca', 'Subcategoria ou marca', { max: 60 });
        const linha = campoAssistente(formCadastro, 'linha', 'Linha', { max: 60 });
        const preco = campoAssistente(formCadastro, 'preco', 'Preço de venda (R$)', { tipo:'number', valor:dados.preco, min:'0.01', step:'0.01', obrigatorio:true });
        const qtd = campoAssistente(formCadastro, 'saldo', 'Saldo inicial', { tipo:'number', valor:dados.quantidade, min:'0', step:'1', obrigatorio:true });
        const nota = document.createElement('p');
        nota.setAttribute('role','status');
        no.append(nota);
        acoes(no, botao('Revisar cadastro', () => {
            const valor = Number(preco.value), quantidade = Number(qtd.value);
            if (![nome,categoria,preco,qtd].every(c => c.reportValidity()) || !nome.value.trim() || !categoria.value.trim()
                || !Number.isFinite(valor) || !(valor > 0) || !Number.isSafeInteger(quantidade) || quantidade < 0) {
                nota.textContent = 'Confira nome, categoria, preço e saldo.';
                return;
            }
            const novo = { nome: formatarNome(nome.value), categoria: categoria.value.trim(), quantidade, preco: valor, custo: null, loja:'2', minimo:1 };
            if (linha.value.trim() && !marca.value.trim()) {
                nota.textContent = 'Preencha a subcategoria para informar a linha.';
                marca.focus();
                return;
            }
            if (marca.value.trim()) Object.assign(novo, { subcategoria: marca.value.trim(), linha: linha.value.trim(), categoriaImportada: novo.categoria });
            const id = Object.keys(cacheProdutos).find(k => lojaDoProduto(cacheProdutos[k]) === '2' &&
                normalizar(cacheProdutos[k].nome) === normalizar(novo.nome));
            if (id) {
                const aviso = mensagem('Já existe “' + cacheProdutos[id].nome + '” no Atacado.');
                acoes(aviso, botao('Abrir cadastro existente', () => { if (podeEditar()) { fecharJanela(true, false); editarProduto(id); } }));
                return;
            }
            const pre = mensagem('Confirme o cadastro');
            tabela(pre,['Peça','Categoria','Preço','Saldo inicial'],[[novo.nome,[novo.categoria,novo.subcategoria,novo.linha].filter(Boolean).join(' › '),brl(valor),String(quantidade)]]);
            const confirmar = botao('Cadastrar peça', async () => {
                confirmar.disabled = true;
                try {
                    const r = await cadastrarEstoque(novo, conta);
                    if (r.sucesso) {
                        await logAcao('Cadastrou peça pelo Assistente', novo.nome + ' · ' + brl(valor), '2');
                        mensagem(novo.nome + ' foi cadastrada no Atacado.');
                    } else mensagem(r.duplicata ? 'Esse cadastro já existe no Atacado. Faça uma consulta.' : 'O produto não foi cadastrado. Confira a sessão e tente de novo.');
                } catch { mensagem('Não foi possível concluir o cadastro. Confira o estoque antes de repetir.'); }
            }, 'btn-assistente-principal');
            acoes(pre, confirmar);
        }));
    }

    const verboEntrada = /^(?:adicionar|adicione|adiciona|adcionar|add|incluir|inclua|inclui|inserir|insira|colocar|coloque|coloca|botar|bota|lan[çc]ar|lan[çc]a|registrar|registre|registra)\b/i;
    const prefixoVenda = /^(?:(?:(?:adicionar|adicione|adiciona|adcionar|add|inclua|incluir|inclui|inserir|insira|colocar|coloca|botar|bota|registrar|registre|registra|cadastrar|cadastre|lan[çc]ar|lan[çc]a|lance|fazer|faz|fa[çc]a|passar|passa|passe|criar|cria|crie|montar|monte|preparar|prepare|prepara|anotar|anote)\s+(?:(?:uma|a)\s+)?|nova\s+)(?:venda|vneda)|vender|venda(?:\s+nova)?)\b/i;

    function dadosVenda(frase) {
        frase = frase.replace(/[.!?]+$/, '').replace(/\s+(?:no|na|em)\s+caixa\s*$/i, '');
        const forma = /\b(pix|dinheiro|credito|debito|fiado)\s*$/.exec(normalizar(frase))?.[1] || '';
        const semForma = frase.replace(/\s+(?:(?:no|na|em|via|por)\s+)?(?:pix|dinheiro|cr[eé]dito|d[eé]bito|fiado)\s*$/i,'')
            .replace(/\s+(?:no|na|em)\s+caixa\s*$/i, '');
        let termo = semForma.replace(prefixoVenda, '').trim().replace(/^de\s+/i, '');
        const q = /^(\d+|uma?|duas|dois|tres|três|quatro|cinco)\b\s*/i.exec(termo);
        const numeros = { um:1, uma:1, duas:2, dois:2, tres:3, quatro:4, cinco:5 };
        const qtd = q ? (numeros[normalizar(q[1])] || Number(q[1])) : 1;
        const quantidadeExplicita = q && !/^\d{1,2}\s+(?:pro|max|plus|mini)\b/i.test(termo);
        if (quantidadeExplicita) termo = termo.slice(q[0].length).replace(/^(?:unidades?|un)\s+(?:de\s+)?/i,'');
        return { termo, forma, qtd: quantidadeExplicita ? qtd : 1 };
    }

    function prepararEntradaEstoque(frase, loja, estado = () => {}) {
        const comando = /^(?:dar entrada|d[êe] entrada|registr(?:ar|e) entrada|repor estoque)\s+(?:de\s+)?(?=\d+\s+(?:unidades?\b|un\b))/i;
        if (!comando.test(frase)) return false;
        if (loja !== lojaAtual || !podeEditar() || !podeAba('estoque')) {
            mensagem('A entrada de estoque exige acesso à edição do Atacado e que essa loja esteja selecionada.');
            return true;
        }
        const catalogo = produtosDaLoja(loja);
        const partes = frase.replace(comando, '').split(/,(?!\d)|\s+(?:e|mais|\+)\s+/i);
        const itens = new Map();
        const pendentes = [];
        for (const parte of partes) {
            const pedido = /^(\d+)\s+(?:unidades?|un)\s+(?:de |do |da )?(.+)$/i.exec(parte.trim());
            const quantidade = Number(pedido?.[1]);
            const encontrados = pedido ? consultar(catalogo, interpretar(pedido[2])) : [];
            if (!Number.isSafeInteger(quantidade) || quantidade <= 0 || encontrados.length !== 1) {
                pendentes.push(parte.trim());
                continue;
            }
            const [id, produto] = encontrados[0];
            const anterior = Number(produto.quantidade);
            const entrada = (itens.get(id)?.entrada || 0) + quantidade;
            if (!Number.isSafeInteger(anterior) || anterior < 0 || !Number.isSafeInteger(anterior + entrada)) {
                pendentes.push(parte.trim());
                continue;
            }
            itens.set(id, { nome: produto.nome, anterior, entrada });
        }
        if (pendentes.length) {
            pedirDetalhes('Confira a quantidade, o modelo e a variante destes itens: ' + pendentes.join(' · '), frase);
            return true;
        }
        const diagnosticar = diagnosticoComEstado(loja, 'estoque', estado, 'Entrada registrada');
        diagnosticar('previa_aberta');
        const no = mensagem('Revisar entrada de estoque · Atacado');
        tabela(no, ['Produto', 'Saldo atual', 'Entrada', 'Novo saldo'], [...itens.values()].map(p =>
            [p.nome, String(p.anterior), '+' + p.entrada, String(p.anterior + p.entrada)]));
        const conta = usuarioAtual;
        const confirmar = botao('Confirmar entrada', async () => {
            const autorizado = () => usuarioAtual === conta && lojaAtual === loja && podeEditar() && podeAba('estoque');
            if (!autorizado() || confirmar.disabled) return;
            confirmar.disabled = true;
            const ts = Date.now();
            try {
                const gravou = await new Promise((resolve, reject) => db.ref('produtos').transaction(produtos => {
                    if (!produtos || !autorizado()) return;
                    for (const [id, item] of itens) {
                        const produto = produtos[id];
                        if (!produto || produto.nome !== item.nome || lojaDoProduto(produto) !== loja ||
                            Number(produto.quantidade) !== item.anterior) return;
                    }
                    for (const [id, item] of itens) {
                        const produto = produtos[id];
                        anotarMudancaEstoque(produto, item.anterior + item.entrada, produto.preco, conta, ts);
                        produto.quantidade = item.anterior + item.entrada;
                    }
                    return produtos;
                }, (erro, salvo) => erro ? reject(erro) : resolve(salvo)));
                if (!autorizado()) return;
                if (!gravou) { diagnosticar('falha_ao_salvar'); return mensagem('O estoque mudou durante a revisão. Faça um novo pedido para conferir os saldos.'); }
                diagnosticar('confirmado');
                mensagem('Entrada registrada para ' + itens.size + ' produto(s) no Atacado.');
                logAcao('Registrou entrada pelo Assistente', itens.size + ' produto(s)', loja);
            } catch {
                diagnosticar('falha_ao_salvar');
                if (autorizado()) mensagem('Não consegui confirmar a entrada. Confira os saldos antes de repetir.');
            }
        }, 'btn-assistente-principal');
        acoes(no, confirmar);
        return true;
    }

    let rascunhoVendaChat;
    function revisarVendaComItens(frase, registros, loja, estado = () => {}) {
        const partes = frase.replace(prefixoVenda, '').trim().replace(/^de\s+/i, '')
            .split(/,(?!\d)|\s+(?:e|mais|\+)\s+/i).map(texto => texto.trim());
        if (partes.length < 2) return false;
        const pedidos = partes.map(dadosVenda);
        const diagnosticar = diagnosticoComEstado(loja, 'venda', estado, 'Venda aceita pelo Caixa');
        diagnosticar('previa_aberta');
        const no = mensagem('Revisar itens da venda · ' + nomeLoja(loja));
        const camposVenda = document.createElement('div');
        camposVenda.className = 'assistente-campos';
        no.append(camposVenda);
        const escolhas = pedidos.map((pedido, i) => {
            const opcoes = consultar(registros, interpretar(pedido.termo)).filter(([, p]) =>
                p.quantidade > 0 && p.preco > 0 && statusEstoqueDemo(p) !== 'retirada');
            const titulo = 'Item ' + (i + 1) + ' · ' + (pedido.termo || 'Sem modelo');
            const produto = campoAssistente(camposVenda, 'peca-' + i, titulo, {
                itens: [['', opcoes.length ? 'Escolha uma variante' : 'Nenhuma variante para pronta venda'],
                    ...opcoes.map(([id, p]) => [id, p.nome + ' · ' + brl(p.preco) + ' · saldo ' + p.quantidade])],
                valor: opcoes.length === 1 ? opcoes[0][0] : '', obrigatorio: true,
            });
            const qtd = campoAssistente(camposVenda, 'qtd-' + i, 'Quantidade do item ' + (i + 1), {
                tipo: 'number', valor: pedido.qtd, min: '1', step: '1', obrigatorio: true,
            });
            return { produto, qtd, opcoes };
        });
        const formas = formasDisponiveis().map(f => [f.v, f.r]);
        const forma = campoAssistente(camposVenda, 'pagamento', 'Pagamento', {
            itens: formas, valor: pedidos.at(-1).forma || 'dinheiro', obrigatorio: true,
        });
        const resumo = document.createElement('p');
        resumo.setAttribute('role', 'status');
        no.append(resumo);
        const contexto = usuarioAtual + ':' + lojaAtual;
        rascunhoVendaChat = { no, contexto, escolhas, forma, exibirTotal };
        function itensSelecionados() {
            return escolhas.map(({ produto, qtd, opcoes }) => {
                const item = opcoes.find(([id]) => id === produto.value);
                return item && { produtoId: item[0], quantidade: Number(qtd.value), preco: item[1].preco };
            });
        }
        const revisar = botao('Revisar carrinho no Caixa', () => {
            const erro = abrirCarrinho(loja, itensSelecionados(), forma.value);
            if (erro) mensagem(erro);
            else {
                rascunhoVendaChat = undefined; estado('Carrinho no Caixa');
                acompanharVendaCaramelo = id => diagnosticar(id ? 'confirmado' : 'cancelado');
            }
        }, 'btn-assistente-principal');
        function exibirTotal() {
            const itens = itensSelecionados();
            revisar.disabled = !forma.value || itens.some(item => !item || !Number.isSafeInteger(item.quantidade) || item.quantidade < 1);
            resumo.textContent = revisar.disabled ? 'Confira as variantes e quantidades para continuar.' :
                'Total previsto · ' + brl(itens.reduce((total, item) => total + item.quantidade * item.preco, 0));
        }
        camposVenda.addEventListener('input', exibirTotal);
        camposVenda.addEventListener('change', exibirTotal);
        exibirTotal();
        acoes(no, revisar);
        return true;
    }

    function prepararNoCaixa(id, quantidade, tipo, precoEsperado) {
        return abrirCarrinho(lojaAtual, [{ produtoId: id, quantidade, preco: precoEsperado }], tipo);
    }

    function abrirCarrinho(loja, itens, tipo, formas, clienteId, origem = null) {
        if (!podeConsultar() || lojaAtual !== loja || !podeVer(loja)) return 'Selecione ' + nomeLoja(loja) + ' antes de preparar a venda.';
        if (!podeAba('caixa')) return 'Sua conta não pode operar o Caixa.';
        if (estadoCaixa().estado !== 'aberto') return 'Abra o caixa de ' + nomeLoja(lojaAtual) + ' antes de vender.';
        if (carrinho.length || document.getElementById('produtoVenda').value.trim()) return 'Já existe uma venda em andamento no Caixa. Conclua ou limpe o carrinho antes de continuar.';
        const saldos = new Map();
        for (const { produtoId, quantidade, preco } of itens) {
            const p = cacheProdutos[produtoId];
            const pedido = (saldos.get(produtoId) || 0) + quantidade;
            if (!p || lojaDoProduto(p) !== loja || statusEstoqueDemo(p) === 'retirada' || !Number.isSafeInteger(quantidade) ||
                quantidade < 1 || pedido > p.quantidade || !(p.preco > 0) || p.preco !== preco) return 'O preço ou o estoque mudou. Confira a peça e prepare um novo rascunho.';
            saldos.set(produtoId, pedido);
        }
        const forma = formasDisponiveis().some(f => f.v === tipo) ? tipo : 'dinheiro';
        carrinho.push(...itens.map(({ produtoId, quantidade, preco }) => {
            const p = cacheProdutos[produtoId];
            return { produtoId, nome: p.nome, quantidade, preco, custo: temCusto(p) ? p.custo : null };
        }));
        pagamentos = formas?.length ? formas.map(p => ({ ...p })) : [{ tipo: forma, valor: totalCarrinho() }];
        origemVendaCaramelo = origem;
        fecharJanela(true, false);
        mostrarSecao('caixa');
        cxIr('vender', 2);
        if (clienteId && cacheFiado[clienteId]?.loja === loja) document.getElementById('clienteVenda').value = clienteId;
        return '';
    }

    function mostrarVenda(linhas, pedido) {
        if (!podeConsultar()) return;
        const disponiveis = linhas.filter(([,p]) => p.quantidade > 0 && p.preco > 0 && statusEstoqueDemo(p) !== 'retirada');
        if (!disponiveis.length) return mensagem('Nenhuma variante para pronta venda foi encontrada.');
        const no = mensagem('Preparar venda no Caixa');
        const seletor = selecionar(disponiveis,'Variante da venda');
        no.append(seletor);
        const campos = document.createElement('div'); campos.className = 'assistente-campos'; no.append(campos);
        const qtd = campoAssistente(campos,'qtd','Quantidade',{tipo:'number',valor:pedido.qtd,min:'1',step:'1',obrigatorio:true});
        const formas = formasDisponiveis().map(f=>[f.v,f.r]);
        const forma = campoAssistente(campos,'forma','Pagamento',{itens:formas,valor:pedido.forma || 'dinheiro',obrigatorio:true});
        if (!forma.value) forma.value='dinheiro';
        rascunhoVendaChat = { no, contexto: usuarioAtual + ':' + lojaAtual, escolhas: [{ qtd }], forma, exibirTotal: atualizarPrevia };
        const previa = document.createElement('p'); no.append(previa);
        const revisar = botao('Revisar no Caixa', () => {
            const item = disponiveis.find(([id])=>id===seletor.value);
            if (!item || !qtd.reportValidity()) return;
            const erro = prepararNoCaixa(item[0], Number(qtd.value), forma.value, item[1].preco);
            if (erro) mensagem(erro);
            else rascunhoVendaChat = undefined;
        },'btn-assistente-principal');
        acoes(no,revisar);
        function atualizarPrevia() {
            const item = disponiveis.find(([id])=>id===seletor.value);
            const quantidade = Number(qtd.value);
            revisar.disabled = !(item && Number.isSafeInteger(quantidade) && quantidade >= 1 && quantidade <= item[1].quantidade);
            previa.textContent = item ? 'Saldo: ' + item[1].quantidade + ' · Total: ' + brl(item[1].preco * quantidade) : 'Escolha a variante para ver o total.';
        }
        seletor.addEventListener('change',atualizarPrevia); qtd.addEventListener('input',atualizarPrevia);
        atualizarPrevia();
    }

    function pesquisarReferencias(pedido) {
        if (!pedido.categoria) return [];
        const grupo = Object.keys(PRECOS_REFERENCIA_ESTOQUE).find(nome => normalizar(nome) === pedido.categoria);
        const singular = p => p.replace(/s$/, '');
        return (PRECOS_REFERENCIA_ESTOQUE[grupo] || []).filter(([nome]) => {
            const termos = normalizar(nome).split(' ').map(singular);
            return pedido.palavras.every(p => termos.includes(singular(p)));
        }).map(([nome, preco]) => [nome, preco, 'Consulte o modelo e a disponibilidade']);
    }

    function interpretarModelos(frase, pedido) {
        if (!pedido.categoria) return null;
        const semPreco = pedido.preco == null ? frase : frase.replace(/\s+(?:(?:para|por|a)\s+)?(?:r\$\s*)?\d[\d.,]*(?:\s+reais?)?[.!?]?$/i, '');
        const partes = semPreco.split(/,(?!\d)|\s+e\s+/i).map(parte => parte.trim());
        if (partes.length < 2) return null;
        const inicial = interpretar(partes[0]).palavras.filter(p => !/^(?:manda|mandar|mostra|prepare|orcamento|copie|whatsapp)$/.test(p));
        if (!inicial.some(p => /\d/.test(p))) return null;
        const marca = inicial.find(p => ['iphone','samsung','motorola','xiaomi','redmi','poco','realme'].includes(p));
        const iphone = marca === 'iphone' || (!marca && inicial.every(p => /^(?:\d{1,2}|pro|max|mini|plus|xs|xr|se|x)$/.test(p)));
        const modelos = [inicial.filter(p => !iphone || p !== 'iphone').join(' '), ...partes.slice(1)];
        return { marca: iphone ? 'iphone' : marca, modelos };
    }

    let revisaoModelos;
    const revisoesModelos = new Set();
    function abrirRevisaoModelos(selecao, pedido, loja, destino = '', atualizarEstado = () => {}) {
        if (!podeVer(loja)) return mensagem('Sua conta não pode acessar essa loja.');
        const contexto = usuarioAtual + ':' + lojaAtual;
        const no = mensagem('Revisar modelos · ' + nomeLoja(loja));
        const conteudo = document.createElement('div');
        no.append(conteudo);
        const itens = selecao.modelos.map((modelo, i) => ({ modelo, id: selecao.ids?.[i] || '' }));
        const atualizaPreco = pedido.tipo === 'atualizar';
        const ativo = () => dialogo.open && usuarioAtual + ':' + lojaAtual === contexto && no.isConnected;
        const faixa = { contexto, loja, selecao, pedido: { ...pedido }, itens, destino, ativo, redesenhar, atualizarEstado };
        revisaoModelos = faixa;
        for (const revisao of revisoesModelos) if (!revisao.ativo()) revisoesModelos.delete(revisao);
        revisoesModelos.add(faixa);
        const log = criarDiagnosticoDeRevisao(loja, atualizaPreco ? 'atualizar' : pedido.tipo);
        log('previa_aberta');
        function resultados(item) {
            let palavras = interpretar(item.modelo).palavras;
            if (selecao.marca && !palavras.some(p => ['iphone','samsung','motorola','xiaomi','redmi','poco','realme'].includes(p))) {
                palavras = [selecao.marca, ...palavras];
            }
            return palavras.length ? consultar(produtosDaLoja(faixa.loja), { ...faixa.pedido, palavras }) : [];
        }
        function redesenhar() {
            if (!ativo()) return;
            conteudo.replaceChildren();
            const cab = document.createElement('p');
            cab.textContent = nomeLoja(faixa.loja) + (atualizaPreco && faixa.pedido.preco > 0 ? ' · Novo preço ' + brl(faixa.pedido.preco) : '');
            conteudo.append(cab);
            const resolvidos = [];
            let pendentes = 0;
            faixa.pendentes = [];
            itens.forEach(item => {
                const opcoes = resultados(item);
                item.opcoes = opcoes;
                const escolhido = opcoes.find(([id]) => id === item.id) || (opcoes.length === 1 ? opcoes[0] : null);
                if (escolhido) resolvidos.push(escolhido);
                else { pendentes++; faixa.pendentes.push(item); }
                const linha = document.createElement('div');
                linha.className = 'assistente-campos';
                conteudo.append(linha);
                const entrada = campoAssistente(linha, 'modelo', 'Modelo', { valor: item.modelo, max: 80 });
                entrada.addEventListener('change', () => { item.modelo = entrada.value.trim(); item.id = ''; redesenhar(); });
                const variante = campoAssistente(linha, 'variante', 'Resultado', {
                    itens: [['', opcoes.length ? 'Escolha uma variante' : 'Modelo não encontrado'],
                        ...opcoes.map(([id,p]) => [id, p.nome + ' · ' + formatoPreco(p.preco)])],
                    valor: escolhido?.[0] || '',
                });
                variante.addEventListener('change', () => { item.id = variante.value; redesenhar(); });
                if (!opcoes.length && /^(?:iphone )?11 mini$/.test(normalizarConsulta(item.modelo))) {
                    for (const modelo of ['11', '12 mini']) acoes(linha, botao('Usar iPhone ' + modelo, () => {
                        item.modelo = 'iPhone ' + modelo; item.id = ''; redesenhar();
                    }));
                }
                acoes(linha, botao('Remover ' + item.modelo, () => {
                    itens.splice(itens.indexOf(item), 1);
                    if (!itens.length) log('cancelado');
                    redesenhar();
                }));
            });
            const unicos = [...new Map(resolvidos)];
            faixa.linhas = unicos;
            atualizarEstado(pendentes ? 'Falta escolher modelo' : 'Em revisão');
            if (pendentes && diagnosticoAtivo) diagnosticoAtivo.resultado = 'precisa_detalhes';
            const resumo = document.createElement('p');
            resumo.textContent = resolvidos.length + ' de ' + itens.length + ' modelos identificados' + (pendentes ? ' · falta conferir ' + faixa.pendentes.map(item => item.modelo).join(', ') + '.' : '.');
            conteudo.append(resumo);
            const acompanhar = resultado => {
                criarDiagnosticoDeRevisao(faixa.loja, 'consulta')(resultado);
                if (resultado === 'confirmado') atualizarEstado(destino === 'orcamento' ? 'Orçamento salvo' : destino === 'reserva' ? 'Reservas confirmadas' : 'Avisos salvos');
                else if (resultado === 'falha_ao_salvar') atualizarEstado('Falha ao salvar');
            };
            const acao = botao(atualizaPreco ? 'Revisar novos preços' : ({ orcamento: 'Preparar orçamento', reserva: 'Revisar reservas', alerta: 'Revisar avisos' }[destino] || 'Gerar lista'), () => {
                if (!ativo() || !podeVer(faixa.loja)) return;
                if (atualizaPreco) {
                    if (!podeEditar() || !podeAba('estoque') || faixa.loja !== lojaAtual) return mensagem('Selecione o Atacado com acesso ao estoque para alterar os preços.');
                    atualizar(unicos.map(([id]) => [id, cacheProdutos[id]]).filter(([,p]) => p && lojaDoProduto(p) === faixa.loja), { ...faixa.pedido, lote: true }, atualizarEstado);
                } else if (destino === 'orcamento') operacao.orcamentoMultiplo(faixa.loja, unicos, acompanhar, faixa.pedido.quantidade || 1);
                else if (destino) operacao.revisarLoteEquipe(destino, faixa.loja, unicos, acompanhar);
                else { gerarLista(unicos); atualizarEstado('Lista pronta'); }
            });
            acao.disabled = Boolean(pendentes || !unicos.length || (atualizaPreco && !(faixa.pedido.preco > 0)));
            acoes(conteudo, acao, botao('Cancelar revisão', () => {
                log('cancelado');
                atualizarEstado('Cancelada');
                revisoesModelos.delete(faixa);
                if (revisaoModelos === faixa) revisaoModelos = undefined;
                no.remove();
            }));
        }
        redesenhar();
        return faixa;
    }

    function continuarRevisao(frase, alvoExplicito) {
        const r = alvoExplicito || (revisaoModelos?.ativo() ? revisaoModelos : [...revisoesModelos].find(revisao => revisao.ativo()));
        if (!r?.ativo()) return false;
        const texto = normalizarConsulta(frase);
        const alvo = /^(?:e )?(?:(?:troca|muda) (?:para|pro|pra) |no |na |em )(shopping|atacado)$/.exec(texto);
        const retirar = /^(?:e )?(?:tira|retira|remove) (?:o |a )?(?:(?:do|da|de) )?(.+)$/.exec(texto);
        const corrigir = /^(?:era|quis dizer|e a|e o) (.+)$/.exec(texto);
        const preco = /^(?:(?:faz|deixa|troca) (?:por|para) |por )(?:r\$\s*)?(\d+(?:[,.]\d{1,2})?)[.!?]?$/i.exec(frase);
        const simples = /^so (?:as )?simples$/.test(texto);
        const ordinal = /^(?:a |o )?(primeir[ao]|segund[ao]|terceir[ao])(?: opcao)?$/.exec(texto);
        const indiceOrdinal = ordinal ? ['primeir', 'segund', 'terceir'].indexOf(ordinal[1].slice(0, -1)) : -1;
        if (!alvo && !retirar && !corrigir && !preco && !simples && !ordinal) return false;
        const abertas = [...revisoesModelos].filter(revisao => revisao.ativo());
        if (!alvoExplicito && abertas.length > 1) {
            const no = mensagem('Em qual revisão você quer aplicar essa mudança?');
            for (const revisao of abertas) acoes(no, botao(nomeLoja(revisao.loja) + ' · ' +
                revisao.itens.map(item => item.modelo).join(', '), () => {
                    if (continuarRevisao(frase, revisao)) no.remove();
                }));
            return true;
        }
        if (alvo) {
            const loja = alvo[1] === 'atacado' ? '2' : '1';
            if (!podeVer(loja)) { mensagem('Sua conta não pode acessar essa loja.'); return true; }
            r.loja = loja;
            r.itens.forEach(item => { item.id = ''; });
        } else if (retirar) {
            const modelo = texto => interpretar(texto).palavras.filter(p => p !== 'iphone').join(' ');
            const alvo = modelo(retirar[1]);
            const i = r.itens.findIndex(item => modelo(item.modelo) === alvo);
            if (i < 0) { mensagem('Qual modelo da revisão você quer remover?'); return true; }
            r.itens.splice(i, 1);
        } else if (ordinal) {
            const pendente = r.pendentes?.length === 1 ? r.pendentes[0] : null;
            if (pendente?.opcoes[indiceOrdinal]) {
                pendente.id = pendente.opcoes[indiceOrdinal][0];
                r.redesenhar();
                mensagem('Variante selecionada para ' + pendente.modelo + '.');
                return true;
            }
            if (!pendente || !/^(?:iphone )?11 mini$/.test(normalizarConsulta(pendente.modelo)) || indiceOrdinal > 1) {
                mensagem('Escolha a opção no cartão do modelo para eu ter certeza.');
                return true;
            }
            pendente.modelo = indiceOrdinal === 0 ? 'iPhone 11' : 'iPhone 12 mini';
            pendente.id = '';
        } else if (corrigir) {
            const pendentes = r.pendentes || [];
            if (pendentes.length !== 1) { mensagem('Escolha o modelo que quer corrigir na revisão.'); return true; }
            pendentes[0].modelo = corrigir[1]; pendentes[0].id = '';
        } else if (preco && r.pedido.tipo === 'atualizar') r.pedido.preco = Number(preco[1].replace(',', '.'));
        else if (simples && r.pedido.categoria === 'componentes de reparo') r.pedido.simples = true;
        else return false;
        r.redesenhar();
        mensagem('Revisei o pedido em ' + nomeLoja(r.loja) + '. Itens na revisão: ' + r.itens.length + '.');
        return true;
    }

    function pedirDetalhes(texto, original) {
        if (diagnosticoAtivo) diagnosticoAtivo.resultado = 'precisa_detalhes';
        const no = mensagem(texto);
        function editar(valor) {
            campo.value = valor;
            campo.focus();
        }
        const sugerirPlano = () => conversar(original, sugestao => {
            const revisao = mensagem('Confira a sugestão antes de enviar');
            const pedido = document.createElement('p');
            pedido.textContent = sugestao;
            revisao.append(pedido);
            acoes(revisao, botao('Usar no campo de mensagem', () => editar(sugestao)));
        });
        acoes(no, botao('Editar pedido', () => editar(original)), botao('Pedir um plano ao Gemini', sugerirPlano));
        const frase = normalizar(original);
        if (frase.split(' ').length >= 8 && /\b(?:primeir[ao]s?|segund[ao]s?|dessas?|desses?|depois|tambem|cada|lote|enquanto|exceto|mas)\b/.test(frase) &&
            !/\b(?:fiado|cliente|cpf|cnpj|rg|senha|telefone|pix|recebimento)\b/.test(frase)) sugerirPlano();
        return no;
    }

    function responder(frase, filtrosAtivos = false, atualizarEstado) {
        if (!podeConsultar()) return mensagem('Esta sessão não pode consultar o estoque do Atacado.');
        const textoOriginal = frase;
        frase = frase.replace(/^(?:(?:oi[, ]+)?caramelo[,:!\s]+|por favor[,:\s]+|(?:eu\s+)?(?:quero|preciso|gostaria)(?:\s+de)?\s+|(?:pode|poderia|vou)\s+)+/i, '').trim();
        const escopo = /\s+(?:no|na|do|da|de|em)\s+(atacado|shopping)[.!?]?\s*$/i.exec(frase);
        const loja = escopo ? (escopo[1].toLowerCase() === 'atacado' ? '2' : '1') : lojaAtual;
        if (!podeVer(loja)) return mensagem('Sua conta não tem acesso ao estoque dessa loja.');
        if (escopo) frase = frase.slice(0, escopo.index).trim();
        const comando = normalizar(frase);
        const registros = produtosDaLoja(lojaAtual);
        if (prefixoVenda.test(frase)) {
            if (loja !== lojaAtual) return mensagem('Selecione ' + nomeLoja(loja) + ' antes de preparar a venda nessa loja.');
            if (revisarVendaComItens(frase, registros, loja, atualizarEstado)) return;
            const venda = dadosVenda(frase);
            if (venda.termo && normalizar(venda.termo)) return mostrarVenda(consultar(registros, interpretar(venda.termo)), venda);
            const estado = estadoCaixa().estado;
            if (estado !== 'aberto') {
                const no = mensagem(estado === 'fechado'
                    ? 'O caixa está fechado. Você pode deixar a venda como rascunho para amanhã.'
                    : 'Abra o caixa antes de registrar uma venda.');
                acoes(no, botao('Ir para o Caixa', () => {
                    fecharJanela(true, false);
                    mostrarSecao('caixa');
                }), botao('Preparar rascunho', () => {
                    campo.value = 'Salvar venda de ';
                    campo.focus();
                }));
                return;
            }
            fecharJanela(true, false);
            abrirVenda();
            document.getElementById('produtoVenda').focus();
            return;
        }
        if (/^(?:cadastr\w*|cadastar|cadastro de|novo produto|nova peca)\b/.test(comando)) {
            return mostrarCadastro(frase.replace(/^(?:cadastar|cadastro de|novo produto|nova pe[çc]a)\s*/i, 'Cadastrar peça '));
        }
        if (interpretar(frase).tipo !== 'atualizar' && (verboEntrada.test(frase) || /^(?:dar entrada|de entrada)\b/.test(comando))) {
            const pedido = frase.replace(verboEntrada, '').trim().replace(/^(?:dar|d[êe])\s+entrada\s*/i, '');
            const item = pedido.replace(/^\s*(?:(?:no|ao|em)\s+estoque\b|(?:um|uma|a|o)\b|(?:produto|pe[çc]a)\b|de\b)\s*/gi, '')
                .replace(/\s+(?:no|ao|em)\s+estoque\s*$/i, '').trim();
            if (/\b(?:estoque|produto|peca)\b/.test(normalizar(pedido))) return mostrarCadastro('Cadastrar peça ' + item);
            const no = mensagem('Você quer registrar uma venda no Caixa ou cadastrar uma peça no estoque?');
            acoes(no, botao('Registrar venda', () => responder('Registrar venda ' + item)),
                botao('Cadastrar peça', () => mostrarCadastro('Cadastrar peça ' + item)));
            return;
        }
        const whatsapp = /\b(whatsapp|cotacao|orcamento)\b/.test(comando);
        const pedido = interpretar(whatsapp ? frase.replace(/\b(?:whatsapp|cota[cç][aã]o|or[cç]amento|prepare|copie|mensagem|envie|mande)\b/gi, '') : frase);
        const catalogo = loja === lojaAtual ? registros : produtosDaLoja(loja);
        if (pedido.tipo === 'atualizar' && loja !== lojaAtual) {
            return mensagem('Selecione ' + nomeLoja(loja) + ' antes de alterar os preços dessa loja.');
        }
        const selecao = interpretarModelos(frase, pedido);
        if (selecao) return abrirRevisaoModelos(selecao, pedido, loja, whatsapp ? 'orcamento' : '', atualizarEstado);
        const encontrados = consultar(catalogo, pedido);
        if (!encontrados.length && pedido.tipo === 'atualizar') {
            return pedirDetalhes('Entendi que você quer alterar o preço. Qual é o modelo e a variante exatos da peça em ' + nomeLoja(loja) + '?', textoOriginal);
        }
        if (!encontrados.length) {
            const sugestoes = consultar(loja === lojaAtual ? registros : produtosDaLoja(loja), pedido, true);
            if (sugestoes.length) {
                const no = mensagem('Encontrei ' + sugestoes.length + ' correspondência(s) aproximada(s) em ' + nomeLoja(loja) + '. Confira o modelo e a variante.');
                tabela(no, ['Peça / variante', 'Preço', 'Disponibilidade'], sugestoes.slice(0, 12).map(([, p]) =>
                    [p.nome, formatoPreco(p.preco), disponibilidade(p)]));
                return;
            }
            const referencias = loja === '2' && (pedido.tipo === 'consulta' || pedido.tipo === 'lista') ? pesquisarReferencias(pedido) : [];
            if (referencias.length) {
                const no = mensagem('Preços de referência. Estas referências não têm saldo por modelo.');
                const cabecalhos = ['Peça / grupo', 'Preço de referência', 'Disponibilidade'];
                tabela(no, cabecalhos, referencias);
                if (pedido.tipo === 'lista') {
                    const nota = document.createElement('p');
                    nota.className = 'assistente-nota';
                    nota.setAttribute('role', 'status');
                    const texto = referencias.map(l => l.join(' · ')).join('\n');
                    acoes(no, botao('Copiar referências', () => copiar(texto, nota)), botao('Baixar texto', () =>
                        baixar(new Blob([texto], {type:'text/plain;charset=utf-8'}), 'calvin-cell-referencias.txt')));
                    no.append(nota);
                }
                return;
            }
            const procuraPeca = filtrosAtivos || whatsapp || Boolean(pedido.categoria) ||
                /\b(?:pecas?|produtos?|sku|catalogo|preco|custa|tem em estoque|iphone|ipad|samsung|galaxy|motorola|moto|xiaomi|redmi|poco|conector|carregador|cabo|pelicula|capinha|fone)\b/.test(comando) ||
                /^(?:[a-z]{1,3}\s*)?\d{2,4}(?:\s+(?:g|s|pro|max|plus|ultra))*$/.test(comando);
            if (!procuraPeca) {
                if (escopo || /\b(?:estoque|vendas?|caixa|fiado|clientes?|pedidos?|consertos?|entregas?|atacado|shopping)\b/.test(comando)) {
                    const no = mensagem('Você quer consultar alguma informação da loja? Me diga o que precisa ou abra as ferramentas.');
                    acoes(no, botao('Ferramentas', agente.ferramentas)).className = 'caramelo-agente-acoes';
                } else conversar(textoOriginal);
                return;
            }
            pedirDetalhes('Não encontrei uma correspondência em ' + nomeLoja(loja) + '. Qual tipo de peça ou modelo você procura?', textoOriginal);
            return;
        }
        if (whatsapp) return prepararWhatsApp(encontrados);
        if (pedido.tipo === 'atualizar') {
            if (!podeEditar()) return mensagem('Sua sessão não permite alterar preços nesta loja.');
            if (pedido.lote && !pedido.categoria && !pedido.palavras.length) return mensagem('Para atualizar em lote, informe a categoria ou marca.');
            atualizar(encontrados, pedido, atualizarEstado);
        } else if (pedido.tipo === 'lista') gerarLista(encontrados, pedido.selecaoAmpla);
        else mostrarConsulta(encontrados, loja, pedido);
    }

    const menu = document.getElementById('assistenteMenu');
    const rotulo = document.getElementById('assistenteLancarRotulo');
    const topoJanela = dialogo.querySelector('.assistente-topo');
    const alcaJanela = document.getElementById('redimensionarAssistentePecas');
    const expandirJanela = document.getElementById('expandirAssistentePecas');
    let invocador = abrir;
    let posicaoJanela = null, antesDeExpandir = null, gestoJanela = null;

    function aplicarPosicaoJanela(posicao) {
        const margem = 8;
        const { clientWidth, clientHeight } = document.documentElement;
        const larguraMaxima = Math.max(1, clientWidth - margem * 2);
        const alturaMaxima = Math.max(1, clientHeight - margem * 2);
        const width = Math.min(larguraMaxima, Math.max(Math.min(340, larguraMaxima), posicao.width));
        const height = Math.min(alturaMaxima, Math.max(Math.min(320, alturaMaxima), posicao.height));
        const left = Math.min(clientWidth - margem - width, Math.max(margem, posicao.left));
        const top = Math.min(clientHeight - margem - height, Math.max(margem, posicao.top));
        posicaoJanela = { left, top, width, height };
        Object.assign(dialogo.style, { inset: top + 'px auto auto ' + left + 'px', width: width + 'px', height: height + 'px' });
        dialogo.style.setProperty('--assistente-altura', height + 'px');
    }

    function ajustarJanela() {
        if (!dialogo.open) return;
        if (antesDeExpandir) aplicarPosicaoJanela({ left: 8, top: 8, width: innerWidth, height: innerHeight });
        else if (posicaoJanela) aplicarPosicaoJanela(posicaoJanela);
    }

    expandirJanela.addEventListener('click', () => {
        if (antesDeExpandir) {
            aplicarPosicaoJanela(antesDeExpandir);
            antesDeExpandir = null;
        } else {
            antesDeExpandir = dialogo.getBoundingClientRect().toJSON();
            ajustarJanela();
        }
        const aberta = Boolean(antesDeExpandir);
        dialogo.toggleAttribute('data-expandido', aberta);
        const texto = aberta ? 'Restaurar tamanho do assistente' : 'Expandir assistente';
        expandirJanela.setAttribute('aria-label', texto);
        expandirJanela.title = texto;
        expandirJanela.children[0].toggleAttribute('hidden', aberta);
        expandirJanela.children[1].toggleAttribute('hidden', !aberta);
    });

    function moverOuRedimensionar(rect, dx, dy, redimensionar) {
        if (!redimensionar) return aplicarPosicaoJanela({ ...rect, left: rect.left + dx, top: rect.top + dy });
        const { clientWidth, clientHeight } = document.documentElement;
        aplicarPosicaoJanela({ ...rect,
            width: Math.min(rect.width + dx, clientWidth - rect.left - 8),
            height: Math.min(rect.height + dy, clientHeight - rect.top - 8),
        });
    }

    for (const controle of [topoJanela, alcaJanela]) {
        const redimensionar = controle === alcaJanela;
        controle.addEventListener('pointerdown', e => {
            if (gestoJanela || antesDeExpandir || !e.isPrimary || e.button !== 0 || e.target.closest('button, aside')) return;
            e.preventDefault();
            mostrarAtalhos(false);
            controle.setPointerCapture(e.pointerId);
            gestoJanela = { id: e.pointerId, x: e.clientX, y: e.clientY, rect: dialogo.getBoundingClientRect().toJSON() };
            if (!redimensionar) dialogo.setAttribute('data-arrastando', '');
        });
        controle.addEventListener('pointermove', e => {
            if (gestoJanela?.id !== e.pointerId) return;
            moverOuRedimensionar(gestoJanela.rect, e.clientX - gestoJanela.x, e.clientY - gestoJanela.y, redimensionar);
        });
        controle.addEventListener('lostpointercapture', e => {
            if (gestoJanela?.id !== e.pointerId) return;
            gestoJanela = null;
            dialogo.removeAttribute('data-arrastando');
        });
        controle.addEventListener('keydown', e => {
            if (e.target !== controle || antesDeExpandir) return;
            const direcao = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            if (!direcao) return;
            e.preventDefault();
            moverOuRedimensionar(dialogo.getBoundingClientRect().toJSON(), direcao[0] * 16, direcao[1] * 16, redimensionar);
        });
    }
    window.addEventListener('resize', ajustarJanela);

    function fecharJanela(minimizar = false, devolverFoco = true) {
        mostrarAtalhos(false);
        dialogo.close();
        rotulo.textContent = minimizar ? 'Restaurar assistente' : 'Como posso ajudar?';
        rotulo.dataset.minimizado = String(minimizar);
        if (devolverFoco) (invocador.getClientRects().length ? invocador : abrir).focus({ preventScroll: true });
    }

    function mostrarJanela(evento) {
        if (!podeConsultar()) return;
        invocador = evento.currentTarget;
        const chave = usuarioAtual + ':' + lojaAtual;
        if (sessao !== chave) {
            mensagens.replaceChildren();
            inicio.hidden = false;
            campo.value = '';
            sessao = chave;
        }
        document.getElementById('assistenteLoja').textContent = 'Calvin Cell · ' + nomeLoja(lojaAtual);
        if (!dialogo.open) dialogo.show();
        ajustarJanela();
        void carregarConversa().catch(() => {});
        agente.conferirAgenda();
        void operacao.sincronizar(true);
        rotulo.textContent = 'Como posso ajudar?';
        rotulo.dataset.minimizado = 'false';
        campo.focus({ preventScroll: true });
        if (!campo.value.trim()) sugestoesBusca.hidden = true;
    }

    abrir.addEventListener('click', mostrarJanela);
    menu.addEventListener('click', evento => {
        if (typeof fecharMenu === 'function') fecharMenu(false);
        mostrarJanela(evento);
    });
    document.getElementById('minimizarAssistentePecas').addEventListener('click', () => fecharJanela(true));
    document.getElementById('fecharAssistentePecas').addEventListener('click', () => fecharJanela());
    dialogo.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
        e.preventDefault();
        if (!painel.hidden) {
            mostrarAtalhos(false);
            alternarPainel.focus();
            return;
        }
        if (!sugestoesBusca.hidden) {
            sugestoesBusca.hidden = true;
            if (document.activeElement !== campo) { campo.focus(); sugestoesBusca.hidden = true; }
            return;
        }
        fecharJanela();
    });
    alternarPainel.addEventListener('click', () => {
        mostrarAtalhos(painel.hidden);
        if (!painel.hidden) painel.querySelector('button')?.focus();
    });
    dialogo.addEventListener('click', e => {
        if (painel.hidden || alternarPainel.contains(e.target)) return;
        if (!painel.contains(e.target) || e.target.closest('button')) mostrarAtalhos(false);
    });
    recentes.addEventListener('click', () => {
        feed.scrollTop = feed.scrollHeight;
        campo.focus({preventScroll: true});
        sugestoesBusca.hidden = true;
    });
    feed.addEventListener('scroll', atualizarPosicaoConversa, {passive: true});
    new MutationObserver(atualizarNavegacao).observe(mensagens, {childList: true});
    if (typeof ResizeObserver === 'function') {
        new ResizeObserver(atualizarPosicaoConversa).observe(mensagens);
    }
    document.addEventListener('calvin:loja', () => {
        if (!dialogo.open && !sessao) return;
        if (sessao === usuarioAtual + ':' + lojaAtual) return;
        fecharJanela(false, false);
        mensagens.replaceChildren();
        inicio.hidden = false;
        campo.value = '';
        filtros.length = 0;
        renderizarFiltros();
        sugestoesBusca.hidden = true;
        sessao = '';
    });
    dialogo.querySelectorAll('[data-exemplo]').forEach(b => b.addEventListener('click', () => { campo.value = b.dataset.exemplo; campo.focus(); }));
    document.getElementById('assistenteListaCompleta').addEventListener('click', mostrarListaCompleta);
    document.getElementById('assistenteCadastro').addEventListener('click', () => mostrarCadastro());
    document.getElementById('assistenteFerramentas').addEventListener('click', agente.ferramentas);
    document.getElementById('assistenteMinhaAgenda').addEventListener('click', agente.mostrarAgenda);
    document.getElementById('assistenteEquipe').addEventListener('click', () => {
        void operacao.listar('agenda');
    });
    document.getElementById('assistenteAmanha').addEventListener('click', () => {
        void operacao.listar('venda');
    });
    document.getElementById('salvarCarrinhoAmanha').addEventListener('click', evento => {
        mostrarJanela(evento);
        if (dialogo.open) operacao.salvarCarrinho();
    });
    document.getElementById('assistenteResumoDia').addEventListener('click', agente.resumo);
    campo.addEventListener('input', sugerirBusca);
    campo.addEventListener('focus', sugerirBusca);
    campo.addEventListener('click', () => { if (sugestoesBusca.hidden) sugerirBusca(); });
    form.addEventListener('focusout', e => { if (!form.contains(e.relatedTarget)) sugestoesBusca.hidden = true; });
    campo.addEventListener('keydown', e => {
        if (e.isComposing) return;
        if (e.key === 'Backspace' && !campo.value && filtros.length) {
            filtros.pop();
            renderizarFiltros();
            sugerirBusca();
            return;
        }
        if (e.key === 'ArrowUp' && (!sugestoesBusca.hidden || !campo.value)) {
            if (sugestoesBusca.hidden) sugerirBusca();
            const primeira = sugestoesBusca.querySelector('button');
            if (primeira) {
                e.preventDefault();
                primeira.focus();
                return;
            }
        }
        if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
        e.preventDefault();
        form.requestSubmit();
    });
    const modulosCaramelo = {
        painel: 'Painel', estoque: 'Estoque', caixa: 'Caixa', fiado: 'Fiado',
        consertos: 'Consertos', pedidos: 'Pedidos de peças', entregas: 'Entregas',
        devolucoes: 'Devoluções e trocas', relatorios: 'Relatórios', atividades: 'Atividades',
        funcionarios: 'Funcionários', backup: 'Backup',
    };
    function navegarPeloChat(frase) {
        const destino = /^(?:abra|abre|abrir|ir para|leve me ao|me leve (?:ao|a)) (?:o |a |os |as )?(.+)$/.exec(normalizar(frase).replace(/^(?:(?:caramelo|por favor|pode|poderia|quero) )+/, ''))?.[1];
        if (!destino) return false;
        const modulo = Object.entries(modulosCaramelo).find(([id, nome]) => destino === id || destino === normalizar(nome));
        if (!modulo) return false;
        const [id, nome] = modulo;
        if (!podeAba(id)) mensagem('Sua conta não pode abrir ' + nome + '.');
        else acoes(mensagem('Posso abrir ' + nome + ' para você.'), botao('Abrir ' + nome, () => {
            if (!podeConsultar() || !podeAba(id)) return mensagem('O acesso a este módulo mudou.');
            fecharJanela(true, false);
            mostrarSecao(id);
        }));
        return true;
    }

    const diaDiagnostico = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    });
    let diagnosticoAtivo;
    function registrarDiagnostico(dia, dados) {
        const destino = db.ref('caramelo_diagnosticos/' + dia);
        if (typeof destino.push === 'function') {
            void destino.push(dados).catch(erro => console.warn('Caramelo: falha ao salvar diagnóstico.', erro.code));
        }
    }

    function diagnosticoComEstado(loja, tipo, estado, sucesso) {
        const gravar = criarDiagnosticoDeRevisao(loja, tipo);
        return resultado => {
            gravar(resultado);
            estado(({ previa_aberta:'Em revisão', confirmado:sucesso, falha_ao_salvar:'Falha ao salvar', cancelado:'Cancelado' })[resultado]);
        };
    }

    function criarDiagnosticoDeRevisao(loja, tipo) {
        return resultado => registrarDiagnostico(diaDiagnostico.format(new Date()), { loja, tipo, resultado });
    }

    let ultimoPedidoOperacional;
    function ajustarRascunhoVenda(frase) {
        const r = rascunhoVendaChat;
        if (!r?.no.isConnected || r.contexto !== usuarioAtual + ':' + lojaAtual) return false;
        const texto = normalizar(frase);
        const forma = /^(?:troca|muda|passa) (?:para|pra|pro|no) (pix|dinheiro|credito|debito|fiado)$/.exec(texto);
        const acrescimo = /^(?:(?:bota|poe|coloca|adicione) )?mais (\d+|um|uma|dois|duas|tres|quatro|cinco)(?: d[ao] (primeir[ao]|segund[ao]|terceir[ao])| no carrinho)?$/.exec(texto);
        if (forma) {
            const existe = [...r.forma.options].some(o => o.value === forma[1]);
            if (!existe) { mensagem('Essa forma de pagamento não está disponível neste caixa.'); return true; }
            r.forma.value = forma[1];
            r.exibirTotal();
            mensagem('Pagamento do rascunho alterado para ' + r.forma.selectedOptions[0].textContent + '.');
            return true;
        }
        if (!acrescimo) return false;
        const n = ({ um:1, uma:1, dois:2, duas:2, tres:3, quatro:4, cinco:5 })[acrescimo[1]] || Number(acrescimo[1]);
        if (!Number.isSafeInteger(n) || n < 1) { mensagem('Informe uma quantidade inteira maior que zero.'); return true; }
        function adicionar(item) {
            const proxima = Number(item.qtd.value) + n;
            if (!Number.isSafeInteger(proxima) || proxima < 1) return mensagem('Confira a nova quantidade.');
            item.qtd.value = String(proxima);
            r.exibirTotal();
            mensagem('Quantidade atualizada para ' + proxima + ' no rascunho.');
        }
        if (acrescimo[2]) {
            const i = ['primeir', 'segund', 'terceir'].indexOf(acrescimo[2].slice(0, -1));
            if (r.escolhas[i]) adicionar(r.escolhas[i]);
            else mensagem('Esse item não está no rascunho.');
        } else if (r.escolhas.length === 1) adicionar(r.escolhas[0]);
        else {
            const no = mensagem('De qual peça você quer mais ' + n + '?');
            for (const [i, item] of r.escolhas.entries()) acoes(no, botao('Item ' + (i + 1), () => {
                if (rascunhoVendaChat === r && r.no.isConnected) { adicionar(item); no.remove(); }
            }));
        }
        return true;
    }

    function usarUltimaConsulta(frase) {
        const texto = normalizar(frase);
        const orcamento = /^(?:faz|faca|prepare|gere|monta|monte) (?:um )?orcamento(?: (?:dessas|desses|de|com) (.+))?$/.exec(texto);
        const enviar = /^(?:manda|mande|envia|envie) (?:a )?lista (?:pro|para o) cliente$/.test(texto);
        if (!orcamento && !enviar) return false;
        const revisoes = [...revisoesModelos].filter(r => r.ativo());
        const contexto = usuarioAtual + ':' + lojaAtual;
        const recente = ultimaListaVisivel?.contexto === contexto ? ultimaListaVisivel : null;
        function usar(revisao) {
            const linhas = revisao ? revisao.linhas : recente?.linhas;
            const loja = revisao?.loja || recente?.loja;
            if (!loja || !podeVer(loja) || !(revisao?.itens.length || linhas?.length)) return mensagem('Quais peças você quer incluir?');
            const numeros = { um:1, uma:1, dois:2, duas:2, tres:3, quatro:4, cinco:5 };
            const qtd = /^(\d+|um|uma|dois|duas|tres|quatro|cinco)(?: de cada)?$/.exec(orcamento?.[1] || '');
            const n = qtd ? (numeros[qtd[1]] || Number(qtd[1])) : 1;
            if (!Number.isSafeInteger(n) || n < 1 || n > 999) return mensagem('Qual quantidade você quer por peça?');
            const deCada = /de cada$/.test(orcamento?.[1] || '');
            if (orcamento?.[1] && !qtd) return mensagem('Quais peças da lista e em que quantidade?');
            if (enviar) {
                if (revisao?.pendentes.length) return mensagem('Escolha as variantes pendentes antes de gerar a lista.');
                return prepararWhatsApp(linhas);
            }
            if (!deCada && qtd && n !== linhas?.length) return mensagem('Quais ' + n + ' peças da lista você quer incluir?');
            if (revisao) {
                if (revisao.destino === 'orcamento') {
                    revisao.pedido.quantidade = deCada ? n : 1;
                    revisao.redesenhar();
                    return;
                }
                revisoesModelos.delete(revisao);
                return abrirRevisaoModelos({ ...revisao.selecao, modelos: revisao.itens.map(i => i.modelo), ids: revisao.itens.map(i => i.id) },
                    { ...revisao.pedido, tipo: 'consulta', quantidade: deCada ? n : 1 }, loja, 'orcamento');
            }
            return operacao.orcamentoMultiplo(loja, linhas, criarDiagnosticoDeRevisao(loja, 'consulta'), deCada ? n : 1);
        }
        if (!revisoes.length && !recente) return false;
        if (revisoes.length < 2) usar(revisoes[0]);
        else {
            const no = mensagem('Qual pedido você quer usar?');
            for (const r of revisoes) acoes(no, botao(r.itens.map(i => i.modelo).join(', '), () => { usar(r); no.remove(); }));
        }
        return true;
    }

    function abrirLoteCaixa(tipo, atualizarEstado) {
        const devolucao = tipo === 'devolucao';
        const modulo = devolucao ? 'devolucoes' : 'fiado';
        const loja = lojaAtual, conta = usuarioAtual;
        const autorizado = () => conta === usuarioAtual && loja === lojaAtual && podeConsultar() &&
            podeAba('caixa') && podeAba(modulo) && (devolucao || loja === '2');
        if (!autorizado()) return mensagem('Sua conta não tem acesso a essa operação neste caixa.');
        if (estadoCaixa().estado !== 'aberto') return mensagem('Abra o caixa antes de revisar este lote.');
        const opcoes = devolucao ? Object.entries(cacheVendas).filter(([,v]) => v.loja === loja && ativa(v) && Array.isArray(v.itens))
            .sort(([a],[b]) => Number(b) - Number(a)).map(([id,v]) => [id, '#' + id.slice(-6) + ' · ' + v.data + ' · ' + resumoItens(v)])
            : Object.entries(cacheFiado).filter(([,c]) => (c.loja || '2') === loja && c.saldoDevedor > 0)
                .sort(([,a],[,b]) => a.nome.localeCompare(b.nome, 'pt-BR')).map(([id,c]) => [id,c.nome + ' · saldo ' + brl(c.saldoDevedor)]);
        if (!opcoes.length) return mensagem(devolucao ? 'Nenhuma venda disponível para revisar.' : 'Nenhuma conta com saldo devedor.');
        const no = mensagem(devolucao ? 'Revisar devoluções em lote' : 'Revisar recebimentos de fiado');
        const lista = document.createElement('div');
        no.append(lista);
        const linhas = [];
        const tipoDiagnostico = devolucao ? 'devolucao' : 'fiado';
        const diagnosticar = criarDiagnosticoDeRevisao(loja, tipoDiagnostico);
        diagnosticar('previa_aberta');
        atualizarEstado('Em revisão');
        let executando = false;
        const pagamentos = [['dinheiro','Dinheiro'],['pix','Pix'],['credito','Crédito']];
        function adicionar() {
            const card = document.createElement('div');
            card.className = 'assistente-campos';
            lista.append(card);
            const alvo = campoAssistente(card, 'registro', devolucao ? 'Venda de origem' : 'Conta do cliente',
                { itens: [['','Escolha'], ...opcoes], obrigatorio: true });
            const valor = campoAssistente(card, 'valor', devolucao ? 'Valor a devolver (R$)' : 'Valor recebido (R$)',
                { tipo:'number', min: devolucao ? '0' : '0.01', step:'0.01', obrigatorio:true });
            const forma = campoAssistente(card, 'forma', devolucao ? 'Forma do reembolso' : 'Forma do pagamento',
                { itens: pagamentos, valor:'dinheiro' });
            const detalhes = document.createElement('div');
            detalhes.className = 'assistente-campos';
            card.append(detalhes);
            const estado = document.createElement('p');
            estado.setAttribute('role','status');
            card.append(estado);
            const linha = { alvo, valor, forma, estado, card, salvo: false, incerto: false };
            if (devolucao) {
                const item = campoAssistente(detalhes, 'produto', 'Item vendido', { itens:[['','Escolha a venda primeiro']], obrigatorio:true });
                const qtd = campoAssistente(detalhes, 'quantidade', 'Quantidade devolvida', { tipo:'number', min:'1', step:'1', valor:1, obrigatorio:true });
                const motivo = campoAssistente(detalhes, 'motivo', 'Motivo da devolução', { max:120, obrigatorio:true });
                const volta = campoAssistente(detalhes, 'volta', 'Volta ao estoque?', { itens:[['nao','Não'],['sim','Sim']], valor:'nao' });
                Object.assign(linha, { item, qtd, motivo, volta });
                function sugerirValor() {
                    const p = cacheVendas[alvo.value]?.itens.find(i => i.produtoId === item.value);
                    valor.value = p && Number(qtd.value) > 0 ? String(maxDevolucao(alvo.value, p.preco, Number(qtd.value))) : '';
                }
                alvo.addEventListener('change', () => {
                    item.replaceChildren(new Option('Escolha o item',''));
                    const v = cacheVendas[alvo.value];
                    for (const p of v?.itens || []) {
                        const restante = p.quantidade - devolvidoDoItem(alvo.value, p.produtoId);
                        if (restante > 0) item.add(new Option(p.nome + ' · até ' + restante + ' un. · ' + brl(p.preco), p.produtoId));
                    }
                    sugerirValor();
                });
                item.addEventListener('change', sugerirValor);
                qtd.addEventListener('input', sugerirValor);
            }
            linhas.push(linha);
            acoes(card, botao('Remover lançamento', () => {
                if (!executando && !linha.salvo && !linha.incerto) { linhas.splice(linhas.indexOf(linha), 1); card.remove(); }
            }));
        }
        function revisarLinha(linha) {
            const valor = Number(linha.valor.value);
            if (!linha.alvo.value || !linha.valor.value.trim() || !Number.isFinite(valor) || !pagamentos.some(([v]) => v === linha.forma.value)) return null;
            const forma = linha.forma.value;
            if (!devolucao) {
                const c = cacheFiado[linha.alvo.value];
                return c && (c.loja || '2') === loja && valor > 0 && valor <= c.saldoDevedor + 0.004
                    ? { id:linha.alvo.value, nome:c.nome, saldo:c.saldoDevedor, valor:arred(valor), forma } : null;
            }
            const vendaId = linha.alvo.value, produtoId = linha.item.value, quantidade = Number(linha.qtd.value);
            const v = cacheVendas[vendaId];
            const p = v?.itens.find(item => item.produtoId === produtoId);
            const maximo = p ? p.quantidade - devolvidoDoItem(vendaId, produtoId) : 0;
            const motivo = linha.motivo.value.trim();
            if (!v || v.loja !== loja || !ativa(v) || !p || !Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > maximo ||
                !motivo || valor < 0 || valor > maxDevolucao(vendaId, p.preco, quantidade) + 0.004) return null;
            return { item:{ vendaId, produtoId, nome:p.nome, preco:p.preco, maximo }, quantidade, valor:arred(valor), motivo, forma, volta:linha.volta.value === 'sim' };
        }
        async function receber(plano) {
            const data = new Date().toLocaleString('pt-BR'), ts = Date.now();
            return new Promise((resolve,reject) => db.ref('clientes_fiado').transaction(clientes => {
                if (!clientes || !autorizado() || estadoCaixa().estado !== 'aberto') return;
                for (const r of plano) {
                    const c = clientes[r.id];
                    if (!c || c.nome !== r.nome || (c.loja || '2') !== loja || c.saldoDevedor !== r.saldo || c.saldoDevedor < r.valor) return;
                }
                for (const r of plano) {
                    const c = clientes[r.id];
                    c.saldoDevedor = arred(c.saldoDevedor - r.valor);
                    c.historico = [...histDe(c), { tipo:'pagamento', peca:'Pagamento', valor:r.valor, forma:r.forma, data, ts }];
                }
                return clientes;
            }, (erro, salvo) => erro ? reject(erro) : resolve(salvo)));
        }
        adicionar();
        acoes(no, botao('Adicionar lançamento', () => { if (!executando) adicionar(); }), botao('Revisar e confirmar lote', async () => {
            if (executando || !autorizado() || estadoCaixa().estado !== 'aberto') return;
            const pendentes = linhas.filter(l => !l.salvo && !l.incerto);
            const plano = pendentes.map(revisarLinha);
            if (!plano.length) return mensagem('Nenhum lançamento pendente para confirmar.');
            if (plano.some(r => !r)) return mensagem('Confira o vínculo, o valor e os demais campos em cada linha.');
            const chaves = plano.map(r => devolucao ? r.item.vendaId : r.id);
            if (new Set(chaves).size !== chaves.length) return mensagem(devolucao
                ? 'Use só um item por venda neste lote. Para outros itens da mesma venda, revise após o primeiro registro.'
                : 'Use só um recebimento por conta neste lote.');
            executando = true;
            try {
                const previa = mensagem(devolucao ? 'Confirme os reembolsos' : 'Confirme os recebimentos');
                tabela(previa, ['Registro', 'Item ou cliente', 'Valor', 'Forma'], plano.map(r =>
                    [devolucao ? '#' + r.item.vendaId.slice(-6) : 'Fiado', devolucao ? r.item.nome + ' ×' + r.quantidade : r.nome, brl(r.valor), pagamentos.find(([v]) => v === r.forma)[1]]));
                diagnosticar('previa_aberta');
                const confirmar = botao('Confirmar ' + plano.length + ' lançamento(s)', async () => {
                    if (confirmar.disabled || !autorizado() || estadoCaixa().estado !== 'aberto') return;
                    confirmar.disabled = true;
                    let salvos = 0;
                    try {
                        if (!devolucao) {
                            if (!(await receber(plano))) throw new Error('saldo-alterado');
                            pendentes.forEach(l => { l.salvo = true; l.estado.textContent = 'Recebimento registrado'; });
                            salvos = plano.length;
                            logAcao('Registrou recebimentos pelo Caramelo', salvos + ' conta(s)', loja);
                        } else {
                            for (const [i, r] of plano.entries()) {
                                if (!autorizado() || estadoCaixa().estado !== 'aberto') break;
                                const linha = pendentes[i];
                                try {
                                    const [venda, registros] = await Promise.all([db.ref('vendas/' + r.item.vendaId).once('value'), db.ref('devolucoes').once('value')]);
                                    const atual = venda.val();
                                    const p = atual?.itens?.find(p => p.produtoId === r.item.produtoId);
                                    const anteriores = Object.values(registros.val() || {}).filter(d => d.vendaId === r.item.vendaId);
                                    const qtdJa = anteriores.filter(d => d.produtoId === r.item.produtoId).reduce((s,d) => s + Number(d.quantidade || 0), 0);
                                    const valorJa = anteriores.reduce((s,d) => s + Number((d.tipo === 'troca' ? d.valorItem : d.valor) || 0), 0);
                                    if (!autorizado() || !atual || atual.loja !== loja || !ativa(atual) || !p || p.preco !== r.item.preco ||
                                        qtdJa + r.quantidade > p.quantidade || valorJa + r.valor > Number(atual.valor || 0) + Number(atual.frete || 0) + 0.004 ||
                                        !(await registrarDevolucao(r))) {
                                        linha.estado.textContent = 'Não registrado. Confira a venda e o saldo devolvível.';
                                        break;
                                    }
                                    salvos++; linha.salvo = true; linha.estado.textContent = 'Devolução registrada';
                                } catch {
                                    linha.incerto = true; linha.estado.textContent = 'Resultado incerto. Confira no módulo Devoluções antes de repetir.';
                                    break;
                                }
                            }
                        }
                        atualizarEstado(salvos === plano.length ? 'Confirmado' : salvos ? 'Parcialmente confirmado' : 'Falha ao salvar');
                        diagnosticar(salvos === plano.length ? 'confirmado' : 'falha_ao_salvar');
                        mensagem(salvos + ' de ' + plano.length + ' lançamento(s) confirmados. Confira o estado de cada linha.');
                    } catch {
                        diagnosticar('falha_ao_salvar');
                        atualizarEstado('Falha ao salvar');
                        mensagem('O lote de fiado não foi confirmado. Confira os saldos antes de tentar novamente.');
                    } finally { executando = false; }
                });
                acoes(previa, confirmar, botao('Cancelar prévia', () => {
                    if (!confirmar.disabled) { confirmar.disabled = true; executando = false; diagnosticar('cancelado'); atualizarEstado('Cancelado'); previa.remove(); }
                }));
            } catch { executando = false; throw new Error('previa-lote'); }
        }, 'btn-assistente-principal'));
        return { ativo: () => no.isConnected };
    }

    function revisarRemocaoEstoque(frase, loja, estado = () => {}) {
        const comando = /^(?:remover|remova|remove|excluir|exclua|exclui|apagar|apague|apaga)\s+(.+)$/i.exec(frase);
        if (!comando) return false;
        const conta = usuarioAtual;
        const autorizado = () => usuarioAtual === conta && lojaAtual === loja && podeVer(loja) && podeAba('estoque');
        if (!autorizado()) {
            mensagem('Selecione a loja da peça e confira se sua conta pode operar o Estoque.');
            return true;
        }
        const busca = comando[1].replace(/^\s*(?:d[oa] estoque |[oa] |produto |pe[çc]a )+/i, '')
            .replace(/\s+(?:do|no)\s+estoque[.!?]?$/i, '').trim();
        const catalogo = produtosDaLoja(loja);
        const exatos = catalogo.filter(([,p]) => normalizar(p.nome) === normalizar(busca));
        const registros = exatos.length ? exatos : consultar(catalogo, interpretar(busca));
        if (!registros.length) {
            mensagem('Não encontrei a peça para remover em ' + nomeLoja(loja) + '. Digite o nome ou o modelo exato.');
            return true;
        }
        const no = mensagem('Revisar exclusão do estoque · ' + nomeLoja(loja));
        const diagnosticar = diagnosticoComEstado(loja, 'estoque', estado, 'Produto excluído');
        diagnosticar('previa_aberta');
        const seletor = selecionar(registros, 'Peça a excluir');
        no.append(seletor);
        acoes(no, botao('Revisar exclusão', async () => {
            const escolhido = registros.find(([id]) => id === seletor.value);
            if (!escolhido || !autorizado()) return mensagem('Escolha a peça e confira a loja antes de continuar.');
            const [id, produto] = escolhido;
            const validar = atual => autorizado() && lojaDoProduto(atual) === loja && atual.nome === produto.nome &&
                atual.quantidade === produto.quantidade && atual.preco === produto.preco;
            if (!cacheProdutos[id] || !validar(cacheProdutos[id])) return mensagem('O cadastro mudou. Consulte a peça novamente.');
            fecharJanela(true, false);
            const removido = await removerProduto(id, validar);
            diagnosticar(removido === true ? 'confirmado' : removido === null ? 'cancelado' : 'falha_ao_salvar');
        }, 'btn-assistente-principal'));
        return true;
    }

    function encaminharPedido(frase, filtrosAtivos) {
        if (ajustarRascunhoVenda(frase) || usarUltimaConsulta(frase)) return;
        const contexto = usuarioAtual + ':' + lojaAtual;
        const ajustes = frase.split(/,\s*e\s+(?=(?:tira|remove|retira|troca|muda)\b)/i);
        if (ajustes.length > 1 && [...revisoesModelos].filter(revisao => revisao.ativo()).length > 1) {
            const no = mensagem('Escolha em qual revisão aplicar as mudanças.');
            for (const revisao of revisoesModelos) if (revisao.ativo()) acoes(no, botao(revisao.itens.map(item => item.modelo).join(', '), () => {
                for (const ajuste of ajustes) continuarRevisao(ajuste, revisao);
                no.remove();
            }));
            return;
        }
        if (continuarRevisao(ajustes[0])) {
            for (const ajuste of ajustes.slice(1)) continuarRevisao(ajuste);
            return;
        }
        const complemento = /^(?:e\s+)?(?:no|na|em)\s+(atacado|shopping)[.!?]?$/i.exec(frase);
        if (complemento) {
            if (ultimoPedidoOperacional?.contexto !== contexto) return mensagem('O que você quer consultar ou preparar nessa loja?');
            frase = ultimoPedidoOperacional.frase + ' no ' + complemento[1];
        }
        if (revisaoModelos?.ativo() && /^(?:prepare|gere|fa[çc]a) (?:um )?or[çc]amento[.!?]?$/i.test(frase)) {
            const anterior = revisaoModelos;
            return abrirRevisaoModelos({ ...anterior.selecao, modelos: anterior.itens.map(item => item.modelo) }, { ...anterior.pedido, tipo: "consulta" }, anterior.loja, "orcamento");
        }
        const atos = frase.split(/\s*(?:;|\n|[.!?]\s+|,?\s+e(?:\s+(?:depois|tamb[eé]m))?\s+)(?=(?:liste|listar|mostre|consulte|editar|edite|atualize|atualizar|altere|prepare|preparar|reserve|reservar|fa[çc]a|faz|gere|cadastre|registre|me avise|quem vendeu|abra|abrir|venda|vender|receba|agende|salve|compare)\b)/i)
            .map(ato => ato.trim()).filter(Boolean);
        const lojaComum = /\s+(?:no|na|em)\s+(atacado|shopping)[.!?]?$/i.exec(frase)?.[0] || '';
        function executar(ato, atualizarEstado = () => {}) {
            if (!dialogo.open || !podeConsultar() || contexto !== usuarioAtual + ':' + lojaAtual) return;
            const pedido = interpretar(ato);
            const alvo = /\b(?:no|na|em)\s+(?:atacado|shopping)\b/i.test(ato) ? ato : ato + lojaComum;
            if (pedido.tipo !== 'consulta' || pedido.categoria || prefixoVenda.test(ato)) {
                ultimoPedidoOperacional = { contexto, frase: ato.replace(/\s+(?:no|na|em)\s+(?:atacado|shopping)[.!?]?$/i, '') };
            }
            const escopo = /\s+(?:no|na|em)\s+(atacado|shopping)[.!?]?$/i.exec(alvo);
            const loja = escopo ? (escopo[1].toLowerCase() === 'atacado' ? '2' : '1') : lojaAtual;
            const limpo = escopo ? alvo.slice(0, escopo.index) : alvo;
            if (/^(?:prepare|gere|fa[çc]a) (?:um )?or[çc]amento[.!?]?$/i.test(limpo)) {
                const anterior = revisaoModelos;
                if (anterior?.ativo()) return abrirRevisaoModelos({ ...anterior.selecao, modelos: anterior.itens.map(item => item.modelo) },
                    { ...anterior.pedido, tipo: 'consulta' }, anterior.loja, 'orcamento');
                if (atos.length > 1) {
                    const primeira = atos[0].replace(/\s+(?:no|na|em)\s+(?:atacado|shopping)[.!?]?$/i, '');
                    const consulta = interpretar(primeira);
                    const modelos = consulta.tipo === 'atualizar' ? null : interpretarModelos(primeira, consulta);
                    if (modelos) return abrirRevisaoModelos(modelos, { ...consulta, tipo: 'consulta' }, loja, 'orcamento', atualizarEstado);
                }
            }
            const loteEquipe = /^(?:(reserve|reservar|separe)|(?:me avise|me avisa)(?: quando (?:voltarem?|voltar|chegarem?|chegar))?)\s+(.*)$/i.exec(limpo);
            if (loteEquipe) {
                const consulta = interpretar(loteEquipe[2]);
                const modelos = interpretarModelos(loteEquipe[2], consulta);
                if (modelos) return abrirRevisaoModelos(modelos, consulta, loja, loteEquipe[1] ? 'reserva' : 'alerta', atualizarEstado);
            }
            const lotes = normalizar(limpo);
            if (/\b(?:lote|varios|varias|multiplos|multiplas)\b/.test(lotes)) {
                if (loja !== lojaAtual && /\b(?:devoluc|devolv|fiado)/.test(lotes)) return mensagem('Selecione a loja antes de lançar o lote.');
                if (/\b(?:devoluc|devolv)\w*/.test(lotes)) return abrirLoteCaixa('devolucao', atualizarEstado);
                if (/\bfiado\b/.test(lotes)) return abrirLoteCaixa('fiado', atualizarEstado);
            }
            if (!navegarPeloChat(ato) && !revisarRemocaoEstoque(limpo, loja, atualizarEstado) && !prepararEntradaEstoque(limpo, loja, atualizarEstado) && !operacao.responder(alvo) && !agente.responder(alvo)) return responder(alvo, filtrosAtivos, atualizarEstado);
        }
        if (atos.length === 1) return executar(atos[0]);
        if (diagnosticoAtivo && atos.length > 1) diagnosticoAtivo.tipo = 'multiplo';
        if (!atos.length) return;
        const no = mensagem('Separei seu pedido em ' + atos.length + ' ações. Abra cada uma para conferir.');
        const botoes = atos.map((ato, i) => {
            const titulo = (i + 1) + ' · ' + ato;
            const abrir = botao('Por revisar · ' + titulo, () => {
                try {
                    let emAcompanhamento = false;
                    const revisao = executar(ato, estado => {
                        emAcompanhamento = true;
                        abrir.textContent = estado + ' · ' + titulo;
                    });
                    if (emAcompanhamento) return;
                    abrir.textContent = (revisao?.pendentes?.length ? 'Falta escolher modelo · ' : revisao?.ativo ? 'Em revisão · ' : 'Resposta aberta · ') + titulo;
                } catch {
                    abrir.textContent = 'Falhou · Tentar novamente · ' + titulo;
                    mensagem('Não foi possível abrir esta ação. Você pode tentar novamente.');
                }
            });
            return abrir;
        });
        acoes(no, ...botoes);
    }
    document.addEventListener('calvin:loja', () => { ultimoPedidoOperacional = undefined; revisaoModelos = undefined; revisoesModelos.clear(); ultimaListaVisivel = undefined; rascunhoVendaChat = undefined; });
    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (dialogo.getAttribute('aria-busy') === 'true') return;
        const texto = campo.value.trim();
        const filtrosAtivos = filtros.length > 0;
        const buscaPorFiltros = !texto && filtrosAtivos;
        const selecionados = buscaPorFiltros ? new Set(filtros.map(normalizar)) : null;
        const frase = [texto, ...filtros].filter(Boolean).join(buscaPorFiltros ? ', ' : ' ');
        if (!frase) return;
        campo.value = '';
        filtros.length = 0;
        renderizarFiltros();
        mensagem(frase, true);
        const lojaDaPergunta = lojaAtual, usuarioDaPergunta = usuarioAtual;
        const dia = diaDiagnostico.format(new Date());
        const tipo = interpretar(frase).tipo;
        const diagnostico = { loja: lojaDaPergunta, tipo: buscaPorFiltros ? 'filtros' : tipo, resultado: 'roteado' };
        dialogo.setAttribute('aria-busy', 'true');
        try {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            if (!dialogo.open || lojaAtual !== lojaDaPergunta || usuarioAtual !== usuarioDaPergunta) {
                diagnostico.resultado = 'interrompido';
                return;
            }
            diagnosticoAtivo = diagnostico;
            if (buscaPorFiltros && podeConsultar()) {
                const linhas = produtosDaLoja(lojaAtual).filter(([, p]) => selecionados.has(normalizar(p.nome)) ||
                    selecionados.has(normalizar(caminhoEstoque(p)[0])));
                if (linhas.length) mostrarConsulta(linhas, lojaAtual);
                else {
                    diagnostico.resultado = 'precisa_detalhes';
                    mensagem('Nenhum produto encontrado para os filtros selecionados.');
                }
            } else if (pedeImagem(frase)) {
                diagnostico.tipo = 'imagem';
                diagnostico.resultado = 'indisponivel';
                mensagem('A geração de imagens do Gemini no Firebase exige o plano pago Blaze. No plano grátis, você pode pedir que eu escreva a descrição ou a legenda da imagem.');
            } else encaminharPedido(frase, filtrosAtivos);
        }
        catch {
            diagnostico.resultado = 'erro';
            mensagem('Não foi possível concluir esse pedido. Tente buscar pelo tipo e modelo.');
        } finally {
            diagnosticoAtivo = undefined;
            dialogo.removeAttribute('aria-busy');
            if (usuarioAtual === usuarioDaPergunta && ['1', '2'].includes(lojaDaPergunta)) registrarDiagnostico(dia, diagnostico);
        }
        campo.focus();
        sugestoesBusca.hidden = true;
    });
})();
