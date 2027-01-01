import "server-only";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

/**
 * Sessão vencida numa Server Action não apaga o cookie. Sem isto, o `getSession` da ação
 * apagaria o cookie inválido, o `nextCookies` gravaria isso com `cookies().set`, e o Next
 * desenharia a rota de novo na mesma resposta: o layout manda para o login, e o que a pessoa
 * tinha na tela se perde. O cookie velho não abre nada (a sessão é conferida no banco) e é
 * trocado no próximo login. Renovar uma sessão válida continua gravando o cookie, e o
 * /get-session pela rota HTTP continua apagando o vencido.
 *
 * Fica imediatamente antes do `nextCookies()`, que lê os cabeçalhos depois deste plugin.
 */
export const keepSessionCookie = (): BetterAuthPlugin => ({
  id: "keep-session-cookie",
  hooks: {
    after: [
      {
        matcher: (ctx) => ctx.path === "/get-session",
        handler: createAuthMiddleware(async (ctx) => {
          // chamada pela rota HTTP: não passa pelo Next, e o cookie vencido sai normalmente
          if ("_flag" in ctx && ctx._flag === "router") return;
          if (!ctx.context.session) ctx.context.responseHeaders?.delete("set-cookie");
        }),
      },
    ],
  },
});
