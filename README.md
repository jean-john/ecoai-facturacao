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

---

## Finanças (módulo novo)

Controla **todo o dinheiro da ECOAI**: o que entra, o que sai, em que conta está, com que documento, e o que se deve à Autoridade Tributária e ao INSS. Fica no separador **Finanças**.

| Ecrã | Para quê |
|---|---|
| **Resumo** | Dinheiro em cada conta, entradas e saídas do mês, despesas sem documento, impostos em atraso, próximos prazos |
| **Movimentos** | Todas as entradas, saídas e transferências, com categoria, fornecedor/NUIT, documento de suporte, IVA e fotografia anexada |
| **Extractos e banco** | Importar o extracto do FNB/BCI (CSV, Excel .xlsx ou texto copiado do PDF) e conciliar linha a linha |
| **Impostos e INSS** | Calendário de obrigações desde o início de actividade (IVA, INSS, IRPS, retenções, ISPC, Modelo 22, Modelo 20, pagamentos por conta), com estimativa do valor e registo da guia e do pagamento |
| **Pessoal e salários** | Trabalhadores, folha mensal com INSS 3 % + 4 %, IRPS, pagamento dos salários e recibos de vencimento (só administradores) |
| **Regularização** | Lista de passos para pôr a empresa em dia (AT, INSS, contabilidade, banco) e diagnóstico automático |
| **Relatórios** | Entradas e saídas por mês, resultado estimado com IRPC (regime geral) e ISPC lado a lado, despesas sem factura e **pacote mensal para o contabilista** |
| **Contas e definições** | Contas (FNB, BCI, Caixa, M-Pesa, e-Mola), saldos iniciais, categorias, regime fiscal |

### Documento de suporte de cada despesa
- **Factura / recibo** — factura, VD, recibo ou guia com NUIT do vendedor. Só estas dão IVA dedutível.
- **Comprovativo bancário** — comissões, juros, selo: o próprio extracto prova.
- **Comprovativo interno (CID)** — quando **não há factura possível** (chapa, mercado informal, trabalho ocasional). O sistema numera-o (`CID 2026/0001`), imprime-o em A4 com a declaração de quem recebeu e as assinaturas. Depois de emitido não se altera; anula-se com motivo. Prova o pagamento, mas **não é factura**: não dá IVA e a AT pode não aceitar o custo — por isso o sistema mostra a percentagem de despesas só com CID.
- **Falta o documento** — fica na lista de pendentes até se juntar o papel.

### Documentos das saídas (Documentos → Pagamentos)
A factura de uma compra é sempre emitida **pelo fornecedor**; a ECOAI guarda-a em anexo. O que a ECOAI emite para as suas saídas:
- **Comprovativo de pagamento (OP 2026/0001…)** — para qualquer pagamento: quem recebeu, NUIT, conta, valor por extenso, documento de suporte e assinaturas. Numeração sem saltos; depois de emitido, data, valor, conta e beneficiário não se alteram.
- **Comprovativo interno (CID)** — quando o vendedor não passa factura.
- **Recibo de vencimento (RV)** — nos salários, para o trabalhador assinar.

Para o OP é preciso correr de novo o `supabase/financas.sql` (versão 2).

### Ligações automáticas
- Cada **recibo (RC)** e **factura-recibo (FR)** emitido entra sozinho como entrada na conta do método de pagamento (Transferência → FNB, M-Pesa → M-Pesa, Numerário → Caixa…). Se o documento for anulado, a entrada também é.
- Ao importar um extracto, as linhas repetidas são ignoradas e as que correspondem a movimentos já registados ligam-se sozinhas. Uma entrada no banco com o valor de uma factura em aberto sugere logo “Pagamento da FT …”. Comissões e selos registam-se todos de uma vez.
- **Banco:** o FNB Moçambique não tem API pública, por isso a ligação faz-se pela importação do extracto. Se o FNB disponibilizar o serviço “Host to Host” para empresas, a importação pode ser automatizada mais tarde.

### Instalar
1. Supabase → **SQL Editor** → cole todo o `supabase/financas.sql` → **Run** (depois do `schema.sql`). Pode voltar a correr sem perder dados.
2. Confirme em **Storage** que existe o bucket privado `fin-anexos` (o script cria-o; se não conseguir, crie-o à mão como *privado*).
3. Na app: **Finanças → Contas e definições**: escolha o regime (geral ou ISPC), a data de início de actividade, se há trabalhadores, e os saldos iniciais das contas.
4. **Impostos e INSS → Gerar calendário** de cada ano desde o início de actividade.

Sem o `financas.sql`, a facturação continua a funcionar e o separador Finanças explica o que falta.

### Regras que a base de dados garante
- Movimentos sem data futura; categoria tem de ser do tipo certo (entrada/saída).
- O CID é numerado sem saltos e, depois de emitido, data, valor, conta e quem recebeu ficam fixos.
- Movimentos criados por recibos só mudam de conta/categoria/notas; corrigem-se anulando o recibo.
- Só administradores anulam movimentos, mexem nas contas e categorias e vêem pessoal e salários.
- Tudo fica na auditoria.

> As estimativas de IVA, INSS, ISPC e IRPC são apoio de gestão com as regras de 2026 (Lei 9/2025 do ISPC, Lei 10/2025 do IVA, Decreto 51/2017 do INSS). O valor a declarar é o que o contabilista apurar.

## Nota legal
O sistema segue as regras gerais de facturação do Código do IVA (numeração sequencial, NUIT do emitente e do adquirente, discriminação do IVA por taxa, motivo de isenção, inalterabilidade dos documentos emitidos). **Não é um programa certificado pela Autoridade Tributária**: se a ECOAI for obrigada a usar software certificado ou a enviar ficheiros SAF-T à AT, confirme os requisitos com o seu contabilista antes de o usar como sistema oficial. O mapa do IVA é um apoio à declaração, não a substitui.

## Estrutura
```
index.html, css/app.css, js/*.js     aplicação
config.js                            ligação ao Supabase (URL + publishable key)
logo.svg                             logótipo da ECOAI SOLUTIONS
vendor/supabase-2.119.1.js           biblioteca do Supabase (incluída, sem depender de CDN)
supabase/schema.sql                  tabelas, numeração, emissão, recibos, notas, avenças, regras de acesso, auditoria
supabase/financas.sql                módulo Finanças (contas, movimentos, CID, extractos, impostos, INSS, salários)
js/fin.js, js/fin-extracto.js, css/fin.css   ecrãs das Finanças
```
