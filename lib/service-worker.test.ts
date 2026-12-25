// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";
import { APP_CACHE_NAME, KEPT_PAGE_ATTRIBUTE } from "@/lib/storage";

// Roda o public/sw.js de verdade com um cache e uma rede de mentira. No navegador, o
// caminho inteiro (com os redirecionamentos do Next) está em e2e/pwa-offline.spec.ts.

const ORIGIN = "https://fitlog.test";
const source = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");

type Key = string | { url: string };
const urlOf = (key: Key) => new URL(typeof key === "string" ? key : key.url, ORIGIN).href;

const page = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });

/** Uma navegação redirecionada, como o service worker a recebe: sem status, sem destino e `redirected` falso. */
const opaqueRedirect = () => {
  const response = new Response(null);
  for (const [name, value] of Object.entries({ type: "opaqueredirect", status: 0, ok: false })) {
    Object.defineProperty(response, name, { value });
  }
  return response;
};

/** O que o Next manda quando a sessão é recusada com a página já começada (components/signed-in-app.tsx). */
const streamedRedirect = (to: string) =>
  page(`<p>Carregando</p><meta id="__next-page-redirect" http-equiv="refresh" content="1;url=${to}"/>`);

const setup = () => {
  const stores = new Map<string, Map<string, Response>>();
  const open = (name: string) => {
    const store = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, store);
    const match = async (key: Key) => store.get(urlOf(key))?.clone();
    const put = async (key: Key, response: Response) => void store.set(urlOf(key), response);
    return { match, put, add: async () => undefined, addAll: async () => undefined };
  };
  const caches = {
    open: async (name: string) => open(name),
    delete: async (name: string) => stores.delete(name),
    match: async (key: Key) => {
      for (const store of stores.values()) if (store.has(urlOf(key))) return store.get(urlOf(key))!.clone();
    },
  };

  type Listener = (event: Record<string, unknown>) => void;
  const listeners = new Map<string, Listener>();
  /** A resposta da rede para cada endereço; null é ficar sem sinal. */
  let network: ((path: string) => Response) | null = null;
  runInNewContext(source, {
    self: { addEventListener: (type: string, run: Listener) => listeners.set(type, run), location: { origin: ORIGIN }, skipWaiting: () => undefined },
    caches,
    fetch: async (key: Key) => {
      if (!network) throw new TypeError("sem sinal");
      const { pathname, search } = new URL(urlOf(key));
      return network(pathname + search);
    },
    URL,
    Response,
  });

  /** Dispara um evento e espera a resposta e o que ficou no `waitUntil`. */
  const dispatch = async (type: string, event: Record<string, unknown> = {}) => {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get(type)!({
      ...event,
      waitUntil: (promise: Promise<unknown>) => work.push(promise),
      respondWith: (promise: Promise<Response>) => {
        answer = promise;
      },
    });
    const response = await answer;
    await Promise.all(work);
    return response;
  };

  return {
    online: (answer: (path: string) => Response) => {
      network = answer;
    },
    offline: () => {
      network = null;
    },
    install: () => dispatch("install"),
    visit: (path: string) => dispatch("fetch", { request: { method: "GET", mode: "navigate", url: ORIGIN + path } }),
    /** Se o service worker responde a um arquivo do site; senão, o navegador vai à rede. */
    answers: async (path: string) =>
      (await dispatch("fetch", { request: { method: "GET", mode: "cors", url: ORIGIN + path } })) !== undefined,
    kept: () => [...(stores.get(APP_CACHE_NAME)?.keys() ?? [])].map((url) => new URL(url).pathname),
  };
};

let sw: ReturnType<typeof setup>;

/** A conta A abriu duas telas do app com sinal. */
beforeEach(async () => {
  sw = setup();
  sw.online((path) => page(`conta A em ${path}`));
  await sw.visit("/app");
  await sw.visit("/app/progresso");
  expect(sw.kept()).toEqual(["/app", "/app/progresso"]);
});

it("os arquivos fixos saem do cache, mas o manifesto vem sempre da rede", async () => {
  sw.online(() => new Response("arquivo"));
  expect(await sw.answers("/icon-192.png")).toBe(true);
  // guardado, o app instalado nunca veria uma mudança nele
  expect(await sw.answers("/manifest.webmanifest")).toBe(false);
});

describe("telas do app sem sinal", () => {
  it("abre a cópia da tela, e o início no lugar de uma tela não guardada", async () => {
    sw.offline();
    expect(await (await sw.visit("/app/progresso"))?.text()).toBe("conta A em /app/progresso");
    expect(await (await sw.visit("/app/cardio"))?.text()).toBe("conta A em /app");
  });

  it("marca a cópia, para o app abrir com os dados guardados à parte; a que vem da rede não tem a marca", async () => {
    sw.online(() => page('<!DOCTYPE html><html lang="pt-BR"><body>oi</body></html>'));
    expect(await (await sw.visit("/app"))?.text()).not.toContain(KEPT_PAGE_ATTRIBUTE);
    sw.offline();
    const copy = await sw.visit("/app");
    expect(await copy?.text()).toBe(`<!DOCTYPE html><html ${KEPT_PAGE_ATTRIBUTE} lang="pt-BR"><body>oi</body></html>`);
    expect(copy?.headers.get("content-type")).toContain("text/html");
  });

  it("um erro do servidor não troca nem apaga as cópias", async () => {
    sw.online(() => new Response("erro", { status: 500, headers: { "content-type": "text/html" } }));
    await sw.visit("/app");
    sw.offline();
    expect(await (await sw.visit("/app"))?.text()).toBe("conta A em /app");
  });
});

describe("fim da sessão", () => {
  it.each(["/entrar", "/entrar?de=%2Fapp%2Fprogresso"])("chegar em %s apaga as telas guardadas", async (signIn) => {
    sw.online((path) => (path.startsWith("/app") ? opaqueRedirect() : page("entrar")));
    await sw.visit("/app/progresso");
    // o navegador segue o redirecionamento com um pedido novo
    expect(await (await sw.visit(signIn))?.text()).toBe("entrar");
    expect(sw.kept()).toEqual([]);

    // sem sinal, nada da conta A aparece
    sw.offline();
    expect((await sw.visit("/app/progresso"))?.type).toBe("error");
  });

  it("a sessão recusada com a página já começada apaga as telas e não vira cópia", async () => {
    sw.online(() => streamedRedirect("/entrar"));
    await sw.visit("/app");
    expect(sw.kept()).toEqual([]);
  });

  it("instalar o service worker sem sessão apaga as telas guardadas", async () => {
    sw.online(() => {
      const response = page("entrar");
      Object.defineProperties(response, { redirected: { value: true }, url: { value: `${ORIGIN}/entrar` } });
      return response;
    });
    await sw.install();
    expect(sw.kept()).toEqual([]);
  });

  it("a conta que entra pelo link do e-mail não herda as telas da anterior", async () => {
    sw.online(() => page("E-mail confirmado"));
    await sw.visit("/confirmar-email");
    expect(sw.kept()).toEqual([]);
  });
});

describe("o que não é fim de sessão mantém as telas", () => {
  it("um redirecionamento para outro lugar (o login de uma rede Wi-Fi)", async () => {
    sw.online(opaqueRedirect);
    await sw.visit("/app");
    expect(sw.kept()).toEqual(["/app", "/app/progresso"]);
  });

  it("abrir /entrar sem sinal", async () => {
    sw.offline();
    await sw.visit("/entrar");
    await sw.visit("/entrar?de=%2Fapp");
    expect(sw.kept()).toEqual(["/app", "/app/progresso"]);
  });

  it("um link de confirmação vencido", async () => {
    sw.online(() => page("Link vencido"));
    await sw.visit("/confirmar-email?error=TOKEN_EXPIRED");
    expect(sw.kept()).toEqual(["/app", "/app/progresso"]);
  });

  it("as páginas públicas", async () => {
    await sw.visit("/");
    await sw.visit("/privacidade");
    expect(sw.kept()).toEqual(["/app", "/app/progresso"]);
  });
});
