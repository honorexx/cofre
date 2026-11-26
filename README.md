# Cofre · Finanças

Painel de finanças pessoais feito para o celular: saldo, lançamentos por categoria, análise de gastos, calendário, orçamentos, metas e controle das faturas de cartão de crédito (fatura atual, fechadas, parcelas e limite disponível).

## Como funciona

- **Front-end:** um único `index.html` (HTML, CSS e JS puro, animações com GSAP), instalável como app (PWA: `manifest.webmanifest` + `sw.js`).
- **API:** `api/data.js` (Vercel Function) guarda os dados no **Vercel Blob**, protegidos por PIN.
- **Sincronização:** celular e computador veem os mesmos dados; há cópia local para abrir sem internet.

## Variáveis de ambiente (Vercel)

| Nome | Para quê |
|---|---|
| `COFRE_PIN` | PIN de 4 dígitos pedido ao abrir o app |
| `COFRE_SECRET` | texto aleatório usado no caminho do arquivo de dados |
| `BLOB_READ_WRITE_TOKEN` | criado ao conectar um Blob store ao projeto |
| `COFRE_SEED` | (opcional) JSON com os dados iniciais |

Nenhum dado financeiro fica neste repositório.

## Instalar no iPhone

Abra o site no Safari → Compartilhar → **Adicionar à Tela de Início**.
