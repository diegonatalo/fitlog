"use client";

import { useId, useState } from "react";
import { PencilSimpleIcon, SignOutIcon, UserCircleIcon } from "@phosphor-icons/react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { clearAppCache } from "@/hooks/use-app-cache";
import { useAccount, useStore } from "@/hooks/use-store";
import { clearPendingSaves, countPendingSaves } from "@/hooks/use-pending-storage";
import { authClient } from "@/lib/auth-client";
import { clearWorkoutDraft } from "@/lib/workout-draft";
import { ACCOUNT_HEADER, NAME_MAX, deleteErrorMessage } from "@/lib/auth-form";

/**
 * Navegação completa de propósito, não `router.push`: descarta o store e o
 * cache do roteador, para nada da conta ficar na memória da aba depois de sair.
 */
// Ao sair ou excluir a conta, nada do que não foi salvo fica no aparelho, nem as
// telas do app guardadas para abrir sem sinal (public/sw.js).
const leave = async () => {
  clearPendingSaves();
  clearWorkoutDraft();
  await clearAppCache();
  window.location.assign(new URL("/", window.location.origin));
};

export const AccountSection = () => {
  const passwordId = useId();
  const nameId = useId();
  const account = useAccount();
  const store = useStore();
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Sair com mudanças que não chegaram ao servidor: quantas, e de onde. */
  const [unsaved, setUnsaved] = useState<{ count: number; everywhere: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [password, setPassword] = useState("");
  const [editName, setEditName] = useState(false);
  const [name, setName] = useState(account.name);
  const trimmedName = name.trim();

  const closeDelete = () => {
    setConfirmDelete(false);
    setPassword("");
  };

  /**
   * Sai da conta. `everywhere` encerra antes as sessões dos outros aparelhos (um celular
   * perdido, um computador emprestado); com o cache da sessão, elas caem em até 1 minuto.
   */
  const signOut = async (everywhere = false) => {
    setPending(true);
    setError(null);
    const others = everywhere ? await authClient.revokeOtherSessions().catch(() => ({ error: true })) : { error: null };
    const { error } = others.error ? others : await authClient.signOut().catch(() => ({ error: true }));
    if (error) {
      setPending(false);
      setError("Não foi possível sair. Verifique sua conexão e tente de novo.");
      return;
    }
    store.dropPending();
    await leave();
  };

  /** Sair apaga deste aparelho o que não foi salvo: tenta enviar antes e, se sobrar, pergunta. */
  const askSignOut = async (everywhere = false) => {
    if (pending) return;
    setPending(true);
    setError(null);
    setSaving(true);
    const left = await store.savePending();
    setSaving(false);
    const count = Math.max(left, countPendingSaves(account.id));
    if (count === 0) return signOut(everywhere);
    setPending(false);
    setUnsaved({ count, everywhere });
  };

  /** Corrige o nome (LGPD, art. 18, III). Recarrega para a tela mostrar o nome novo. */
  const saveName = async () => {
    setEditName(false);
    setPending(true);
    setError(null);
    const fail = (message: string) => {
      setPending(false);
      setError(message);
    };
    // uma aba antiga não muda o nome de outra conta que entrou depois neste navegador
    const current = await authClient.getSession().catch(() => null);
    if (current?.data?.user.id !== account.id) return fail("Esta aba é de outra conta. Recarregue a página.");
    const { error } = await authClient.updateUser({ name: trimmedName }).catch(() => ({ error: true }));
    if (error) return fail("Não foi possível mudar o nome. Verifique sua conexão e tente de novo.");
    window.location.reload();
  };

  const deleteAccount = async () => {
    const typed = password;
    closeDelete();
    setPending(true);
    setError(null);
    const { error } = await authClient
      .deleteUser({ password: typed, fetchOptions: { headers: { [ACCOUNT_HEADER]: account.id } } })
      .catch(() => ({ error: { code: "NETWORK" } }));
    if (error) {
      setPending(false);
      setError(deleteErrorMessage(error.code));
      return;
    }
    store.dropPending();
    await leave();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-13 shrink-0 place-items-center rounded-[18px] bg-accent text-xl font-extrabold text-accent-foreground font-stretch-expanded">
          {account.name.trim().charAt(0).toUpperCase() || <UserCircleIcon size={28} weight="fill" />}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold">{account.name}</p>
          <p className="truncate text-sm text-muted-foreground">{account.email}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          setName(account.name);
          setEditName(true);
        }}
        disabled={pending}
        className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-input font-bold hover:bg-muted disabled:opacity-60"
      >
        <PencilSimpleIcon size={18} weight="bold" /> Mudar nome
      </button>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => askSignOut()}
          aria-disabled={pending || undefined}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-input font-bold hover:bg-muted aria-disabled:opacity-60"
        >
          <SignOutIcon size={20} weight="bold" /> Sair
        </button>
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          disabled={pending}
          className="h-12 rounded-2xl bg-destructive/15 font-bold text-destructive hover:bg-destructive/25 disabled:opacity-60"
        >
          Excluir conta
        </button>
      </div>
      <button
        type="button"
        onClick={() => askSignOut(true)}
        aria-disabled={pending || undefined}
        className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-input font-bold hover:bg-muted aria-disabled:opacity-60"
      >
        <SignOutIcon size={20} weight="bold" /> Sair de todos os aparelhos
      </button>
      <p role="status" className="text-sm text-muted-foreground empty:-mt-3">
        {saving && store.saving ? "Salvando suas últimas mudanças antes de sair…" : null}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      {unsaved && (
        <ConfirmDialog
          title="Sair sem salvar?"
          description={`${
            unsaved.count === 1 ? "1 mudança ainda não foi salva" : `${unsaved.count} mudanças ainda não foram salvas`
          } na sua conta. Se você sair agora, ${
            unsaved.count === 1 ? "ela é apagada" : "elas são apagadas"
          } deste aparelho. Para não perder nada, continue na conta até tudo ser salvo.`}
          confirmLabel="Sair e perder"
          cancelLabel="Continuar na conta"
          onConfirm={() => {
            setUnsaved(null);
            void signOut(unsaved.everywhere);
          }}
          onCancel={() => setUnsaved(null)}
        />
      )}
      {editName && (
        <ConfirmDialog
          title="Mudar o nome"
          description="O nome aparece no app e nos e-mails da conta. Para trocar o e-mail, escreva para o contato da página de Privacidade."
          confirmLabel="Salvar nome"
          cancelLabel="Cancelar"
          onConfirm={saveName}
          onCancel={() => setEditName(false)}
          confirmDisabled={!trimmedName || trimmedName.length > NAME_MAX || trimmedName === account.name}
        >
          <label htmlFor={nameId} className="text-sm font-semibold">
            Nome
          </label>
          <input
            id={nameId}
            type="text"
            autoComplete="name"
            maxLength={NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 h-13 w-full rounded-2xl border border-field bg-background px-4"
          />
        </ConfirmDialog>
      )}
      {confirmDelete && (
        <ConfirmDialog
          title="Excluir sua conta?"
          description="A conta e todos os treinos, séries, sessões e dados do cardio são apagados para sempre. Essa ação não pode ser desfeita."
          confirmLabel="Excluir conta"
          cancelLabel="Cancelar"
          onConfirm={deleteAccount}
          onCancel={closeDelete}
          confirmDisabled={!password}
        >
          <label htmlFor={passwordId} className="text-sm font-semibold">
            Sua senha
          </label>
          <input
            id={passwordId}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1.5 h-13 w-full rounded-2xl border border-field bg-background px-4"
          />
        </ConfirmDialog>
      )}
    </div>
  );
};
