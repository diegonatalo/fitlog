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
