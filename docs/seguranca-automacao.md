# Checklist de Segurança — Automações (IA, WhatsApp e Marketplaces)

> Ler e aplicar obrigatoriamente ao implementar backend, agentes de IA, WhatsApp ou integrações de Marketplace (Mercado Livre / Shopee).

## 1. Preço, Margem e Estoque (100% Determinístico)
- A IA **nunca** define preço final, desconto ou comissão por conta própria.
- Toda publicação/precificação passa por cálculo fixo no código: `custo + taxas marketplace + margem mínima`.
- Itens de ticket alto (ex.: iPhones) exigem trava de preço mínimo e/ou confirmação humana antes de publicar.
- Estoque compartilhado (balcão + OS + atacado + marketplace) com reserva/margem de segurança (evitar vender última unidade simultaneamente).

## 2. Credenciais e Secrets
- Chaves de IA (DeepSeek/Gemini), tokens OAuth (ML/Shopee), token do WhatsApp e credenciais `firebase-admin` ficam **exclusivamente no backend** (variáveis de ambiente / Secrets).
- Nunca colocar chaves em `calvin-aurora/apps/web` (frontend estático) nem commitar `.env` no Git.

## 3. Banco de Dados, Atacado e LGPD
- A IA **nunca** escreve queries diretas no Firebase; ela só chama funções fechadas do backend.
- Consulta de OS via WhatsApp filtra **estritamente pelo telefone do remetente** e retorna apenas o mínimo (`modelo`, `status`, `previsao`).
- Preços de **Atacado** e **custo de compra** são isolados e visíveis apenas para usuários/lojistas autenticados e aprovados.
- **Mascaramento:** nunca enviar CPF, endereço completo, chave Pix, senhas ou margem de lucro nos prompts de IA externa.

## 4. Fraude e Comandos Internos
- Bot **nunca** confirma pagamento por imagem/print de Pix — baixa financeira exige conferência humana no caixa ou confirmação oficial de gateway/banco.
- Comandos administrativos via WhatsApp (lançar caixa, alterar preço, consultar faturamento) exigem **whitelist** exata dos números dos donos/gerentes.

## 5. Webhooks, Anti-Loop e Limite de Custo
- Validar assinatura criptográfica oficial em todos os webhooks (`X-Hub-Signature-256` na Meta e validação oficial no ML/Shopee).
- Implementar *rate limit* por usuário, filtro anti-loop (ignorar mensagens do próprio número) e *debounce* (agrupar mensagens antes de chamar a IA/responder).
- Configurar **hard limit** mensal no painel da API de IA e alerta de orçamento na cloud.

## 6. Proteção de Conta e Reputação
- Não usar número principal da loja para disparo frio/em massa (especialmente fora da API Oficial).
- Em perguntas de compatibilidade técnica no Marketplace, se não houver certeza 100% na ficha do produto, encaminhar para humano em vez de responder no chute.
