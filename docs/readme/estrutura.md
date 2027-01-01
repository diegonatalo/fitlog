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
