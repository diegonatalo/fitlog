import { ACCOUNT_HEADER } from "@/lib/auth-form";
import type { AccountData } from "@/lib/account-data";
import { loadAppData } from "@/lib/data/queries";
import { getCurrentUser } from "@/lib/session";

const headers = { "cache-control": "private, no-store" };

/**
 * Tudo o que a conta guarda, como está agora: para a tela que volta a aparecer e para
 * "Baixar meus dados". Só para a conta de quem está na tela: se outra entrou neste
 * navegador, responde como se ninguém estivesse logado.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || request.headers.get(ACCOUNT_HEADER) !== user.id) {
    return Response.json(null, { status: 401, headers });
  }
  const { id, name, email } = user;
  const body: AccountData = { account: { name, email }, data: await loadAppData(id) };
  return Response.json(body, { headers });
}
