# Ponte T3 Code × OpenBot — Advisor de Vendas Online (Calvin Cell)

Guia oficial da arquitetura de integração entre o agente **Advisor de Vendas Online** (rodando no **OpenBot**) e a engenharia do sistema **Calvin Cell** (rodando no **T3 Code**), respeitando todas as travas de [seguranca-automacao.md](./seguranca-automacao.md).

---

## 1. Arquitetura da Ponte

```text
[Dono / Gerência]
       │
       ▼
[OpenBot: Advisor Vendas Online (Gemini 4 Hydrogen)]
   ├──► (1) Ponte de Dados (tempo real, determinística)
   │        └─► calvin-api (Bearer Token)
   │            • POST /v1/pecas/consultar
   │            • GET  /v1/demanda-perdida/resumo
   │            • GET  /v1/precificacao/canais
   │            • POST /v1/precificacao/calcular
   │
   └──► (2) Ponte de Engenharia (mudanças de código / regras / telas)
            └─► T3 Code Webhook (T3 Connect) ou Handoff manual no chat
                • Atualiza taxas/regras em calvin-aurora/apps/api
                • Cria/evolui telas em calvin-aurora/apps/web
                • Roda test + typecheck + lint
                • Devolve [RETORNO T3 CODE -> OPENBOT]
```

### Divisão de responsabilidades
- **OpenBot (Advisor de Vendas Online):** estratégia comercial, simulações de precificação e kits, contabilidade gerencial (margem de contribuição, DRE do online, cupons/Ads), planejamento de catálogo e priorização de demanda perdida. **Não edita código nem faz deploy.**
- **T3 Code (Engenharia):** mantém o motor determinístico de precificação, endpoints da `calvin-api`, interface `calvin-aurora/apps/web`, testes automatizados e validações. **Nunca faz `firebase deploy` nem altera `regras_firebase.json`/RTDB sem autorização explícita do dono.**

---

## 2. Ponte de Dados — Endpoints da `calvin-api`

Todas as rotas `/v1/*` exigem header:
```http
Authorization: Bearer <CALVIN_API_TOKEN>
Content-Type: application/json
```

> **Segurança:** guarde `<CALVIN_API_TOKEN>` e `<T3_OPENBOT_WEBHOOK_URL>` exclusivamente nas variáveis de ambiente / Secrets do OpenBot (ou no n8n da VPS). **Nunca** escreva tokens ou URLs secretas em prompts, histórico público ou commits Git.

### 2.1 Listar canais e taxas-base
`GET /v1/precificacao/canais`

Retorna a política calibrada (`impostoPadrao: 6%`, `margemMinima: 15%`, `margemAlvo: 30%`, `margemTicketAlto: { piso: 8%, alvo: 12% }`, `estoqueMinimoParaAnunciar: 1`) e os presets cadastrados (`whatsapp_pix`, `whatsapp_debito`, `whatsapp_credito_1x` 5%, `whatsapp_cartao_10x` 12% RJ, `shopee_padrao`, `shopee_frete_gratis`, `ml_classico`, `ml_premium`).

### 2.2 Calcular precificação determinística
`POST /v1/precificacao/calcular`

Exemplo de requisição (peça custo R$ 15, preço loja R$ 30):
```json
{
  "custo": 15,
  "precoLojaFisica": 30,
  "quantidadeNoKit": 1,
  "embalagem": 1.5,
  "freteSubsidiado": 0,
  "impostoPercentual": 6,
  "margemMinima": 15,
  "margemAlvo": 30,
  "descontoPercentual": 0,
  "canais": ["whatsapp_pix", "whatsapp_debito", "whatsapp_credito_1x", "whatsapp_cartao_10x", "shopee_padrao", "shopee_frete_gratis", "ml_classico", "ml_premium"]
}
```

Você também pode enviar `canaisCustomizados` para testar taxas específicas de uma categoria ou promoção:
```json
{
  "custo": 15,
  "precoLojaFisica": 30,
  "canaisCustomizados": [
    {
      "id": "shopee_campanha",
      "nome": "Shopee Campanha 11.11",
      "taxaPercentual": 22,
      "taxaFixaPedido": 4
    }
  ]
}
```

A resposta traz, para cada canal:
- `pontoEquilibrio` (lucro R$ 0 — abaixo disso dá prejuízo)
- `precoMinimo` (menor preço permitido pela margem piso)
- `precoRecomendado` (preço alvo)
- `simulacaoPrecoLoja` (lucro real e margem vendendo ao preço da loja física, com flags `daPrejuizo` e `abaixoDoPiso`)
- `sugerirKit` e `motivoSugestaoKit` (quando a tarifa fixa consome ≥ 10% do preço recomendado)
- `requerAprovacaoHumana` (ativado automaticamente em ticket alto ≥ R$ 500 ou em caso de prejuízo)

### 2.3 Estoque e Demanda Perdida
- `POST /v1/pecas/consultar` — busca estoque disponível (`shopping`, `atacado` ou `todas`) sem nunca vazar custo/margem/atacado.
- `GET /v1/demanda-perdida/resumo?dias=7` — ranking das peças mais procuradas em falta para o Advisor priorizar compras e anúncios.

---

## 3. Ponte de Engenharia — OpenBot → T3 Code (Webhook + Handoff)

Quando o Advisor identificar necessidade de código (ex.: atualizar taxa padrão do Mercado Livre/Shopee, criar novo relatório de DRE ou nova tela), ele envia um `POST` JSON para o webhook do T3 Code (`<T3_OPENBOT_WEBHOOK_URL>`, visível em **Settings → Scheduled Tasks** no T3 Code):

```json
{
  "origem": "openbot-advisor-vendas-online",
  "tipo": "ajuste_taxa | novo_endpoint | nova_tela | bug",
  "objetivo": "Atualizar taxa da Shopee Frete Gratis para 20% + R$ 4,00 e imposto padrao para 4%",
  "formula": "Preco = (Custo + Fixos) / (1 - (TaxaCanal + Pagamento + Imposto + Margem))",
  "parametros": {
    "canal": "shopee_frete_gratis",
    "taxaPercentual": 20,
    "taxaFixaPedido": 4,
    "impostoPercentual": 4
  },
  "arquivosAlvo": [
    "calvin-aurora/apps/api/src/pricing/online-pricing.ts",
    "calvin-aurora/apps/api/tests/api.test.ts"
  ],
  "criterioAceite": "Testes Vitest, typecheck e lint passando; devolver novo contrato JSON."
}
```

O T3 Code processa o handoff em sessão limpa, valida com `test`, `typecheck` e `lint`, e devolve um bloco `[RETORNO T3 CODE -> OPENBOT]` pronto para atualizar a memória/skills do Advisor.

---

## 4. Skills Online e Integrações Recomendadas para o OpenBot

| Categoria | Skill / MCP / Conector | Para que serve no Advisor |
| --- | --- | --- |
| **Contabilidade & Planilhas** | `openaccountant/skills` (`skills.sh`) + MCP **Google Sheets / Excel (xlsx/csv)** | Fechamento mensal do online, conciliação de repasses ML/Shopee, DRE em planilha com fórmulas auditáveis |
| **Pesquisa de Concorrência** | **Parallel** (nativo OpenBot) ou **Brave / Tavily / Firecrawl MCP** | Pesquisar preços médios de peças/acessórios no Mercado Livre e Shopee para validar se o preço sugerido é competitivo |
| **Memória Persistente** | **Hindsight** (ecossistema OpenBot) | Lembrar histórico de custos, fornecedores, mudanças de taxa, campanhas passadas e regras acordadas com o dono |
| **Automação / Orquestração** | **HTTP / Webhook** + **n8n** (já disponível na VPS em `calvincell-n8n.duckdns.org`) | Disparar cálculos na `calvin-api`, acionar o webhook do T3 Code e enviar resumo semanal do online para o dono |
| **Engenharia / Fila** | **GitHub MCP** (`stillwithopeQAQ/sistemas`) | Opcional: abrir Issues estruturadas de handoff caso prefira aprovação antes de rodar no T3 Code |
| **Leitura de Documentos** | **PDF / CSV Parser** (ou visão nativa do Gemini 4 Hydrogen) | Ler notas de fornecedor e extratos de repasse de marketplaces *(mantendo trava: nunca confirmar Pix por print)* |

---

## 5. Checklist Operacional do Agente

1. **Política já calibrada:** cartão à vista `5%`, cartão parcelado `10%`, margem mínima `15%`, margem alvo `30%` (variável) e estoque mínimo para anunciar `1` unidade (reposição no mesmo dia). Assim que criar as contas do ML/Shopee e confirmar imposto/embalagem com o dono, ajustar esses campos se diferirem dos presets.
2. **Publicar `calvin-api` atualizada na VPS** (somente quando autorizado pelo dono) para expor `/v1/precificacao/canais` e `/v1/precificacao/calcular` no domínio da API.
3. **Salvar os secrets no OpenBot** (nunca no prompt):
   - `CALVIN_API_BASE_URL` (ex.: `https://calvincell.duckdns.org`)
   - `CALVIN_API_TOKEN`
   - `T3_OPENBOT_WEBHOOK_URL`
4. **Rotinas recomendadas do Advisor:**
   - **Diária:** simular novas peças/kits e revisar alertas de margem.
   - **Semanal:** consultar `/v1/demanda-perdida/resumo?dias=7` e priorizar reposição/anúncios.
   - **Mensal:** consolidar DRE simplificada do canal online (faturamento bruto → taxas/frete/imposto → CMV → lucro líquido).
