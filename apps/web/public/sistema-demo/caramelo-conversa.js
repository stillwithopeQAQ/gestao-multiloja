/* Gemini para conversa geral, com retorno automático ao Caramelo nativo quando limitado. */
const chaveLimite = 'calvin-caramelo-gemini-limite';
const intervaloPadrao = 2 * 60_000;

export function criarConversaCaramelo({ dialogo, mensagem, nativo, atualizarModo }) {
    const siteKey = document.querySelector('meta[name="caramelo-app-check-site-key"]')?.content.trim();
    let gemini;
    let historico = [];
    let geracao = 0;
    let ocupado = false;
    let limiteAte = lerLimite();
    let esperaLimite;
    const sessao = () => usuarioAtual + ':' + lojaAtual + ':' + geracao;
    const ativa = chave => dialogo.open && Boolean(usuarioAtual) && sessao() === chave;

    function lerLimite() {
        try { return Number(sessionStorage.getItem(chaveLimite)) || 0; }
        catch { return 0; }
    }

    function mostrarModo() {
        clearTimeout(esperaLimite);
        const restante = limiteAte - Date.now();
        atualizarModo(restante > 0 ? 'Modo nativo · Gemini limitado' : 'Conversa geral via Gemini');
        if (restante > 0) esperaLimite = setTimeout(mostrarModo, restante);
    }

    function pausarGemini(erro) {
        const detalhes = erro?.customErrorData?.errorDetails ?? erro?.errorDetails;
        const atraso = Array.isArray(detalhes) ? detalhes.map(item =>
            /^(\d+(?:\.\d+)?)s$/.exec(item?.retryDelay)?.[1]).find(Boolean) : null;
        const milissegundos = atraso ? Math.min(86_400_000, Math.max(1000, Number(atraso) * 1000)) : intervaloPadrao;
        limiteAte = Date.now() + milissegundos;
        try { sessionStorage.setItem(chaveLimite, String(limiteAte)); }
        catch { /* A pausa continua válida nesta página. */ }
        mostrarModo();
    }

    async function conversar(texto, sugerir) {
        if (!texto) { mensagem('Sobre o que você quer conversar?'); return; }
        if (!siteKey || limiteAte > Date.now()) {
            if (sugerir) mensagem('O Gemini está indisponível. Edite o pedido e tente novamente.');
            else nativo(texto);
            return;
        }
        if (ocupado) { mensagem('O Caramelo ainda está preparando uma resposta.'); return; }
        if (limiteAte) { limiteAte = 0; mostrarModo(); }
        const chave = sessao();
        ocupado = true;
        const espera = mensagem('Preparando resposta…');
        try {
            gemini ??= import('./caramelo-gemini.js')
                .then(({ carregarGemini }) => carregarGemini(siteKey))
                .catch(erro => { gemini = undefined; throw erro; });
            const gerar = await gemini;
            if (!ativa(chave)) return;
            const resposta = await gerar(texto, sugerir ? [] : historico, Boolean(sugerir));
            if (!ativa(chave)) return;
            if (sugerir) {
                if (resposta) sugerir(resposta);
                else mensagem('Preciso de mais detalhes para interpretar o pedido.');
                return;
            }
            if (resposta) {
                historico = [...historico, { role: 'user', parts: [{ type: 'text', text: texto }] },
                    { role: 'model', parts: [{ type: 'text', text: resposta }] }].slice(-8);
            }
            mensagem(resposta || 'Não recebi uma resposta para essa mensagem. Tente reformular.');
        } catch (erro) {
            const limite = erro?.status === 429 || /\b429\b|resource[\s_-]+exhausted|quota[\s_-]+exceeded|exceeded[^.]*\bquota\b/i
                .test(String(erro?.code || '') + ' ' + String(erro?.message || ''));
            if (limite) pausarGemini(erro);
            if (!ativa(chave)) return;
            if (limite && !sugerir) nativo(texto);
            else mensagem('O Gemini está indisponível agora. Você ainda pode usar as ferramentas da loja.');
        } finally {
            espera.remove();
            ocupado = false;
        }
    }

    function limparConversa() {
        geracao++;
        historico = [];
    }
    document.addEventListener('calvin:loja', limparConversa);
    dialogo.addEventListener('close', limparConversa);
    mostrarModo();
    return conversar;
}
