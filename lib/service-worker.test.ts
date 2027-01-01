// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { Suspense, createElement, use } from "react";
import { renderToReadableStream } from "react-dom/server.edge";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { offlinePatterns } from "@/lib/paths";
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

/** Um componente que espera por `load` ao ser desenhado no servidor. */
const lazyPart = (load: () => Promise<unknown>) => {
  let loading: Promise<unknown> | undefined;
  return () => void use((loading ??= new Promise((resolve) => setTimeout(resolve, 5)).then(load)));
};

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
  let network: ((path: string) => Response | Promise<Response>) | null = null;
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
    setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
  });

  /** Dispara um evento: a resposta e, em `done`, o que ficou no `waitUntil`. */
  const start = (type: string, event: Record<string, unknown> = {}) => {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get(type)!({
      ...event,
      waitUntil: (promise: Promise<unknown>) => work.push(promise),
      respondWith: (promise: Promise<Response>) => {
        answer = promise;
      },
    });
    return { answer, done: Promise.all(work) };
  };

  const dispatch = async (type: string, event?: Record<string, unknown>) => {
    const { answer, done } = start(type, event);
    const response = await answer;
    await done;
    return response;
  };

  const navigation = (path: string) => ({ request: { method: "GET", mode: "navigate", url: ORIGIN + path } });

  return {
    online: (answer: (path: string) => Response | Promise<Response>) => {
      network = answer;
    },
    offline: () => {
      network = null;
    },
    install: () => dispatch("install"),
    visit: (path: string) => dispatch("fetch", navigation(path)),
    /** Como `visit`, sem esperar: a tela pode abrir antes de a rede responder. */
    startVisit: (path: string) => start("fetch", navigation(path)),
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

  it("a aba no endereço abre a cópia da tela, ou o início se ela não foi guardada", async () => {
    await sw.visit("/app/historico");
    sw.offline();
    expect(await (await sw.visit("/app/historico?tipo=cardio"))?.text()).toBe("conta A em /app/historico");
    expect(await (await sw.visit("/app/treinos?tipo=cardio"))?.text()).toBe("conta A em /app");
  });

  it("aberta já na aba, a tela também fica guardada, sem a aba na chave", async () => {
    await sw.visit("/app/historico?tipo=cardio");
    expect(sw.kept()).toEqual(["/app", "/app/progresso", "/app/historico"]);
    sw.offline();
    expect(await (await sw.visit("/app/historico"))?.text()).toBe("conta A em /app/historico?tipo=cardio");
  });

  it("qualquer outro parâmetro no endereço fica com a rede", async () => {
    expect(await sw.visit("/app/progresso?tipo=cardio&x=1")).toBeUndefined();
    expect(await sw.visit("/app/progresso?token=abc")).toBeUndefined();
    expect(sw.kept()).toEqual(["/app", "/app/progresso"]);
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

describe("uma parte da tela que falhou no servidor, com a página já começada", () => {
  /** O HTML do React para um app com `<Suspense>`, em que `part` é a parte lida do banco. */
  const streamed = async (part: () => unknown, digest: string) => {
    const Part = part as () => Promise<string>;
    const stream = await renderToReadableStream(
      createElement("html", null, createElement("body", null, createElement(Suspense, { fallback: "Carregando" }, createElement(Part)))),
      { onError: () => digest },
    );
    return new Response(stream).text();
  };
  const later = () => new Promise((resolve) => setTimeout(resolve, 5));

  const fail = () => {
    throw new Error("banco fora do ar");
  };

  it.each([
    ["logo ao desenhar", fail],
    ["depois da casca", lazyPart(async () => fail())],
  ])("%s: não troca a cópia boa", async (_, part) => {
    const html = await streamed(part, "123456");
    expect(html).toContain("123456");
    sw.online(() => page(html));
    await sw.visit("/app");
    sw.offline();
    expect(await (await sw.visit("/app"))?.text()).toBe("conta A em /app");
  });

  it("uma parte deixada para o navegador desenhar não é falha", async () => {
    const html = await streamed(lazyPart(later), "x");
    const bailout = '<template data-dgst="BAILOUT_TO_CLIENT_SIDE_RENDERING"></template>';
    sw.online(() => page(html + bailout));
    await sw.visit("/app");
    sw.offline();
    expect(await (await sw.visit("/app"))?.text()).toContain("BAILOUT_TO_CLIENT_SIDE_RENDERING");
  });
});

describe("com sinal fraco", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** A rede só responde quando o teste manda. */
  const slowNetwork = () => {
    let arrive: (response: Response) => void = () => {};
    sw.online(() => new Promise<Response>((resolve) => (arrive = resolve)));
    return (response: Response) => arrive(response);
  };

  it("passado o prazo, a cópia abre, e a resposta que chega depois fica guardada", async () => {
    const arrive = slowNetwork();
    const { answer, done } = sw.startVisit("/app/progresso");
    await vi.advanceTimersByTimeAsync(4000);
    expect(await (await answer)?.text()).toBe("conta A em /app/progresso");
    arrive(page("mais nova"));
    await done;
    sw.offline();
    expect(await (await sw.visit("/app/progresso"))?.text()).toBe("mais nova");
  });

  it("dentro do prazo, vale a rede", async () => {
    const arrive = slowNetwork();
    const { answer } = sw.startVisit("/app");
    await vi.advanceTimersByTimeAsync(3000);
    arrive(page("da rede"));
    expect(await (await answer)?.text()).toBe("da rede");
  });

  it("sem cópia da tela, continua esperando a rede em vez de abrir outra", async () => {
    const arrive = slowNetwork();
    const { answer } = sw.startVisit("/app/cardio");
    await vi.advanceTimersByTimeAsync(20_000);
    arrive(page("cardio"));
    expect(await (await answer)?.text()).toBe("cardio");
  });

  it.each(offlinePatterns)("%s, que o app desenha pelo endereço, abre pelo início", async (pattern) => {
    slowNetwork();
    const { answer } = sw.startVisit(pattern.replace(":id", "abc"));
    await vi.advanceTimersByTimeAsync(4000);
    expect(await (await answer)?.text()).toBe("conta A em /app");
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
