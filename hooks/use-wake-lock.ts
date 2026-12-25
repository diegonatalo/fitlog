import { useEffect } from "react";

/**
 * Mantém a tela ligada enquanto `active`, onde o navegador deixa (Screen Wake Lock). O navegador
 * solta a trava quando a página some, então ela é pedida de novo quando volta. Sem suporte, ou
 * recusada (bateria fraca, por exemplo), nada muda.
 */
export const useWakeLock = (active: boolean) => {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const release = (held: WakeLockSentinel | null) => void held?.release().catch(() => undefined);
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const held = await navigator.wakeLock.request("screen");
        if (stopped) release(held);
        else lock = held;
      } catch {
        // recusada: a tela apaga como sempre
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      release(lock);
    };
  }, [active]);
};
