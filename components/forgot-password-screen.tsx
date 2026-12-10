"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Field } from "@/components/auth-form";
import { AuthError, AuthShell, AuthStatus, BackToSignIn, primaryButtonClass } from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage, hasErrors, validateEmail } from "@/lib/auth-form";
import { paths } from "@/lib/paths";

/** "Esqueci minha senha": pede o e-mail e manda o link para escolher uma senha nova. */
export const ForgotPasswordScreen = () => {
  const id = useId();
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  // o formulário sai da tela: o foco vai para o aviso que ficou no lugar
  const noticeRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (sentTo) noticeRef.current?.focus();
  }, [sentTo]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const found = validateEmail({ email });
    setFieldError(found.email);
    setFormError(null);
    if (hasErrors(found)) {
      document.getElementById(`${id}-email`)?.focus();
      return;
    }
    setPending(true);
    const address = email.trim();
    try {
      const { error } = await authClient.requestPasswordReset({ email: address, redirectTo: paths.resetPassword });
      if (error) setFormError(authErrorMessage(error));
      else setSentTo(address);
    } catch {
      setFormError(authErrorMessage(null));
    }
    setPending(false);
  };

  return (
    <AuthShell
      title="Esqueci minha senha"
      lead="Informe o e-mail da sua conta. Enviamos um link para você escolher uma senha nova."
    >
      {/* a mesma resposta com ou sem conta, para a tela não revelar quem tem conta */}
      <AuthStatus noticeRef={noticeRef}>
        {sentTo ? (
          <>
            Se existir uma conta com <strong>{sentTo}</strong>, o link já está a caminho. Ele vale por 1 hora. Não
            chegou? Veja a caixa de spam.
          </>
        ) : null}
      </AuthStatus>
      {sentTo ? null : (
        <form method="post" noValidate onSubmit={submit} className="flex flex-col gap-4">
          <Field
            id={`${id}-email`}
            label="E-mail"
            error={fieldError}
            input={{
              type: "email",
              autoComplete: "email",
              inputMode: "email",
              value: email,
              onChange: (value) => {
                setEmail(value);
                if (fieldError) setFieldError(undefined);
              },
            }}
          />
          {formError && <AuthError>{formError}</AuthError>}
          <button type="submit" aria-disabled={pending || undefined} className={primaryButtonClass}>
            {pending ? "Enviando…" : "Enviar link"}
          </button>
        </form>
      )}
      <BackToSignIn />
    </AuthShell>
  );
};
