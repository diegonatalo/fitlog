import { useEffect, useRef } from "react";
import { clearAppCache } from "@/hooks/use-app-cache";
import { keepFresh } from "@/hooks/use-app-data";
import { hasOpenDialog } from "@/hooks/use-focus-trap";
import type { Store } from "@/hooks/use-workout-store";
import { REFRESH_EVERY_MS, readAccountData } from "@/lib/account-data";

/*
 * O app lê os dados ao abrir, e uma aba (ou o app instalado) pode ficar aberta por dias, com
 * outro aparelho mudando a mesma conta. Ao voltar a aparecer, a tela lê tudo de novo.
 *
 * Só com a fila de salvamentos vazia (os dados do servidor já têm tudo o que foi feito aqui) e
 * sem ninguém no meio de um preenchimento: com um campo de texto em uso ou um diálogo aberto,
 * espera terminar. Se algo mudou aqui durante a leitura, o resultado é velho e ela se repete.
 */

const TYPING = 'input:not([type="checkbox"], [type="radio"]), textarea, select';

const isBusy = () => hasOpenDialog() || document.activeElement?.matches(TYPING) === true;

type RefreshStore = Pick<Store, "canReplaceData" | "changeCount" | "replaceData" | "saving" | "outdated">;

/**
 * `fromCopy`: o app abriu com a cópia deste aparelho, que pode ser antiga; a leitura não espera
 * o intervalo. `store.outdated` cresce quando o servidor mostra que a tela ficou para trás.
 */
export const useDataRefresh = (owner: string, store: RefreshStore, fromCopy: boolean) => {
  const latest = useRef(store);
  useEffect(() => {
    latest.current = store;
  });
  /** A tela ainda não mostra o que está no servidor: relê também quando a conexão volta. */
  const behind = useRef(fromCopy);
  const wanted = useRef(fromCopy);
  const lastRead = useRef<number | null>(null);
  const tryNow = useRef(() => {});

  useEffect(() => {
    let stopped = false;
    let reading = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    lastRead.current ??= Date.now();

    const ready = () =>
      navigator.onLine && document.visibilityState === "visible" && latest.current.canReplaceData && !isBusy();

    const refresh = async () => {
      if (stopped || reading || !wanted.current || !ready()) return;
      reading = true;
      wanted.current = false;
      lastRead.current = Date.now();
      const since = latest.current.changeCount();
      const result = await readAccountData(owner);
      reading = false;
      // sem resposta: fica para a próxima vez que a tela aparecer ou a conexão voltar
      if (result === null) return;
      if (result === "signed-out") return void clearAppCache();
      if (stopped || !ready() || !latest.current.replaceData(result.data, since)) {
        wanted.current = true;
        return void refresh();
      }
      behind.current = false;
      void keepFresh(owner, result.data);
    };
    tryNow.current = () => void refresh();

    // o foco sai de um campo antes de entrar no outro: confere depois que ele assenta
    const onFocusChange = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 0);
    };
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRead.current! >= REFRESH_EVERY_MS) wanted.current = true;
      void refresh();
    };
    const onOnline = () => {
      if (behind.current) wanted.current = true;
      void refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("online", onOnline);
    document.addEventListener("focusin", onFocusChange);
    document.addEventListener("focusout", onFocusChange);
    // o app também volta a aparecer dentro da mesma página (de /privacidade, por exemplo)
    onShow();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("focusin", onFocusChange);
      document.removeEventListener("focusout", onFocusChange);
    };
  }, [owner]);

  // o que esperava a fila esvaziar
  useEffect(() => {
    if (!store.saving) tryNow.current();
  }, [store.saving]);

  useEffect(() => {
    if (store.outdated === 0) return;
    behind.current = true;
    wanted.current = true;
    tryNow.current();
  }, [store.outdated]);
};
