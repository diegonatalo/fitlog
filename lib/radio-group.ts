import type { KeyboardEvent } from "react";

/**
 * Teclado de um grupo de botões com `role="radio"` (padrão ARIA de radiogroup): só a opção
 * escolhida entra na ordem do Tab, e as setas (mais Home e End) escolhem a vizinha e levam o
 * foco a ela. Devolve as props de cada opção, pela posição.
 */
export const radioOption =
  <T,>(values: readonly T[], value: T | null, onChange: (value: T) => void) =>
  (index: number) => {
    const selected = values.indexOf(value as T);
    return {
      // sem escolha, a primeira opção recebe o Tab
      tabIndex: index === (selected === -1 ? 0 : selected) ? 0 : -1,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        const last = values.length - 1;
        const next =
          event.key === "ArrowRight" || event.key === "ArrowDown"
            ? index === last ? 0 : index + 1
            : event.key === "ArrowLeft" || event.key === "ArrowUp"
              ? index === 0 ? last : index - 1
              : event.key === "Home"
                ? 0
                : event.key === "End"
                  ? last
                  : null;
        if (next === null) return;
        event.preventDefault();
        onChange(values[next]);
        const group = event.currentTarget.closest('[role="radiogroup"]');
        group?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
      },
    };
  };
