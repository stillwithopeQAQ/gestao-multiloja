(function (root) {
    'use strict';

    const DIA_MS = 86400000;
    const DIAS_PAGANDO_RECENTE = 15;
    const DIAS_PARADO = 30;

    function formatarBrlFiado(n) {
        return 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function histDeFiado(c) {
        if (!c || !c.historico) return [];
        return Array.isArray(c.historico) ? c.historico : Object.values(c.historico || {});
    }

    function paraCentavosFiado(v) {
        return Math.round((Number(v) || 0) * 100);
    }

    function tsDeFiado(h) {
        if (!h) return 0;
        if (h.ts !== undefined && h.ts !== null && h.ts !== '') {
            const n = Number(h.ts);
            if (Number.isFinite(n) && n > 0) return n;
        }
        const m = String(h.data || '').match(/(\d{2})\/(\d{2})\/(\d{4})(?:\D+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
        if (!m) return 0;
        const dia = +m[1], mes = +m[2], ano = +m[3];
        const hr = m[4] ? +m[4] : 0, min = m[5] ? +m[5] : 0, seg = m[6] ? +m[6] : 0;
        const d = new Date(ano, mes - 1, dia, hr, min, seg);
        if (d.getFullYear() !== ano || d.getMonth() !== mes - 1 || d.getDate() !== dia) return 0;
        return d.getTime();
    }

    function dataCurtaFiado(ts) {
        return ts ? new Date(ts).toLocaleDateString('pt-BR').slice(0, 5) : '-';
    }

    // Segunda-feira 00:00 da semana atual (domingo já conta como a semana seguinte)
    function inicioSemanaFiado(agora) {
        const d = new Date(agora == null ? Date.now() : agora);
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() + (d.getDay() === 0 ? 1 : -(d.getDay() - 1)));
        return d.getTime();
    }

    // Compra mais antiga que ainda não foi paga (pagamentos e estornos de dívida quitam as mais antigas primeiro)
    function dividaMaisAntigaFiado(hist) {
        const lista = Array.isArray(hist) ? hist : Object.values(hist || {});
        const estornados = new Set(lista.filter(h => h && h.vinculoId && (h.tipo === 'estorno_divida' || h.tipo === 'estorno_pagamento')).map(h => String(h.vinculoId)));
        let pago = lista
            .filter(h => h && (h.tipo === 'pagamento' || h.tipo === 'estorno_divida') && !(h.operacaoId && estornados.has(String(h.operacaoId))))
            .reduce((s, h) => s + Math.max(0, paraCentavosFiado(h.valor)), 0);
        const estornosPg = lista
            .filter(h => h && h.tipo === 'estorno_pagamento' && !h.vinculoId)
            .reduce((s, h) => s + Math.max(0, paraCentavosFiado(h.valor)), 0);
        pago = Math.max(0, pago - estornosPg);
        const compras = lista
            .map((h, idx) => ({ h, idx, ts: tsDeFiado(h) }))
            .filter(x => x.h && x.h.tipo !== 'pagamento' && x.h.tipo !== 'estorno_divida' && x.h.tipo !== 'estorno_pagamento' && !(x.h.operacaoId && estornados.has(String(x.h.operacaoId))))
            .sort((a, b) => {
                if (a.ts && b.ts) return a.ts - b.ts || a.idx - b.idx;
                if (a.ts) return -1;
                if (b.ts) return 1;
                return a.idx - b.idx;
            });
        for (const { h, ts } of compras) {
            const valor = Math.max(0, paraCentavosFiado(h.valor));
            const uso = Math.min(pago, valor);
            pago -= uso;
            if (valor - uso > 0) return ts > 0 ? ts : null;
        }
        return null;
    }

    function ultimoPagamentoFiado(hist, agora) {
        const ref = agora == null ? Date.now() : agora;
        const lista = Array.isArray(hist) ? hist : Object.values(hist || {});
        const estornados = new Set(lista.filter(h => h && h.tipo === 'estorno_pagamento' && h.vinculoId).map(h => String(h.vinculoId)));
        const pags = lista.filter(h => h && h.tipo === 'pagamento' && !(h.operacaoId && estornados.has(String(h.operacaoId))));
        if (!pags.length) return null;
        let ult = pags[0];
        let ultTs = tsDeFiado(ult);
        for (let i = 1; i < pags.length; i++) {
            const t = tsDeFiado(pags[i]);
            if (t > ultTs || (t === ultTs && t === 0)) {
                ult = pags[i];
                ultTs = t;
            }
        }
        return {
            ts: ultTs,
            valor: Number(ult.valor) || 0,
            dias: ultTs > 0 ? Math.max(0, Math.floor((ref - ultTs) / DIA_MS)) : null,
            data: ult.data || dataCurtaFiado(ultTs)
        };
    }

    function situacaoSemanaFiado(c, agora) {
        const ref = agora == null ? Date.now() : agora;
        const desde = dividaMaisAntigaFiado(histDeFiado(c));
        const ini = inicioSemanaFiado(ref);
        const atrasada = Number.isFinite(desde) && desde > 0 && desde < ini;
        return {
            desde,
            atrasada,
            semanas: atrasada ? Math.max(1, Math.ceil((ini - desde) / (7 * DIA_MS))) : 0
        };
    }

    function diasSemPagarFiado(c, agora) {
        const ref = agora == null ? Date.now() : agora;
        if (!c || !((Number(c.saldoDevedor) || 0) > 0.004)) return 0;
        const hist = histDeFiado(c);
        const desde = dividaMaisAntigaFiado(hist);
        if (!desde) return 0;
        const ult = ultimoPagamentoFiado(hist, ref);
        const ultTs = ult ? ult.ts : 0;
        return Math.max(0, Math.floor((ref - Math.max(ultTs, desde)) / DIA_MS));
    }

    function resumoStatusFiado(c, agora, opts) {
        const ref = agora == null ? Date.now() : agora;
        const janelaPagando = (opts && opts.diasPagandoRecente) || DIAS_PAGANDO_RECENTE;
        const hist = histDeFiado(c);
        const saldo = Number(c && c.saldoDevedor) || 0;
        const emAberto = saldo > 0.004;
        const s = emAberto ? situacaoSemanaFiado(c, ref) : { desde: null, atrasada: false, semanas: 0 };
        const ultPag = ultimoPagamentoFiado(hist, ref);
        const diasDividaAntiga = s.desde ? Math.max(0, Math.floor((ref - s.desde) / DIA_MS)) : 0;
        const diasSemPagar = emAberto ? diasSemPagarFiado(c, ref) : 0;
        const pagandoAosPoucos = emAberto && s.atrasada && ultPag !== null && ultPag.dias !== null && ultPag.dias <= janelaPagando;

        let codigo = 'quitado';
        let rotulo = 'Sem saldo devedor';
        let rotuloCurto = 'Quitado';

        if (emAberto) {
            if (!s.atrasada) {
                codigo = 'em_dia';
                rotulo = 'Em dia';
                rotuloCurto = 'Em dia';
            } else if (pagandoAosPoucos) {
                codigo = 'pagando';
                rotulo = 'Pagando aos poucos';
                rotuloCurto = 'Pagando aos poucos';
            } else {
                codigo = 'sem_pagar';
                rotulo = 'Sem pagar há ' + diasSemPagar + (diasSemPagar === 1 ? ' dia' : ' dias');
                rotuloCurto = 'Sem pagar há ' + diasSemPagar + 'd';
            }
        }

        const textoDividaAntiga = s.desde ? 'Dívida mais antiga: ' + diasDividaAntiga + 'd' : '';
        const textoUltimoPagamento = !ultPag
            ? 'Sem pagamentos'
            : ultPag.dias === null
                ? 'Último pgto: ' + formatarBrlFiado(ultPag.valor) + ' (sem data)'
                : (ultPag.dias === 0
                    ? 'Último pgto: hoje (' + formatarBrlFiado(ultPag.valor) + ')'
                    : 'Último pgto: há ' + ultPag.dias + 'd (' + formatarBrlFiado(ultPag.valor) + ')');

        return {
            codigo,
            rotulo,
            rotuloCurto,
            atrasada: s.atrasada,
            semanas: s.semanas,
            desde: s.desde,
            diasDividaAntiga,
            diasSemPagar,
            pagandoAosPoucos,
            ultimoPagamento: ultPag,
            textoDividaAntiga,
            textoUltimoPagamento
        };
    }

    const api = {
        DIAS_PAGANDO_RECENTE,
        DIAS_PARADO_FIADO: DIAS_PARADO,
        histDeFiado,
        tsDeFiado,
        inicioSemanaFiado,
        dividaMaisAntigaFiado,
        ultimoPagamentoFiado,
        situacaoSemanaFiado,
        diasSemPagarFiado,
        resumoStatusFiado
    };

    if (root) {
        Object.assign(root, api);
    }
})(typeof globalThis !== 'undefined' ? globalThis : undefined);
