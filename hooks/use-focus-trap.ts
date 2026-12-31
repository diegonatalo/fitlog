import { useEffect, useRef, type RefObject } from "react";

// fora da ordem do Tab (tabindex="-1", como as opções não escolhidas de um radiogroup) não conta
const FOCUSABLE = ['button:not([disabled])', 'input:not([disabled])', 'select:not([disabled])', 'textarea:not([disabled])', 'a[href]', '[tabindex]']
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(", ");

let openDialogs = 0;

/** Whether a dialog is open on the screen (one hidden with its page does not count). */
export const hasOpenDialog = () => openDialogs > 0;

/**
 * Keeps keyboard focus inside a dialog while it is open: focuses its first
 * control (or the one marked with `data-initial-focus`), wraps Tab and Shift+Tab, closes on Escape and gives focus back to
 * the element that opened it.
 */
export const useFocusTrap = (
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
) => {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    openDialogs += 1;
    const opener = document.activeElement as HTMLElement | null;
    const start =
      ref.current?.querySelector<HTMLElement>("[data-initial-focus]") ??
      ref.current?.querySelector<HTMLElement>(FOCUSABLE);
    start?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab") return;
      const items = ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!items || items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      openDialogs -= 1;
      window.removeEventListener("keydown", onKey);
      // o botão que abriu pode ter sumido (ex.: a série removida): aí quem fechou decide o foco
      if (opener?.isConnected) opener.focus();
    };
  }, [ref]);
};
