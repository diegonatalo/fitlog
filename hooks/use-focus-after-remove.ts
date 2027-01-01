import { useCallback, useEffect, useRef } from "react";

/**
 * Keeps the keyboard focus in a list when one of its items is removed: it goes to the button
 * that took the item's place, to the last one when the item was the last, or to the heading
 * when the list is empty. The dialog that removes the item cannot give the focus back, because
 * the button that opened it is gone (useFocusTrap).
 *
 * `rootRef` goes on an element that holds the list (`<li>` with a button) and, when it is
 * empty, a heading with `tabIndex={-1}`.
 */
export const useFocusAfterRemove = <T extends HTMLElement>(items: readonly unknown[]) => {
  const rootRef = useRef<T>(null);
  const removed = useRef<number | null>(null);

  useEffect(() => {
    const index = removed.current;
    if (index === null) return;
    removed.current = null;
    const buttons = rootRef.current?.querySelectorAll<HTMLElement>("li button");
    const target = buttons?.[Math.min(index, buttons.length - 1)];
    (target ?? rootRef.current?.querySelector<HTMLElement>('[tabindex="-1"]'))?.focus();
  }, [items]);

  /** Call it right before removing the item whose button is the `index`-th of the list. */
  const willRemove = useCallback((index: number) => {
    removed.current = index;
  }, []);

  return { rootRef, willRemove };
};
