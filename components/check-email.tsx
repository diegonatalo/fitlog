"use client";

import { useEffect, useRef, useState } from "react";
import { AuthError, AuthHeading, AuthStatus, BackToSignIn, primaryButtonClass } from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-form";
import { paths } from "@/lib/paths";
import { SITE_NAME } from "@/lib/site";

type Props = {
  email: string;
  /** `sign-up`: conta recém-criada. `unverified`: tentou entrar sem confirmar. */
  reason: "sign-up" | "unverified";
};

const TITLE = "Confira seu e-mail";

/**
 * Depois do cadastro (ou de entrar sem confirmar): o link está no e-mail. A tela troca
 * sem navegação, então o foco vai ao título (o leitor de tela lê) e o <title> acompanha.
 */
export const CheckEmail = ({ email, reason }: Props) => {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
    const previous = document.title;
    document.title = `${TITLE} | ${SITE_NAME}`;
    return () => {
      document.title = previous;
    };
  }, []);

  const resend = async () => {
    // o botão não fica `disabled` (perderia o foco): o clique repetido é ignorado
    if (state === "sending") return;
    setState("sending");
    setError(null);
    try {
      const { error: failure } = await authClient.sendVerificationEmail({ email, callbackURL: paths.confirmEmail });
      if (!failure) return setState("sent");
      setError(authErrorMessage(failure));
    } catch {
      setError(authErrorMessage(null));
    }
    setState("idle");
  };

  return (
    <>
      <AuthHeading
        title={TITLE}
        headingRef={headingRef}
        lead={
          <>
            {reason === "sign-up" ? "Enviamos um link de confirmação para " : "Sua conta ainda não foi confirmada. Enviamos um link novo para "}
            <strong className="text-foreground">{email}</strong>. Abra o e-mail e toque em &quot;Confirmar e-mail&quot;
            para entrar. O link vale por 24 horas.
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">Não chegou? Veja a caixa de spam ou peça outro.</p>
        {error && <AuthError>{error}</AuthError>}
        <button
          type="button"
          onClick={resend}
          aria-disabled={state === "sending" || undefined}
          className={primaryButtonClass}
        >
          {state === "sending" ? "Enviando…" : "Reenviar e-mail"}
        </button>
      </div>
      <AuthStatus className="mt-4">
        {state === "sent" ? "Enviamos outro link. Ele pode levar alguns minutos para chegar." : null}
      </AuthStatus>
      <BackToSignIn />
    </>
  );
};
