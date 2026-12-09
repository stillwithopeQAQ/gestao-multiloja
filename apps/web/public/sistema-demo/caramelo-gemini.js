const versao = '13.4.0';
const sdk = 'https://www.gstatic.com/firebasejs/' + versao + '/';
const projeto = 'calvin-cell';
const modelo = 'gemini-3.5-flash-lite';
const instrucao = [
    'Você é o Caramelo, assistente da Calvin Cell. Converse em português do Brasil com respostas curtas.',
    'Responda perguntas gerais. Para tratar caixa, estoque, agenda ou clientes, indique as Ferramentas do Caramelo.',
    'Você não tem acesso aos dados nem pode executar ações no sistema. Nunca invente dados da loja.',
].join(' ');

export function carregarGemini(siteKey) {
    let modeloPronto;
    return async (texto, historico, interpretar = false) => {
        modeloPronto ??= iniciar(siteKey).catch(erro => { modeloPronto = undefined; throw erro; });
        const criarModelo = await modeloPronto;
        const gemini = criarModelo(interpretar);
        const resultado = await gemini.startChat({ history: historico }).sendMessage(texto);
        return resultado.response.text().trim();
    };
}

async function iniciar(siteKey) {
    const configurada = window.firebase?.apps?.find(app => app.options.projectId === projeto)?.options;
    let config = configurada;
    if (!config) {
        const resposta = await fetch('/__/firebase/init.json', { credentials: 'same-origin' });
        if (!resposta.ok) throw new Error('firebase-hosting-config');
        config = await resposta.json();
    }
    if (config.projectId !== projeto || !config.appId || !config.apiKey) throw new Error('firebase-hosting-config');

    const [{ initializeApp, getApps }, { initializeAppCheck, ReCaptchaEnterpriseProvider }, { getAI, GoogleAIBackend, getGenerativeModel }] =
        await Promise.all([
            import(sdk + 'firebase-app.js'),
            import(sdk + 'firebase-app-check.js'),
            import(sdk + 'firebase-ai.js'),
        ]);
    const nome = 'caramelo-ai';
    const app = getApps().find(item => item.name === nome) || initializeApp(config, nome);
    initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(siteKey),
        isTokenAutoRefreshEnabled: true,
    });
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    const conversa = getGenerativeModel(ai, {
        model: modelo,
        systemInstruction: instrucao,
        generationConfig: { maxOutputTokens: 320 },
    });
    const interpretacao = getGenerativeModel(ai, {
        model: modelo,
        systemInstruction: 'Reescreva em português brasileiro para revisão do funcionário. Se houver várias ações, separe-as por ponto e vírgula, cada uma iniciada por um verbo de ação. Preserve modelos, quantidades, variantes, lojas, preços e referências a resultados anteriores. Corrija apenas erros de digitação claros. Se faltar uma informação indispensável, faça uma única pergunta breve. Nunca invente dados nem diga que executou alguma ação.',
        generationConfig: { maxOutputTokens: 320 },
    });
    return interpretar => interpretar ? interpretacao : conversa;
}
