<!-- Arquivo gerado pelo readme-kit. Não edite aqui: altere docs/readme/ e rode "readme-kit build". -->
<div align="center">

<img src="docs/assets/banner.svg" alt="FitLog: O diário de treino que cabe no bolso. Stack: Next.js 16, React 19, TypeScript 6, Tailwind CSS 4" width="100%" />

<a href="https://dn-fitlog.vercel.app"><img src="docs/assets/btn-demo.svg" alt="Abrir o app ↗" height="46" /></a>

[![CI](https://github.com/diegonatalo/fitlog/actions/workflows/ci.yml/badge.svg)](https://github.com/diegonatalo/fitlog/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232a?style=flat-square&logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript_6-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-instal%C3%A1vel-5a0fc8?style=flat-square&logo=pwa&logoColor=white)
![Dados](https://img.shields.io/badge/dados-na_sua_conta-c6f24e?style=flat-square)
![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-16a34a?style=flat-square)

<a href="#demonstração">Demonstração</a> · <a href="#como-funciona">Como funciona</a> · <a href="#rodando-localmente">Rodando localmente</a> · <a href="#próximos-passos">Próximos passos</a>

<br />

<img src="docs/assets/shot-01.svg" alt="Tela inicial com a semana, o treino de hoje e o ritmo" width="380" />
<br />
<sub><b>Início</b></sub>

</div>

## Sobre

Registre séries, monte treinos, bata recordes, estime o gasto do cardio e veja sua evolução, com tudo salvo na sua conta e disponível em qualquer aparelho.

**Stack:** Next.js 16 · React 19 · TypeScript 6 · Tailwind CSS 4 · Better Auth · Drizzle ORM · Neon Postgres · Resend · PWA · Phosphor Icons

## Destaques

- **Funciona sem sinal.** O app abre sem conexão, a tela atualiza na hora e cada mudança vai para uma fila no aparelho, reenviada sozinha quando a conexão volta.
- **Dados isolados por conta.** Toda tabela tem chave (user_id, id) e cada Server Action confere a sessão antes de ler ou gravar.
- **Validação no servidor.** Tamanhos, faixas e limites por conta são conferidos antes de gravar, e as calorias do cardio são recalculadas no servidor.
- **Estimativas com base científica.** Equações da ACSM para calorias, 1RM de Epley e FC máxima de Tanaka ou Gulati, conforme o sexo.
- **E2E com acessibilidade.** Playwright percorre os fluxos com banco de verdade e roda o axe (WCAG 2.1 A e AA) nos temas claro e escuro.

## Funcionalidades

- **Treinos e agenda.** Agrupe exercícios em treinos (Push, Pull, Legs…), defina a ordem, ponha cada um num dia da semana e veja o treino de hoje no início.
- **Sessão ao vivo.** Um exercício por vez, séries ao lado das da sessão anterior, cronômetro do treino e observações da sessão e de cada série.
- **Timer de descanso.** Contagem regressiva de 60, 90, 120 ou 180 s depois de cada série, com vibração ao terminar.
- **Quatro tipos de carga.** Peso (kg), placas, peso corporal (com carga extra opcional) e tempo. A última série já vem preenchida: você só ajusta o que mudou.
- **Calculadora de cardio.** Velocidade, inclinação e tempo na esteira viram calorias, FC estimada e zona de esforço, com o perfil de Ajustes (com consentimento).
- **Comparador de esteira.** Gráfico com as curvas de 0%, 6%, 12% e 18% de inclinação (e a sua), em calorias ou FC, para ver o efeito de cada mudança.
- **Recordes e evolução.** Aviso de recorde na hora, 1RM estimado, gráfico da melhor carga por dia e Progresso com volume semanal, consistência e recordes.
- **Biblioteca e histórico.** 70 exercícios com busca, filtro por músculo e melhor marca; histórico de treinos e cardio com duração, séries, anotações e edição.
- **Conta.** E-mail e senha, confirmados por link. Em Ajustes: tema, mudar o nome, baixar os dados, sair, apagar os dados ou excluir a conta.

## Demonstração

<div align="center">

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/shot-02.svg" alt="Treino em andamento com a tabela de séries e o descanso" width="100%" /><br />
      <sub><b>Sessão ao vivo</b></sub></td>
    <td align="center" width="33%"><img src="docs/assets/shot-03.svg" alt="Agenda do mês com o painel para planejar o dia" width="100%" /><br />
      <sub><b>Agenda</b></sub></td>
    <td align="center" width="33%"><img src="docs/assets/shot-04.svg" alt="Recorde, gráfico e registros de um exercício" width="100%" /><br />
      <sub><b>Evolução do exercício</b></sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/shot-05.svg" alt="Volume semanal, consistência e recordes recentes" width="100%" /><br />
      <sub><b>Progresso</b></sub></td>
    <td align="center" width="33%"><img src="docs/assets/shot-06.svg" alt="Biblioteca de exercícios agrupada por músculo" width="100%" /><br />
      <sub><b>Biblioteca</b></sub></td>
    <td align="center" width="33%"><img src="docs/assets/shot-07.svg" alt="Histórico de treinos concluídos" width="100%" /><br />
      <sub><b>Histórico</b></sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/shot-08.svg" alt="Calculadora de esteira com calorias, frequência cardíaca e zona" width="100%" /><br />
      <sub><b>Calculadora de cardio</b></sub></td>
    <td align="center" width="33%"><img src="docs/assets/shot-09.svg" alt="Ajustes com conta, tema e perfil" width="100%" /><br />
      <sub><b>Ajustes e perfil</b></sub></td>
  </tr>
</table>

</div>

## Como funciona

| Conceito | Regra |
|---|---|
| **Recorde** | Uma série é recorde quando a carga supera todas as anteriores do mesmo exercício e equipamento (nas séries registradas antes de haver equipamento, do mesmo tipo de carga). A primeira série nunca conta. |
| **1RM estimado** | Fórmula de Epley (`carga × (1 + reps / 30)`; com 1 repetição, a própria carga), arredondada para 0,5 kg. Vale a maior estimativa entre as séries em kg do equipamento com até 12 repetições (acima disso a fórmula exagera), não a da série mais pesada: 90 kg × 10 (120 kg) supera 100 kg × 1 (100 kg). |
| **Volume** | Soma de `carga × repetições` só das séries em kg: placas, peso corporal (mesmo com carga extra) e tempo não entram. O Início soma os últimos 7 dias e compara com os 7 anteriores; o Progresso soma por semana, de segunda a domingo, e compara a semana atual com o mesmo trecho da anterior. |
| **Sessão** | Só uma sessão pode estar ativa por vez. No treino livre, os exercícios são escolhidos na hora, um a um. Um exercício tirado do treino no meio da sessão continua nela se já tem série. Descartar apaga as séries dela, finalizar manda para o histórico (sem nenhuma série, o app pergunta se é para descartar). Até 24 horas depois do término dá para reabrir o treino, com as mesmas séries, se não houver outro em andamento; o horário de término pode ser corrigido a qualquer momento. |
| **Exercício por tempo** | Registrado em minutos e segundos, até 180 minutos por série. |
| **Descanso** | Começa quando uma série é salva. Ao recarregar a página, continua do horário da última série, a não ser que tenha acabado ou sido pulado. Durante a contagem, a tela fica ligada nos navegadores com a Screen Wake Lock API. |
| **Calorias do cardio** | Equações metabólicas da ACSM para caminhada (abaixo de 8 km/h) e corrida (a partir de 8 km/h), que estimam o consumo de O₂ pela velocidade e inclinação. O gasto sai de `O₂ × peso × 5 kcal/L × tempo`. |
| **FC estimada** | Esforço como fração da reserva de FC: VO₂máx de Uth–Sørensen e FC de repouso fixa em 70 bpm. FC máxima de Tanaka (`208 − 0,7 × idade`) para homens e de Gulati (`206 − 0,88 × idade`) para mulheres. |
| **Zonas** | Cinco zonas pela reserva de FC: muito leve (<40%), leve, moderada, intensa (≥80%) e máxima (≥90%). |

> [!NOTE]
> As estimativas do cardio são médias populacionais, com margem de erro de 10–20%, e não substituem orientação profissional.

## Rodando localmente

Requer [Node.js](https://nodejs.org) 24 ou mais novo, [pnpm](https://pnpm.io) e um banco Postgres (uma branch `dev` no [Neon](https://neon.tech) serve).

```bash
git clone https://github.com/diegonatalo/fitlog.git
cd fitlog
pnpm install
cp .env.example .env.local   # preencha DATABASE_URL e BETTER_AUTH_SECRET
pnpm db:migrate              # cria as tabelas no banco do .env.local
pnpm dev                     # http://localhost:3000
```

Para testar no celular, abra o endereço de rede que o `pnpm dev` mostra (o IP da sua máquina) na mesma rede Wi-Fi.

| Comando | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento |
| `pnpm build` | Checa os tipos e gera o build de produção em `.next/` |
| `pnpm start` | Serve o build de produção (o service worker só roda nele) |
| `pnpm lint` | Roda o ESLint |
| `pnpm test` | Roda os testes (Vitest) |
| `pnpm test:coverage` | Roda os testes e gera o relatório de cobertura |
| `pnpm test:e2e` | Roda os testes de ponta a ponta (Playwright) |
| `pnpm db:generate` | Gera uma migração SQL em `drizzle/` depois de mudar `lib/db/schema.ts` |
| `pnpm db:migrate` | Aplica as migrações pendentes no banco do `.env.local` |

### Variáveis de ambiente

Veja [`.env.example`](.env.example).

<details>
<summary>Ver as 6 variáveis</summary>

| Variável | Descrição | Se não definir |
|---|---|---|
| `DATABASE_URL` | URL do Postgres, com pooler. Em desenvolvimento, use uma branch `dev`, nunca a de produção, num banco com nome terminado em `_dev` ou `_dev_test` (Postgres no `localhost` passa com qualquer nome; senão o `pnpm dev`, o E2E e as migrações param). | O app não abre |
| `DATABASE_URL_UNPOOLED` | URL sem pooler, usada pelas migrações. | As migrações usam a `DATABASE_URL` |
| `BETTER_AUTH_SECRET` | Segredo que assina os cookies de sessão. Gere com `openssl rand -base64 32`, um por ambiente. | Em produção, o login e o app dão erro |
| `BETTER_AUTH_URL` | Endereço do site em desenvolvimento e nos testes, sem barra no final. Na Vercel não precisa: vale o `SITE_URL`. | Better Auth deduz pela requisição e avisa no log |
| `RESEND_API_KEY` | Chave do [Resend](https://resend.com) (permissão "Sending access"), para os e-mails de confirmação e de troca de senha, enviados por `nao-responda@mail.diegonatalo.dev`. | Em desenvolvimento, o e-mail (com o link) aparece no terminal do `pnpm dev`; na Vercel, o cadastro e o "esqueci minha senha" dão erro |
| `NEXT_PUBLIC_SITE_URL` | URL pública do site, usada no `canonical`, nas tags Open Graph, no `robots.txt` e no `sitemap.xml`. Sem barra no final. | Usa `https://dn-fitlog.vercel.app` |

</details>

### Testes

```bash
pnpm test
```

Usa [Vitest](https://vitest.dev). Os testes cobrem a calculadora de cardio, as estatísticas e recordes de carga, a normalização e o schema dos dados, o store (com a persistência simulada), as ações de sessão (com o banco simulado), a releitura dos dados, o service worker, a fila de salvamentos e a junção das mudanças de dois aparelhos, a conversão entre linhas do banco e registros do app, a validação dos formulários de login, os e-mails da conta e os formatadores de data e duração.

Para reexecutar ao salvar: `pnpm test:watch`.

Os testes de ponta a ponta (Playwright, em `e2e/`) abrem o app no Chromium com um banco de verdade. Cada teste cria a própria conta e percorre os fluxos inteiros:

- criar conta e confirmar pelo link do e-mail, entrar sem confirmar, esqueci minha senha, sair e entrar de novo com os dados no lugar, sair com mudanças não salvas, entrar de novo pelo aviso de sessão expirada, senha errada, e-mail repetido, uma conta não ver os dados de outra, excluir a conta;
- montar um treino e registrar uma série, recarregar no meio do treino, salvar sem sinal, abrir o app sem sinal, continuar o treino depois de recarregar sem sinal, um treino inteiro sem sinal, apagar as telas guardadas quando a sessão acaba, outra conta entra ou os dados são apagados, dois aparelhos e duas abas na mesma conta;
- as recusas do servidor (dado inválido, registro novo antigo demais, limite de registros e de gravações) e apagar todos os dados;
- abrir todas as telas sem erros e passar o [axe](https://github.com/dequelabs/axe-core) (WCAG 2.1, níveis A e AA) nas telas principais, nos temas claro e escuro.

```bash
pnpm exec playwright install chromium   # só na primeira vez
pnpm test:e2e                           # gera o build e testa contra o banco do .env.local
```

No CI, o E2E roda contra um Postgres descartável do próprio GitHub Actions, nunca contra o Neon. Nenhum e-mail de verdade sai dos testes: o servidor grava cada um num arquivo em `.e2e-outbox/`, de onde o teste tira o link.

## Estrutura

<details>
<summary>Ver a árvore de pastas</summary>

```text
├── app/          rotas do Next (App Router): landing (/), o app em app/app/ (uma pasta por tela), /entrar, /cadastro,
│                 /recuperar-senha, /redefinir-senha, /confirmar-email, /privacidade, /termos, a API do Better Auth (api/auth), os dados da conta (api/data), robots e sitemap
├── components/   interface (log-form, rest-timer, progress-chart, auth-form…), SignedInApp (confere a sessão e carrega
│                 os dados) e StoreProvider (o estado do app, lido com useStore())
├── hooks/        use-workout-store (estado em memória, salvo por Server Actions), use-pending-storage (a fila de
│                 mudanças não salvas, uma por aba), use-data-refresh (relê os dados ao voltar para o app), use-equipment-choice (equipamento escolhido no exercício),
│                 use-focus-trap (foco preso nos diálogos), use-focus-after-remove (foco ao excluir um item de uma lista),
│                 use-media-query, use-store, use-theme, use-theme-choice,
│                 use-today, use-now, use-wake-lock (tela ligada no descanso)
├── lib/
│   ├── db/           schema do banco (Drizzle) e conexão com o Postgres
│   ├── data/         consultas, Server Actions, marcas do apagado (`deleted_records`) e conversão entre linhas
│   │                 do banco e registros do app
│   ├── auth.ts       configuração do Better Auth (e-mail e senha, confirmação e troca de senha)
│   ├── account-emails.ts  confirmação de e-mail e troca de senha no Better Auth
│   ├── email.ts      envio dos e-mails da conta pelo Resend (no terminal em desenvolvimento)
│   ├── email-templates.ts  textos dos e-mails de confirmação e de troca de senha
│   ├── auth-form.ts  validação dos formulários de entrar e criar conta
│   ├── schema.ts     schemas zod dos dados que chegam ao servidor
│   ├── validation.ts limites de tamanho, de registros e de gravações por conta e prazos da sincronização
│   ├── account-rate-limit.ts  limite de gravações por conta, contado no banco (`rate_limit`)
│   ├── save-queue.ts fila de salvamentos: ordem, novas tentativas e recusas do servidor
│   ├── account-data.ts  leitura dos dados da conta pelo navegador (/api/data)
│   ├── merge.ts      junta as mudanças feitas em dois aparelhos
│   ├── defaults.ts   treinos de exemplo de cada conta nova
│   ├── stats.ts      recordes, 1RM e série histórica
│   ├── dashboard.ts  números da tela inicial
│   ├── progress.ts   volume semanal, consistência e recordes recentes
│   ├── workout-stats.ts  tempo médio, próximo dia na agenda e sessão anterior de cada treino
│   ├── finish-time.ts  reabrir um treino recém-terminado e corrigir o término
│   ├── workout-draft.ts  rascunho do treino que está sendo montado, guardado na aba
│   ├── week.ts       a semana da tela inicial
│   ├── cardio.ts     calorias, FC estimada, zonas, comparação e dicas da esteira
│   ├── format.ts     datas, durações e cargas (vírgula decimal)
│   ├── paths.ts      rotas centralizadas
│   └── router.tsx    Link, useNavigate e useParams sobre o roteador do Next
├── types/        modelos e metadados dos tipos de carga
└── proxy.ts      sem cookie de sessão, /app redireciona para /entrar
drizzle/          migrações SQL geradas pelo drizzle-kit
e2e/              testes de ponta a ponta (Playwright)
public/           ícones, manifest, service worker e imagem Open Graph
```
> [!NOTE]
> O estado vive em um único hook (`useWorkoutStore`), servido por Context. Ele começa com os dados
> que o servidor carregou e manda cada mudança para uma Server Action, que confere a sessão e valida a entrada.

</details>

## Como adicionar um novo tipo de carga

1. Inclua o valor em `LoadType` e uma entrada em `LOAD_TYPES`, em `types/index.ts` (rótulo, unidade, passo e se tem repetições).
2. O tipo de carga vem do equipamento: inclua um valor em `Equipment` e uma entrada em `EQUIPMENT`, em `types/index.ts`, com o novo tipo em `loadType`, e associe um ícone a esse equipamento em `ICONS`, em `components/equipment-toggle.tsx`.
3. Se a unidade tiver formato especial, trate-a em `loadParts`, em `lib/format.ts`.
4. O validador em `lib/schema.ts` aceita qualquer valor de `LOAD_TYPES`, mas tira o tipo do equipamento: use o equipamento do passo 2 nos exercícios de `lib/exercises.ts`. A regra da carga e das repetições (`checkSet`, em `lib/set-input.ts`) é a mesma na tela e no servidor.

## Seus dados

Os dados ficam num banco Postgres ([Neon](https://neon.tech)), ligados à sua conta, e aparecem em qualquer aparelho em que você entrar. O login é por e-mail e senha, com [Better Auth](https://www.better-auth.com): o e-mail é confirmado por um link antes do primeiro acesso, e a senha esquecida se troca por um link que vale 1 hora. Os e-mails saem pelo [Resend](https://resend.com).

- Toda tabela do app tem chave `(user_id, id)` e cada Server Action confere a sessão antes de ler ou gravar: uma conta nunca alcança as linhas de outra.
- A tela atualiza na hora e a mudança é salva em segundo plano. Sem conexão, ela fica guardada no aparelho e é enviada de novo sozinha (recarregar a página não a perde); com a sessão expirada ou outra conta no navegador, ela espera você entrar de novo (o aviso tem o botão **Entrar**). Uma sessão vencida ou encerrada em outro aparelho não apaga o cookie durante um salvamento (`lib/keep-session-cookie.ts`): isso faria o Next redesenhar a tela e mandar a pessoa para o login no meio do treino. Sair da conta tenta enviar antes o que falta e, se não der, diz quantas mudanças se perdem e pede confirmação. Ao voltar para o app depois de um tempo fora (`REFRESH_EVERY_MS`), os dados são lidos de novo do servidor (`/api/data`), para aparecer o que mudou em outro aparelho; com algo por salvar, um campo em uso ou um diálogo aberto, a leitura espera. Toda Server Action responde com um resultado em vez de lançar exceção: uma recusa (dado inválido, conflito com outro aparelho, mudança que chegou tarde demais, conta cheia) sai da fila com um aviso para recarregar, em vez de ser repetida para sempre e travar as mudanças seguintes. Uma mudança que falha várias vezes seguidas pode ser descartada pelo aviso. Fechar a aba no meio de um salvamento pede confirmação.
- O que chega ao servidor é validado antes de ser gravado: dados inválidos são recusados, nomes, anotações e listas têm tamanho máximo (`LIMITS` em `lib/validation.ts`), e séries e cardio seguem as mesmas faixas da tela (`SET_LIMITS` e `CARDIO_LIMITS`); as calorias do cardio são recalculadas no servidor. Cada conta guarda até 50 mil séries, 5 mil sessões, 5 mil cardios e 500 treinos (`RECORD_LIMITS`): passando disso, o registro novo é recusado com um aviso na tela. E só um treino fica em andamento por conta, mesmo com dois aparelhos abertos: o que foi começado no segundo sai da tela, e as séries feitas nele ficam no histórico do exercício, sem sessão. Um treino feito e terminado inteiro sem sinal entra no histórico, com as séries, mesmo que houvesse outro em andamento. E descartar ou excluir uma sessão só vale para o que a tela mostrava: se ela terminou, foi reaberta ou ganhou séries em outro aparelho, continua salva, com um aviso.
- Login e cadastro têm limite de tentativas por IP, e cada conta tem limite de gravações (300 por minuto, `WRITE_LIMIT`), os dois contados no banco (`rate_limit`) para valer em todas as instâncias da Vercel. Passando do limite de gravações, a mudança espera e é enviada de novo. Todas as páginas saem com cabeçalhos de segurança (`lib/security-headers.ts`), entre eles o que impede abrir o site dentro de um iframe de outro site.
- No navegador ficam os cookies de sessão (um deles guarda por até um minuto uma cópia assinada da sessão, para cada salvamento não consultar o banco), a escolha de tema e, só até chegarem ao banco, as mudanças ainda não salvas, uma fila por aba (`fitlog:pending-saves:v1:<aba>`, com o id da aba em `fitlog:tab-id:v1` no `sessionStorage`): sem sinal, elas são reenviadas quando a conexão volta ou na próxima visita, e saem ao salvar, ao sair da conta ou quando outra conta entra. Também no `sessionStorage` ficam o treino que está sendo montado e ainda não foi salvo (`fitlog:workout-draft:v1`, preso à conta e ao treino em edição) e a hora em que o descanso foi pulado (`fitlog:rest-skipped:v1`), para não se perderem ao recarregar a página. Uma aba nunca grava nem reenvia a fila de outra aberta: cada uma segura uma trava (Web Locks) com o seu id, e a fila de uma aba fechada passa para outra aba aberta. Os ids do que foi apagado ficam no banco (`deleted_records`) por cerca de 2 meses (podados a cada exclusão e, no máximo uma vez por hora, ao abrir o app), e um "criar" antigo que chega depois do "apagar" é recusado em vez de trazer o registro de volta; um registro novo criado há mais de 30 dias (uma mudança que ficou um mês na fila sem sinal) também é recusado, com um aviso próprio, porque a marca do apagado pode já ter saído. O service worker guarda em cache os arquivos estáticos, as páginas públicas e, para o app abrir sem sinal, as telas do app já visitadas (`/app`, num cache à parte, `fitlog-app-v3`): elas vêm da rede quando há conexão, a cópia (que traz os dados da conta, inclusive os de saúde, se preenchidos) só é usada sem sinal ou quando a rede leva mais de 4 segundos (e aí o app lê os dados de novo assim que consegue), nunca é trocada por uma tela que falhou no servidor e é apagada ao sair ou excluir a conta, ao apagar todos os dados ou retirar o consentimento de saúde (sem sinal, na hora do pedido e de novo quando o servidor confirma), quando uma conta entra neste navegador e, se a sessão acabou, na próxima vez que o app abre com conexão. No mesmo cache, e apagada junto, fica uma cópia dos dados com cada mudança que o servidor aceitou deste aparelho: sem sinal, o app abre com ela e com a fila por cima, então recarregar no meio do treino continua o mesmo treino, mesmo que a tela guardada seja de antes dele. Nunca vão para o cache as respostas da API, os payloads `?_rsc` nem uma página com query string (os links dos e-mails levam `?token=`), a não ser a que só escolhe a aba do Histórico (`?tipo=`), que usa a cópia da própria tela, guardada sem ela.
- Peso, idade e sexo do perfil e o peso, as calorias e a FC de cada cardio são dados de saúde (LGPD, art. 11, I): o perfil só abre depois que a pessoa marca a caixa de consentimento em Ajustes, e a data fica em `user_settings.health_consent_at` (dada sem sinal, é a hora em que a caixa foi marcada, não a em que chegou: assim, retirar a autorização ainda sem sinal apaga também o que veio antes). Sem ela, o servidor recusa o perfil e o cardio. Desmarcar apaga o perfil e todos os cardios salvos. O perfil e os cardios guardados antes de existir a caixa foram apagados pela migração `0007_purge_health_without_consent`, para quem não marcou o consentimento.
- A conta guarda só o necessário pelo tempo dito na política (`lib/auth-cleanup.ts`): depois de cada login, no máximo uma vez por hora, saem as sessões e os links vencidos, as contagens de tentativas paradas há 1 dia e os cadastros sem confirmar há 7 dias. Excluir a conta apaga também o link de troca de senha.

> [!NOTE]
> Em **Ajustes**, **Baixar meus dados** gera um JSON com a conta e tudo o que está nela, lido do servidor na hora, **Mudar nome** corrige o nome, **Apagar todos os dados** limpa a conta (pedido sem sinal, apaga quando a conexão volta, e só o que existia na hora do pedido; retirar o consentimento do cardio segue a mesma regra), e **Excluir conta** (com a sua senha) apaga a conta e tudo o que está nela.
> Trocar o e-mail da conta se pede pelo contato da página de privacidade.

## Deploy

Publicado na [Vercel](https://vercel.com) em [dn-fitlog.vercel.app](https://dn-fitlog.vercel.app), com o banco no Neon (integração de Storage da Vercel).

- O script `vercel-build` aplica as migrações pendentes (`drizzle-kit migrate`, pela `DATABASE_URL_UNPOOLED`) e depois gera o build. Só a `main` é publicada (`vercel.json`), então só ela migra o banco de produção.
- Em produção, defina só `BETTER_AUTH_SECRET` (um segredo próprio, diferente do de desenvolvimento). Na Vercel, o endereço do login é o mesmo `SITE_URL` do SEO, e a `DATABASE_URL` vem da integração com o Neon.
- As funções rodam em São Paulo (`gru1`), junto do banco: é escolhido em Settings > Functions > Function Regions, na Vercel, e vale a partir do deploy seguinte. Se mudar, atualize a política de privacidade.
- O `robots.txt` e o `sitemap.xml` vêm de `app/robots.ts` e `app/sitemap.ts`. A landing fica em `/` e o app em `/app`, que pede login (os endereços antigos sem `/app` redirecionam com 308, em `lib/redirects.ts`). O sitemap lista só as páginas públicas: a landing, `/privacidade` e `/termos`.
- Ao trocar de domínio, defina `NEXT_PUBLIC_SITE_URL` (ou altere o valor padrão em `lib/site.ts`).

## Próximos passos

- [ ] Séries de aquecimento e *drop sets*
- [ ] Medidas corporais e peso ao longo do tempo
- [ ] Calculadora de cardio para outros equipamentos (bicicleta, elíptico)

## Créditos e licença

- Distribuído sob a licença **MIT**. Veja o arquivo [LICENSE](LICENSE).

<br />

<div align="center">
<sub>Feito com 💚 para treinar sem planilha.<br />
© 2026 Diego Natalo · <a href="https://diegonatalo.dev">Portfólio</a> · <a href="https://www.linkedin.com/in/diegonatalo/">LinkedIn</a> · <a href="https://github.com/diegonatalo">GitHub</a></sub>
</div>
