import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ConfirmDialog } from "./confirm-dialog";

const open = (focusCancel?: boolean) =>
  render(
    <ConfirmDialog
      title="Descartar?"
      description="Tudo é apagado para sempre."
      confirmLabel="Descartar"
      cancelLabel="Cancelar"
      onConfirm={() => {}}
      onCancel={() => {}}
      focusCancel={focusCancel}
    >
      <button type="button">Outra saída</button>
    </ConfirmDialog>,
  );

it("a consequência faz parte da descrição do diálogo", () => {
  open();
  expect(screen.getByRole("alertdialog", { name: "Descartar?" })).toHaveAccessibleDescription("Tudo é apagado para sempre.");
});

it("com focusCancel, o foco começa em cancelar, e não no botão que vem antes", () => {
  open(true);
  expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
});
