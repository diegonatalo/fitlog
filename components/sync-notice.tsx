"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/hooks/use-store";
import { Link, useLocation } from "@/lib/router";
import { signInPath } from "@/lib/paths";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { STALE_CREATE_DAYS } from "@/lib/validation";

const primary =
  "rounded-lg bg-destructive px-3 py-1.5 font-semibold text-destructive-foreground hover:opacity-90";
const secondary =
  "rounded-lg border border-destructive/50 px-3 py-1.5 font-semibold text-destructive hover:bg-destructive/10";

/**
 * O aviso dos salvamentos em segundo plano. Uma recusa do servidor (conflito, mudança que
 * chegou tarde demais, conta cheia, dado recusado, sessão recusada) pede para recarregar: tentar de novo daria a mesma
 * resposta. Uma falha que passa com o tempo deixa a mudança guardada neste aparelho e
 * tenta de novo sozinha; recarregar também não a perde, porque a fila fica no navegador.
 */
export const SyncNotice = () => {
  const store = useStore();
  const { pathname } = useLocation();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const noticeRef = useRef<HTMLDivElement>(null);
  const discarded = useRef(false);

  // descartada a mudança, o botão que abriu o diálogo some: o foco vai para o do aviso que fica
  useEffect(() => {
    if (!discarded.current) return;
    discarded.current = false;
    if (document.activeElement === document.body) noticeRef.current?.querySelector<HTMLElement>("button, a")?.focus();
  });

  const refusal = store.syncFull
    ? "Sua conta chegou ao limite de registros, e o último não foi salvo. Apague registros antigos que não usa mais para liberar espaço e recarregue."
    : store.sessionRefused
      ? "Já havia um treino em andamento em outro aparelho, e o que você começou aqui não foi aberto. As séries registradas nele ficam no histórico de cada exercício. Recarregue para continuar o treino do outro aparelho."
      : store.sessionKept
        ? "O treino que você quis apagar mudou em outro aparelho (terminou, foi reaberto ou ganhou séries) e continua salvo, com tudo o que foi registrado nele. Confira como ele está antes de apagar de novo."
        : store.syncExpired
          ? `Uma mudança feita neste aparelho levou mais de ${STALE_CREATE_DAYS} dias para chegar ao servidor (sem internet ou com o relógio do aparelho errado) e não foi salva. Recarregue para ver o que está salvo.`
          : store.syncConflict
            ? "Este dado mudou em outro aparelho, e a sua última mudança não foi salva. Copie o que você escreveu e recarregue."
            : store.syncInvalid
              ? "Uma mudança não foi salva porque o servidor a recusou. Recarregue para ver o que está salvo."
              : null;

  const failure =
    store.syncFailure === "signed-out"
      ? "Não foi possível salvar: esta aba não está mais na sua conta (a sessão expirou ou outra conta entrou neste navegador). Suas mudanças ficam guardadas neste aparelho e são enviadas quando você entrar de novo com a sua conta."
      : store.syncFailure === "limited"
        ? "Muitas mudanças em pouco tempo. Elas ficam guardadas neste aparelho e são enviadas sozinhas em instantes."
        : store.syncFailure === "network"
          ? "Não foi possível salvar suas últimas mudanças. Elas ficam guardadas neste aparelho e são enviadas quando a conexão voltar; recarregar a página não as perde."
          : null;

  // fora da conta, o que vale é entrar de novo: recarregar com outra conta apagaria a fila
  const signedOut = store.syncFailure === "signed-out";
  const refused = refusal !== null && !signedOut;
  const message = refused ? refusal : failure;
  if (!message) return null;

  return (
    <>
      <div
        ref={noticeRef}
        role="alert"
        className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm"
      >
        <span className="font-medium text-destructive">{message}</span>
        <span className="flex flex-wrap gap-2">
          {/* a fila fica guardada: entrar de novo com a mesma conta a envia */}
          {signedOut && (
            <Link to={signInPath(pathname)} className={primary}>
              Entrar
            </Link>
          )}
          {!refused && (
            <button type="button" onClick={store.retrySync} className={signedOut ? secondary : primary}>
              Tentar de novo
            </button>
          )}
          {!refused && store.syncStuck && (
            <button type="button" onClick={() => setConfirmDiscard(true)} className={secondary}>
              Descartar a mudança
            </button>
          )}
          {!signedOut && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={refused ? primary : secondary}
            >
              Recarregar
            </button>
          )}
        </span>
      </div>
      {confirmDiscard && (
        <ConfirmDialog
          title="Descartar a mudança?"
          description="A mudança mais antiga ainda não salva falhou várias vezes seguidas e segura as outras. Se a internet está funcionando, descartá-la deixa as outras seguirem, e ela não será salva. Sem internet, espere a conexão voltar."
          confirmLabel="Descartar"
          cancelLabel="Cancelar"
          onCancel={() => setConfirmDiscard(false)}
          onConfirm={() => {
            setConfirmDiscard(false);
            discarded.current = true;
            store.discardStuck();
          }}
        />
      )}
    </>
  );
};
