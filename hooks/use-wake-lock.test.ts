import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWakeLock } from "./use-wake-lock";

const install = (request: () => Promise<unknown>) =>
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });

afterEach(() => {
  Reflect.deleteProperty(navigator, "wakeLock");
});

describe("useWakeLock", () => {
  it("segura a tela ligada só enquanto está ativo e pede de novo quando a página volta", async () => {
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ release }));
    install(request);
    const { rerender } = renderHook(({ active }) => useWakeLock(active), { initialProps: { active: true } });
    await act(async () => {});
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    expect(request).toHaveBeenCalledTimes(2);

    rerender({ active: false });
    expect(release).toHaveBeenCalled();
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("solta a trava que chega depois de a tela sair", async () => {
    const release = vi.fn(async () => undefined);
    install(async () => ({ release }));
    renderHook(() => useWakeLock(true)).unmount();
    await act(async () => {});
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("sem suporte, ou recusada, nada quebra", async () => {
    renderHook(() => useWakeLock(true)).unmount();
    install(async () => {
      throw new Error("bateria fraca");
    });
    renderHook(() => useWakeLock(true));
    await act(async () => {});
  });
});
