/* Controle de sessões, autorização de caixa/fiado/estoque, identificação obrigatória do operador em postos e auditoria imutável. */
(function (root) {
    'use strict';

    const DOMINIO = '@calvincell.app';
    const CONTAS_CONHECIDAS = {
        calvin:   { papel: 'admin',             lojas: ['1', '2', '3'], posto: false, rotulo: 'Administrador · todas as lojas' },
        davi:     { papel: 'admin',             lojas: ['1', '2', '3'], posto: false, rotulo: 'Administrador técnico · todas as lojas' },
        marcelo:  { papel: 'operacional_total', lojas: ['1', '2'],      posto: false, rotulo: 'Operacional total · duas lojas' },
        vitoria:  { papel: 'operacional_total', lojas: ['1', '2'],      posto: false, rotulo: 'Operacional total · duas lojas' },
        viviane:  { papel: 'operacional_total', lojas: ['1', '2'],      posto: false, rotulo: 'Operacional total · duas lojas' },
        jota:     { papel: 'caixa_basico',      lojas: ['1'],           posto: false, rotulo: 'Caixa básico · Shopping' },
        juan:     { papel: 'caixa_basico',      lojas: ['1'],           posto: false, rotulo: 'Caixa básico · Shopping' },
        laryssa:  { papel: 'caixa_basico',      lojas: ['2'],           posto: false, rotulo: 'Caixa básico · Atacado' },
        atacado:  { papel: 'posto_operacional', lojas: ['2'],           posto: true,  rotulo: 'Posto Atacado · caixa, fiado e estoque' },
        shopping: { papel: 'posto_operacional', lojas: ['1'],           posto: true,  rotulo: 'Posto Shopping · caixa, fiado e estoque' },
        chopp:    { papel: 'chopp',             lojas: ['3'],           posto: false, rotulo: 'Login do Chopp' },
    };

    const ABAS_POR_PAPEL = {
        admin: ['painel', 'estoque', 'caixa', 'fiado', 'devolucoes', 'consertos', 'pedidos', 'entregas', 'relatorios', 'funcionarios', 'inicioChopp', 'estoqueChopp', 'vendasChopp', 'vendasFeitasChopp', 'clientesChopp'],
        operacional_total: ['painel', 'estoque', 'caixa', 'fiado', 'devolucoes', 'consertos', 'pedidos', 'entregas', 'relatorios'],
        posto_operacional: ['caixa', 'fiado', 'estoque', 'entregas', 'consertos', 'devolucoes', 'pedidos'],
        caixa_basico: ['caixa', 'consertos', 'devolucoes', 'pedidos'],
        chopp: ['inicioChopp', 'estoqueChopp', 'vendasChopp', 'vendasFeitasChopp', 'clientesChopp', 'relatorios'],
    };

    let estado = {
        uid: '',
        login: '',
        email: '',
        authTime: 0,
        papel: '',
        lojas: [],
        posto: false,
        ativo: false,
        carregado: false,
        operadorPosto: null, // { id, nome, posto, loja, ts }
    };
    let vigilanciaRefs = [];

    function serverTimestamp() {
        return (root.firebase && root.firebase.database && root.firebase.database.ServerValue && root.firebase.database.ServerValue.TIMESTAMP)
            ? root.firebase.database.ServerValue.TIMESTAMP
            : { '.sv': 'timestamp' };
    }

    function novoOpId(prefixo) {
        return (prefixo || 'op') + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    }

    function diaIsoHoje(agora) {
        const d = new Date(agora == null ? Date.now() : agora);
        const z = n => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
    }

    function extrairLojas(obj, fallback) {
        if (obj && typeof obj === 'object') {
            if (Array.isArray(obj)) {
                const porValor = obj.map(String).filter(l => l === '1' || l === '2' || l === '3');
                if (porValor.length) return porValor;
                return obj.map((v, i) => (v === true ? String(i) : '')).filter(l => l === '1' || l === '2' || l === '3');
            }
            return Object.entries(obj).filter(([, v]) => v === true).map(([k]) => String(k)).filter(l => l === '1' || l === '2' || l === '3');
        }
        return Array.isArray(fallback) ? fallback.slice() : [];
    }

    function ehContaConhecida(login) {
        return Object.prototype.hasOwnProperty.call(CONTAS_CONHECIDAS, String(login || '').trim().toLowerCase());
    }

    function limparVigilancia() {
        for (const item of vigilanciaRefs) {
            try { item.ref.off('value', item.cb); } catch { /* ignora */ }
        }
        vigilanciaRefs = [];
    }

    function resetarEstado() {
        limparVigilancia();
        estado = {
            uid: '', login: '', email: '', authTime: 0, papel: '', lojas: [],
            posto: false, ativo: false, carregado: false, operadorPosto: null,
        };
    }

    async function lerAuthTime(user) {
        if (!user) return 0;
        if (typeof user.authTime === 'number' && user.authTime > 0) return user.authTime;
        if (typeof user.getIdTokenResult === 'function') {
            try {
                const res = await user.getIdTokenResult();
                const at = res?.claims?.auth_time ? Number(res.claims.auth_time) : 0;
                if (Number.isFinite(at) && at > 0) return at;
                const parsed = res?.authTime ? Math.floor(Date.parse(res.authTime) / 1000) : 0;
                if (Number.isFinite(parsed) && parsed > 0) return parsed;
            } catch { /* fallback abaixo */ }
        }
        return Math.floor(Date.now() / 1000);
    }

    async function validarSessaoServidor(db, user, authTime) {
        const [revGlobalSnap, userSessSnap] = await Promise.all([
            db.ref('sessao_controle/revogadoAntesDe').once('value').catch(() => null),
            db.ref('sessao_controle/usuarios/' + user.uid).once('value').catch(() => null),
        ]);
        const revGlobal = revGlobalSnap && revGlobalSnap.val ? Number(revGlobalSnap.val() || 0) : 0;
        const userSess = userSessSnap && userSessSnap.val ? (userSessSnap.val() || {}) : {};
        const revUser = Number(userSess.revogadoAntesDe || 0);
        const email = String(user.email || '').toLowerCase();
        if (revGlobal > 0 && authTime < revGlobal) {
            return { ok: false, motivo: 'Sessão encerrada por revogação global. Faça login novamente.' };
        }
        if (revUser > 0 && authTime < revUser) {
            return { ok: false, motivo: 'Sessão encerrada. Faça login novamente com sua credencial atualizada.' };
        }
        if (userSess.ativo === false && email !== 'davi' + DOMINIO) {
            return { ok: false, motivo: 'Esta conta foi desativada pela administração.' };
        }
        return { ok: true };
    }

    function normalizarPapel(papelBruto, fallback) {
        if (papelBruto === 'posto_caixa_basico') return 'posto_operacional';
        if (typeof papelBruto === 'string' && ABAS_POR_PAPEL[papelBruto]) return papelBruto;
        return fallback;
    }

    async function carregarPerfilServidor(db, user) {
        const email = String(user.email || '').trim().toLowerCase();
        const login = email.split('@')[0];
        const base = CONTAS_CONHECIDAS[login];
        if (!base) return { ok: false, motivo: 'Conta não reconhecida neste sistema.' };

        const authTime = await lerAuthTime(user);
        const sess = await validarSessaoServidor(db, user, authTime);
        if (!sess.ok) return sess;

        let remoto = null;
        try {
            const snap = await db.ref('acesso_controle/usuarios/' + user.uid).once('value');
            remoto = snap && snap.val ? snap.val() : null;
        } catch { remoto = null; }

        const papel = normalizarPapel(remoto && remoto.papel, base.papel);
        const ativo = remoto && typeof remoto.ativo === 'boolean' ? (email === 'davi' + DOMINIO ? true : remoto.ativo) : true;
        if (!ativo) return { ok: false, motivo: 'Acesso suspenso pela administração.' };

        let lojas;
        if (papel === 'admin') {
            lojas = ['1', '2', '3'];
        } else if (papel === 'operacional_total') {
            lojas = ['1', '2'];
        } else if (papel === 'posto_operacional') {
            lojas = login === 'atacado' ? ['2'] : ['1'];
        } else if (papel === 'chopp') {
            lojas = ['3'];
        } else {
            // caixa_basico pessoal: juan = Loja 1 (Shopping), jota = Loja 1 (Shopping), laryssa = Loja 2 (Atacado).
            const remotas = remoto ? extrairLojas(remoto.lojas, base.lojas) : base.lojas.slice();
            lojas = base.lojas.length ? remotas.filter(l => base.lojas.includes(l)) : remotas;
            if (!lojas.length && !remoto) lojas = base.lojas.slice();
        }

        estado = {
            uid: user.uid || ('uid-' + login),
            login,
            email,
            authTime,
            papel,
            lojas,
            posto: papel === 'posto_operacional',
            ativo: true,
            carregado: true,
            operadorPosto: null,
        };
        return { ok: true, perfil: { ...estado } };
    }

    function vigiarSessao(db, user, aoRevogar) {
        limparVigilancia();
        if (!user || !user.uid) return;
        const verificar = async () => {
            if (!estado.carregado || estado.uid !== user.uid) return;
            const sess = await validarSessaoServidor(db, user, estado.authTime);
            if (!sess.ok) {
                aoRevogar(sess.motivo);
                return;
            }
            try {
                const snap = await db.ref('acesso_controle/usuarios/' + user.uid).once('value');
                const rem = snap && snap.val ? snap.val() : null;
                if (rem && rem.ativo === false && estado.email !== 'davi' + DOMINIO) {
                    aoRevogar('Acesso suspenso pela administração.');
                }
            } catch {
                aoRevogar('Sessão encerrada pelo servidor. Faça login novamente.');
            }
        };
        for (const caminho of ['sessao_controle/revogadoAntesDe', 'sessao_controle/usuarios/' + user.uid, 'acesso_controle/usuarios/' + user.uid]) {
            const ref = db.ref(caminho);
            const cb = () => { void verificar(); };
            try {
                ref.on('value', cb);
                vigilanciaRefs.push({ ref, cb });
            } catch { /* ignora */ }
        }
    }

    function ehAdmin() { return estado.papel === 'admin'; }
    function ehDavi() { return estado.login === 'davi' && estado.papel === 'admin'; }
    function ehOperacionalTotal() { return estado.papel === 'operacional_total'; }
    function ehFullOp() { return estado.papel === 'admin' || estado.papel === 'operacional_total'; }
    function ehPosto() { return estado.papel === 'posto_operacional'; }
    function ehCaixaBasico() { return estado.papel === 'caixa_basico'; }
    function ehRestritoSemRelatorios() { return ehCaixaBasico() || ehPosto(); }
    function usaTurnoCaixa() { return ehCaixaBasico() || ehPosto(); }
    function semEscopoLoja() { return estado.carregado && estado.lojas.length === 0; }
    function postoAtual() { return ehPosto() ? estado.login : 'pessoal'; }
    function lojasPermitidas() { return estado.lojas.slice(); }
    function podeVerLoja(loja) { return estado.carregado && estado.lojas.includes(String(loja)); }
    function podeAbaModulo(aba) {
        if (!estado.carregado || semEscopoLoja()) return false;
        if (aba === 'backup') return podeFazerBackup();
        if (aba === 'atividades') return ehDavi();
        if (aba === 'funcionarios') return ehAdmin();
        if (aba === 'fiado' && !podeFiadoDireto()) return false;
        if (aba === 'entregas' && !podeEntregas()) return false;
        const permitidas = ABAS_POR_PAPEL[estado.papel] || [];
        return permitidas.includes(aba);
    }
    // Fiado direto e Entregas liberados para admins, operacional total e posto Atacado (Loja 2); bloqueados no Shopping e para Jota/Juan/Laryssa pessoais.
    function podeFiadoDireto() { return ehFullOp() || (ehPosto() && estado.lojas.includes('2')); }
    function podeEntregas() { return ehFullOp() || (ehPosto() && estado.lojas.includes('2')); }
    function podeFiadoNoPostoAtacado() { return false; }
    function podeVerRelatorios() { return ehFullOp() || estado.papel === 'chopp'; }
    function podeVerCustosMargem() { return ehFullOp() || estado.papel === 'chopp'; }
    function podeEditarEstoque() { return ehFullOp() || ehPosto(); }
    function podeExcluirProduto() { return ehFullOp(); }
    function podeCancelarVenda() { return ehFullOp(); }
    function podeDescontoEspecial() { return ehFullOp(); }
    function podeRetiradaDespesa() { return ehFullOp() || ehPosto(); }
    function podeReabrirCaixa() { return ehFullOp(); }
    function podeVerHistoricoFechamentos() { return ehFullOp(); }
    function podeUsarCaramelo() { return ehFullOp(); }
    function podeUsarAssistentePecas() { return ehFullOp() || ehPosto() || ehCaixaBasico(); }
    function podeGerirAcessos() { return ehAdmin(); }
    function podeFazerBackup() { return ehAdmin(); }

    function rotuloPapel(login) {
        if (login === estado.login && estado.carregado) {
            if (semEscopoLoja()) return 'Caixa básico · aguardando loja';
            return (CONTAS_CONHECIDAS[login] && CONTAS_CONHECIDAS[login].rotulo) || estado.papel;
        }
        return (CONTAS_CONHECIDAS[login] && CONTAS_CONHECIDAS[login].rotulo) || '';
    }

    function operadorPostoAtual() {
        return estado.operadorPosto ? { ...estado.operadorPosto } : null;
    }

    function definirOperadorPosto(info) {
        estado.operadorPosto = info ? { ...info } : null;
        try { document.dispatchEvent(new Event('calvin:operador')); } catch { /* ignora */ }
    }

    function limparOperadorPosto() {
        definirOperadorPosto(null);
    }

    async function encerrarOperadorPosto() {
        limparOperadorPosto();
    }

    function escHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function listarOperadoresCadastrados(funcionariosObj) {
        const mapa = funcionariosObj && typeof funcionariosObj === 'object' ? funcionariosObj : {};
        return Object.entries(mapa)
            .filter(([, f]) => f && typeof f.nome === 'string' && f.nome.trim().length > 0 && f.ativo !== false)
            .map(([id, f]) => ({
                id: String(id),
                nome: String(f.nome).trim(),
                cargo: String(f.cargo || '').trim(),
            }))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }

    // Nos postos (Atacado e Shopping — PC compartilhado): NUNCA mantém operador fixo na sessão.
    // A cada ação (caixa, fiado ou estoque), exibe escolha rápida em 1 clique ("Quem está fazendo esta ação?")
    // sem nenhum nome pré-selecionado e sem senha/PIN; após gravar, o chamador limpa imediatamente com limparOperadorPosto().
    async function garantirOperadorPosto(opts) {
        const { loja, abrirDialogo, avisar, db, funcionarios, acao } = opts || {};
        if (!ehPosto()) {
            return {
                ok: true,
                operadorId: null,
                operadorUid: estado.uid,
                operadorNome: estado.login,
                operadorEmail: estado.email,
                criadorUid: estado.uid,
                posto: 'pessoal',
            };
        }

        // Sempre começa limpo: nenhum operador pré-selecionado ou herdado da ação anterior.
        limparOperadorPosto();

        let mapaFunc = funcionarios && Object.keys(funcionarios).length ? funcionarios : null;
        if (!mapaFunc && db) {
            try {
                const snap = await db.ref('funcionarios').once('value');
                mapaFunc = (snap && snap.val ? snap.val() : null) || {};
            } catch { mapaFunc = {}; }
        }
        const lista = listarOperadoresCadastrados(mapaFunc);
        if (!lista.length) {
            const msg = 'Nenhum funcionário cadastrado na lista de operadores. Peça ao administrador para cadastrar a equipe antes de operar o posto.';
            if (avisar) avisar(msg);
            return { ok: false, erro: msg };
        }

        const postoNome = estado.login === 'atacado' ? 'Atacado' : 'Shopping';
        const opcoes = [{ v: '', r: '— Escolha seu nome —' }].concat(
            lista.map(f => ({ v: f.id, r: f.nome + (f.cargo ? ' · ' + f.cargo : '') }))
        );
        const botoesRapidos = '<div class="op-rapido-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-top:10px">' +
            lista.map(f =>
                `<button type="button" class="btn-ghost op-rapido-btn" data-operador-id="${escHtml(f.id)}" style="text-align:left;padding:10px 12px" onclick="const s=document.getElementById('dlg_operadorId');if(s){s.value=this.dataset.operadorId;document.getElementById('dlgOk').click();}"><strong>${escHtml(f.nome)}</strong>${f.cargo ? `<br><small class="muted">${escHtml(f.cargo)}</small>` : ''}</button>`
            ).join('') + '</div>';
        const r = await abrirDialogo({
            titulo: 'Quem está fazendo esta ação?',
            texto: `Posto <strong>${escHtml(postoNome)}</strong>${acao ? ` · <strong>${escHtml(acao)}</strong>` : ''}. Toque no seu nome (1 clique, sem senha/PIN). A seleção vale somente para esta ação.` + botoesRapidos,
            campos: [
                {
                    id: 'operadorId',
                    rotulo: 'Ou selecione na lista cadastrada',
                    tipo: 'select',
                    valor: '',
                    opcoes,
                },
            ],
            confirmar: 'Confirmar',
            validar: v => {
                const escolhido = lista.find(f => f.id === String(v.operadorId || ''));
                if (!escolhido) return 'Escolha quem está fazendo esta ação (nenhum nome vem pré-selecionado).';
                return '';
            },
        });
        if (!r) {
            limparOperadorPosto();
            return { ok: false, cancelado: true };
        }

        const escolhido = lista.find(f => f.id === String(r.operadorId || ''));
        if (!escolhido) {
            limparOperadorPosto();
            if (avisar) avisar('Operador inválido. Escolha um funcionário cadastrado.');
            return { ok: false, erro: 'Operador inválido.' };
        }

        const info = {
            id: escolhido.id,
            nome: escolhido.nome,
            cargo: escolhido.cargo,
            posto: estado.login,
            loja: String(loja),
            ts: Date.now(),
        };
        // Fica disponível apenas durante a gravação imediata desta operação; deve ser limpo ao finalizar.
        definirOperadorPosto(info);
        return {
            ok: true,
            operadorId: info.id,
            operadorUid: estado.uid,
            operadorNome: info.nome,
            operadorEmail: estado.email,
            criadorUid: estado.uid,
            posto: info.posto,
        };
    }

    // Escrita atômica e idempotente de fiado (dívida, pagamento ou estorno rastreável)
    // Suporta Loja 1 (Shopping) e Loja 2 (Atacado), gravando operador informado + conta autenticada + posto + loja + ts do servidor.
    async function executarMovimentoFiadoAtomico(opts) {
        const {
            dbRef, operador, clienteId, clienteAtual, tipo, acao, valor,
            forma, peca, produtoId, qtd, vendaId, vinculoId, operacaoId, posto, motivo,
        } = opts;
        const opId = operacaoId || novoOpId('fiado');
        const arred = n => Math.round((Number(n) || 0) * 100) / 100;
        const val = arred(valor);
        if (!(val > 0)) throw new Error('Valor inválido para movimentação de fiado.');
        const lojaCli = String(clienteAtual && clienteAtual.loja || '2');
        if (!clienteAtual || (lojaCli !== '1' && lojaCli !== '2')) throw new Error('Cliente de fiado inválido.');

        const histObj = clienteAtual.historico || {};
        const histLista = Array.isArray(histObj) ? histObj : Object.values(histObj);
        if (histLista.some(h => h && h.operacaoId === opId)) {
            if (opts.vendaUpdates) throw new Error('Movimento já registrado. Confira a venda.');
            return { ok: true, idempotente: true, operacaoId: opId, novoSaldo: clienteAtual.saldoDevedor || 0 };
        }
        if (vinculoId && clienteAtual.estornosAplicados && clienteAtual.estornosAplicados[vinculoId]) {
            if (opts.vendaUpdates) throw new Error('Estorno já registrado. Confira a venda.');
            return { ok: true, idempotente: true, operacaoId: clienteAtual.estornosAplicados[vinculoId], novoSaldo: clienteAtual.saldoDevedor || 0 };
        }

        const deltaSaldo = (tipo === 'pagamento' || tipo === 'estorno_divida') ? -val : val;
        const novoSaldo = arred((Number(clienteAtual.saldoDevedor) || 0) + deltaSaldo);
        if (novoSaldo < 0) {
            throw new Error('O valor ultrapassa o saldo devedor atual (' + (clienteAtual.saldoDevedor || 0) + ').');
        }

        const dataStr = new Date().toLocaleString('pt-BR');
        const diaIso = diaIsoHoje();
        const tsSrv = serverTimestamp();
        const postoVal = (posto === 'atacado' || posto === 'shopping') ? posto : 'pessoal';
        const opUid = operador.uid || estado.uid;
        const opEmail = operador.email || estado.email;
        const opNome = operador.nome || operador.operadorNome || operador.login || estado.login;
        const opIdLista = operador.operadorId || operador.id || null;
        const contaLogin = operador.contaLogin || estado.login;

        const camposOperador = {
            operadorUid: opUid,
            criadorUid: opUid,
            operadorNome: opNome,
            posto: postoVal,
            ...(opIdLista ? { operadorId: String(opIdLista) } : {}),
        };

        const entradaHist = {
            anterior: Number(clienteAtual.saldoDevedor) || 0,
            tipo,
            peca: peca || (tipo === 'pagamento' ? 'Pagamento' : tipo === 'estorno_divida' ? 'Estorno de dívida' : tipo === 'estorno_pagamento' ? 'Estorno de pagamento' : 'Ajuste'),
            valor: val,
            data: dataStr,
            ts: tsSrv,
            loja: lojaCli,
            ...camposOperador,
            operacaoId: opId,
            ...(forma ? { forma } : {}),
            ...(produtoId ? { produtoId } : {}),
            ...(qtd ? { qtd } : {}),
            ...(vendaId ? { vendaId: String(vendaId) } : {}),
            ...(vinculoId ? { vinculoId: String(vinculoId) } : {}),
            ...(motivo ? { motivo: String(motivo).slice(0, 200) } : {}),
        };

        const registroLedger = {
            clienteId,
            tipo,
            acao: acao || tipo,
            valor: val,
            peca: entradaHist.peca,
            loja: lojaCli,
            ...camposOperador,
            operadorEmail: opEmail,
            operacaoId: opId,
            ts: tsSrv,
            data: dataStr,
            ...(forma ? { forma } : {}),
            ...(vendaId ? { vendaId: String(vendaId) } : {}),
            ...(vinculoId ? { vinculoId: String(vinculoId) } : {}),
            ...(motivo ? { motivo: String(motivo).slice(0, 200) } : {}),
        };

        const updates = {};
        updates['fiado_movimentos/' + clienteId + '/' + opId] = registroLedger;
        updates['clientes_fiado/' + clienteId + '/historico/' + opId] = entradaHist;
        updates['clientes_fiado/' + clienteId + '/saldoDevedor'] = novoSaldo;
        updates['clientes_fiado/' + clienteId + '/atualizadoEm'] = tsSrv;
        updates['clientes_fiado/' + clienteId + '/atualizadoPorUid'] = opUid;
        updates['clientes_fiado/' + clienteId + '/atualizadoPorNome'] = opNome;
        updates['clientes_fiado/' + clienteId + '/atualizadoPosto'] = postoVal;

        if (vinculoId) {
            updates['clientes_fiado/' + clienteId + '/estornosAplicados/' + vinculoId] = opId;
        }

        if (tipo === 'pagamento' || tipo === 'estorno_pagamento') {
            const formaEfetiva = forma || 'dinheiro';
            updates['caixa_turno/' + lojaCli + '/' + diaIso + '/fiado_recebimentos/' + opId] = {
                valor: tipo === 'estorno_pagamento' ? -val : val,
                forma: formaEfetiva,
                loja: lojaCli,
                ...camposOperador,
                operacaoId: opId,
                tipo: tipo === 'estorno_pagamento' ? 'estorno_recebimento_fiado' : 'recebimento_fiado',
                ts: tsSrv,
                data: dataStr,
                ...(vinculoId ? { vinculoId: String(vinculoId) } : {}),
            };
        }

        const logKey = Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        updates['logs/' + logKey] = {
            ts: tsSrv,
            data: dataStr,
            usuario: contaLogin,
            ...camposOperador,
            loja: lojaCli,
            acao: acao || ('Fiado: ' + tipo),
            detalhe: (clienteAtual.nome + ' · R$ ' + val.toFixed(2) + (forma ? ' · ' + forma : '') + ' · operador ' + opNome + ' · posto ' + postoVal + (motivo ? ' · ' + motivo : '')).slice(0, 300),
        };

        if (tipo === 'pagamento' || tipo === 'estorno_pagamento') await garantirTurnoAtivo(dbRef, lojaCli, diaIso);
        await dbRef.ref().update({ ...opts.vendaUpdates, ...updates });
        return { ok: true, idempotente: false, operacaoId: opId, novoSaldo };
    }

    async function garantirTurnoAtivo(db, loja, dia) {
        const ref = db.ref('caixa_turno_ativo/' + loja);
        const ler = async () => (await ref.once('value')).val()?.dia;
        const atual = await ler();
        if (atual === dia) return;
        if (atual > dia) throw new Error('O turno ativo é posterior à data deste aparelho.');
        try {
            await ref.set({ dia, loja, ts: serverTimestamp() });
        } catch (erro) {
            // Outro caixa pode ter aberto o turno entre a leitura e a escrita.
            if (await ler() !== dia) throw erro;
        }
    }

    function atualizarSaldoProduto(updates, id, produto, loja, quantidade) {
        const caminho = 'catalogo_caixa/' + loja + '/' + id;
        updates['produtos/' + id + '/quantidade'] = quantidade;
        if (podeEditarEstoque()) {
            if (!produto.loja && ehFullOp()) updates['produtos/' + id + '/loja'] = loja;
            updates['produtos/' + id + '/conferenciaEstoque'] = {
                anterior: produto.quantidade, saldo: quantidade, operacaoId: novoOpId('estoque'),
            };
            updates[caminho] = montarCatalogoPublico({ ...produto, quantidade, loja });
        } else {
            updates[caminho + '/quantidade'] = quantidade;
        }
    }

    function montarCatalogoPublico(p) {
        if (!p) return null;
        return {
            nome: p.nome,
            categoria: p.categoria || 'Diversos',
            quantidade: Number(p.quantidade) || 0,
            preco: Number(p.preco) || 0,
            loja: String(p.loja || '2'),
            ...(p.subcategoria ? { subcategoria: p.subcategoria } : {}),
            ...(p.linha ? { linha: p.linha } : {}),
        };
    }

    root.CalvinAcessos = {
        DOMINIO,
        CONTAS_CONHECIDAS,
        serverTimestamp,
        novoOpId,
        diaIsoHoje,
        ehContaConhecida,
        resetarEstado,
        carregarPerfilServidor,
        vigiarSessao,
        perfilAtual: () => ({ ...estado }),
        papelAtual: () => estado.papel,
        uidAtual: () => estado.uid,
        loginAtual: () => estado.login,
        postoAtual,
        ehAdmin,
        ehDavi,
        ehOperacionalTotal,
        ehFullOp,
        ehPosto,
        ehCaixaBasico,
        ehRestritoSemRelatorios,
        usaTurnoCaixa,
        semEscopoLoja,
        lojasPermitidas,
        podeVerLoja,
        podeAbaModulo,
        podeFiadoDireto,
        podeEntregas,
        podeFiadoNoPostoAtacado,
        podeVerRelatorios,
        podeVerCustosMargem,
        podeEditarEstoque,
        podeExcluirProduto,
        podeCancelarVenda,
        podeDescontoEspecial,
        podeRetiradaDespesa,
        podeReabrirCaixa,
        podeVerHistoricoFechamentos,
        podeUsarCaramelo,
        podeUsarAssistentePecas,
        podeGerirAcessos,
        podeFazerBackup,
        rotuloPapel,
        operadorPostoAtual,
        definirOperadorPosto,
        limparOperadorPosto,
        encerrarOperadorPosto,
        listarOperadoresCadastrados,
        garantirOperadorPosto,
        executarMovimentoFiadoAtomico,
        garantirTurnoAtivo,
        atualizarSaldoProduto,
        montarCatalogoPublico,
    };
})(typeof globalThis !== 'undefined' ? globalThis : window);
