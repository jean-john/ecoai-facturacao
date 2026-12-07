# ECOAI SOLUTIONS — Sistema de Facturação e Prestação de Serviços

Sistema web da **ECOAI SOLUTIONS, SU, SA** para emitir e controlar todos os documentos comerciais:

| Documento | Para quê |
|---|---|
| **Cotação** (CT) | Proposta de preço ao cliente |
| **Factura pró-forma** (PF) | Pedido de pagamento antes da factura (não é factura) |
| **Factura** (FT) | Venda a pagar até ao vencimento; recebe pagamentos parciais ou totais |
| **Factura-recibo** (FR) | Venda paga no acto: serve de factura e de recibo |
| **Recibo** (RC) | Gerado automaticamente ao registar um pagamento de uma factura |
| **Nota de crédito** (NC) | Corrige para menos uma factura emitida (descontos, devoluções, erros) |
| **Nota de débito** (ND) | Acrescenta valores a uma factura emitida |

### Fluxos
```
Cotação ──► Pró-forma ──► Factura ──► Recibo(s)
   │             └───────► Factura-recibo
   ├──────────────────────► Factura
   └──────────────────────► Factura-recibo
Factura ou Factura-recibo também se emitem directamente, sem cotação.
Factura ──► Nota de crédito / Nota de débito
```
Converter é um clique: as linhas, o cliente, a moeda e a referência passam para o novo documento, que pode ser ajustado antes de emitir. Cada cotação ou pró-forma só se converte uma vez.

### O que mais faz
- **Clientes** com NUIT, contactos, **conta corrente** e **extracto em PDF**.
- **Catálogo de serviços** (já vem com os serviços da ECOAI: software, sites, redes, dados e IA, formação, consultoria). Os preços ficam a zero: preencha-os em *Serviços*.
- **IVA** a 16 %, 5 % ou isento (com o motivo da isenção impresso), **descontos** por linha e **retenção na fonte**.
- **Moedas**: MZN, USD, EUR e ZAR, com câmbio e contravalor em meticais. Útil, por exemplo, para clientes estrangeiros.
- **Avenças**: manutenção, alojamento e suporte facturados todos os meses, trimestres, semestres ou anos com um clique.
- **Documentos em A4** com o logótipo, os dados da empresa, as contas bancárias (FNB e BCI), o resumo do IVA, o **valor por extenso** e as assinaturas → *Imprimir / PDF*.
- **Envio** por WhatsApp ou email com a mensagem já escrita (valor, vencimento, NIB).
- **Relatórios**: vendas por mês, por cliente, por serviço, **mapa do IVA** do mês, **dívidas por antiguidade** e recebimentos por método. Todos exportam para Excel (CSV).
- **Painel** com o facturado e o recebido no mês, o valor por receber, as facturas vencidas e as propostas pendentes.

### Regras que a base de dados garante (ninguém as contorna)
- Numeração **sequencial, sem saltos**, por tipo e por ano (`FT 2026/0001`), atribuída só na emissão. Os rascunhos não têm número.
- Um documento **emitido não se altera nem se apaga**. Ou se anula (só administradores, com motivo, e fica visível como ANULADO), ou se corrige com uma nota de crédito.
- Não se emite com data futura nem com data anterior à do último documento da mesma série.
- Um pagamento não pode ultrapassar o que está em dívida. A mesma referência de transacção não se usa duas vezes.
- Uma nota de crédito não pode ultrapassar o valor da factura que corrige.
- Não se anula uma factura que tenha recibos ou notas emitidos: anulam-se esses primeiro.
- Os dados do cliente ficam **copiados** em cada documento, por isso mudar a morada de um cliente não altera facturas antigas.
- Todas as alterações ficam na **auditoria**.

| Papel | Pode |
|---|---|
| Administrador | Tudo: anular documentos, definições, numeração, utilizadores, auditoria |
| Facturação | Clientes, serviços, todos os documentos, pagamentos, avenças (não anula) |
| Consulta | Só ver e imprimir |

---

## Instalação (cerca de 20 minutos)

| Parte | Tecnologia |
|---|---|
| Site | HTML/CSS/JS sem build, GitHub Pages |
| Base de dados, login | Supabase (PostgreSQL + Auth + Realtime), plano grátis |

### 1. Supabase
1. Crie um projecto em [supabase.com](https://supabase.com). Região sugerida: a mais próxima, por exemplo *West EU* ou *South Africa* se existir.
2. **SQL Editor → New query**: cole todo o `supabase/schema.sql` → **Run**.
3. **Authentication → URL Configuration**: em *Site URL* e *Redirect URLs* ponha o endereço do site (ex.: `https://jean-john.github.io/ecoai-facturacao/`).
4. **Authentication → Sign In / Providers → Email**: deixe *Confirm email* ligado e ponha **Minimum password length = 10**.
5. **Project Settings → API Keys**: copie o **Project URL** e a **Publishable key** (`sb_publishable_…`). **Nunca use nem partilhe a Secret key (`sb_secret_…`).**

### 2. Site
1. Ponha os dois valores no `config.js`.
2. No GitHub: **Settings → Pages** → *Deploy from a branch* → `main` / `(root)` → **Save**.
   - Se o repositório for **privado**, o GitHub Pages exige um plano pago. Alternativa gratuita: [Netlify](https://netlify.com) ou [Cloudflare Pages](https://pages.cloudflare.com) ligados ao repositório (sem comando de build, pasta `/`).

### 3. Primeira entrada
1. Abra o site → **Criar conta**. **A primeira conta fica Administrador.**
2. **Definições**: preencha o **NUIT da empresa** (obrigatório nas facturas), quem assina, confirme as contas bancárias e os câmbios.
3. **Serviços**: ponha os preços.
4. Se já emitiu facturas noutro sistema este ano: **Definições → Numeração → Alterar** e indique o último número usado.
5. Active a **verificação em dois passos** em *A minha conta*.
6. Para juntar alguém: **Utilizadores → Convidar pessoa**. A pessoa cria a conta e o administrador aprova-a e escolhe o papel.

### Actualizar
Quando houver uma versão nova do `schema.sql`, basta corrê-lo de novo no SQL Editor: acrescenta o que falta sem apagar dados.

---

## Nota legal
O sistema segue as regras gerais de facturação do Código do IVA (numeração sequencial, NUIT do emitente e do adquirente, discriminação do IVA por taxa, motivo de isenção, inalterabilidade dos documentos emitidos). **Não é um programa certificado pela Autoridade Tributária**: se a ECOAI for obrigada a usar software certificado ou a enviar ficheiros SAF-T à AT, confirme os requisitos com o seu contabilista antes de o usar como sistema oficial. O mapa do IVA é um apoio à declaração, não a substitui.

## Estrutura
```
index.html, css/app.css, js/*.js     aplicação
config.js                            ligação ao Supabase (URL + publishable key)
logo.svg                             logótipo da ECOAI SOLUTIONS
vendor/supabase-2.119.1.js           biblioteca do Supabase (incluída, sem depender de CDN)
supabase/schema.sql                  tabelas, numeração, emissão, recibos, notas, avenças, regras de acesso, auditoria
```
