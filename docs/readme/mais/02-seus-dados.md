### 🔒 Seus dados

Os dados ficam num banco Postgres ([Neon](https://neon.tech)), ligados à sua conta, e aparecem em qualquer aparelho em que você entrar. O login é por e-mail e senha, com [Better Auth](https://www.better-auth.com).

- Toda tabela do app tem chave `(user_id, id)` e cada Server Action confere a sessão antes de ler ou gravar: uma conta nunca alcança as linhas de outra.
- A tela atualiza na hora e a mudança é salva em segundo plano. Se um salvamento falhar, aparece um aviso para recarregar. Fechar a aba no meio de um salvamento pede confirmação.
- O que chega ao servidor é validado antes de ser gravado: dados inválidos são recusados, nomes, anotações e listas têm tamanho máximo (`LIMITS` em `lib/schema.ts`), e séries e cardio seguem as mesmas faixas da tela (`SET_LIMITS` e `CARDIO_LIMITS`); as calorias do cardio são recalculadas no servidor. Cada conta guarda até 50 mil séries, 5 mil sessões, 5 mil cardios e 500 treinos (`RECORD_LIMITS`): passando disso, o registro novo é recusado com um aviso na tela. E só um treino fica em andamento por conta, mesmo com dois aparelhos abertos.
- Login e cadastro têm limite de tentativas por IP, contado no banco para valer em todas as instâncias da Vercel. Todas as páginas saem com cabeçalhos de segurança (`lib/security-headers.ts`), entre eles o que impede abrir o site dentro de um iframe de outro site.
- No navegador ficam os cookies de sessão (um deles guarda por até um minuto uma cópia assinada da sessão, para cada salvamento não consultar o banco), a escolha de tema e, só até chegarem ao banco, as mudanças ainda não salvas, uma fila por aba (`fitlog:pending-saves:v1:<aba>`, com o id da aba em `fitlog:tab-id:v1` no `sessionStorage`): sem sinal, elas são reenviadas quando a conexão volta ou na próxima visita, e saem ao salvar, ao sair da conta ou quando outra conta entra. Uma aba nunca grava nem reenvia a fila de outra aberta: cada uma segura uma trava (Web Locks) com o seu id, e a fila de uma aba fechada passa para outra aba aberta. Os ids do que foi apagado ficam no banco (`deleted_records`), e um "criar" antigo que chega depois do "apagar" é recusado em vez de trazer o registro de volta. O service worker guarda em cache só arquivos estáticos e as páginas públicas, nunca as telas do app.

> [!NOTE]
> Em **Ajustes**, **Apagar todos os dados** limpa a conta, e **Excluir conta** (com a sua senha) apaga a conta e tudo o que está nela.
> Uma cópia dos dados pode ser pedida pelo contato da página de privacidade.
