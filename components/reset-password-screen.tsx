"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Field, PasswordToggle } from "@/components/auth-form";
import { AuthError, AuthShell, AuthStatus, BackToSignIn, primaryButtonClass, textLinkClass } from "@/components/auth-shell";
import { useSearchParams } from "@/hooks/use-search-params";
import { authClient } from "@/lib/auth-client";
import { PASSWORD_MIN, authErrorMessage, hasErrors, validateNewPassword } from "@/lib/auth-form";
import { paths } from "@/lib/paths";

const EXPIRED = "Esse link venceu ou já foi usado.";

/**
 * Aberta pelo link do e-mail: o Better Auth confere o link e volta para cá com
 * `?token=` (válido) ou `?error=INVALID_TOKEN`.
 */
export const ResetPasswordScreen = () => {
  const params = useSearchParams();
  const token = params?.get("token") ?? null;
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(false);
  // o formulário sai da tela depois do envio: o foco vai para o aviso que ficou no lugar
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (done) noticeRef.current?.focus();
    else if (expired) errorRef.current?.focus();
  }, [done, expired]);

  const body = () => {
    if (params === null) return null; // antes de hidratar, ainda sem a URL
    if (done)
      return (
        <>
          <AuthStatus noticeRef={noticeRef}>
            Senha alterada. Os outros aparelhos saíram da conta; entre com a senha nova.
          </AuthStatus>
          <BackToSignIn label="Entrar" />
        </>
      );
    if (!token || expired)
      return (
        <>
          <AuthError errorRef={expired ? errorRef : undefined}>{EXPIRED}</AuthError>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            <Link href={paths.forgotPassword} className={textLinkClass}>
              Pedir um link novo
            </Link>
          </p>
        </>
      );
    return <NewPasswordForm token={token} onDone={() => setDone(true)} onExpired={() => setExpired(true)} />;
  };

  return (
    <AuthShell title="Senha nova" lead="Escolha a senha que você vai usar para entrar.">
      {body()}
    </AuthShell>
  );
};

type FormProps = { token: string; onDone: () => void; onExpired: () => void };

const NewPasswordForm = ({ token, onDone, onExpired }: FormProps) => {
  const id = useId();
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const found = validateNewPassword({ password });
    setFieldError(found.password);
    setFormError(null);
    if (hasErrors(found)) {
      document.getElementById(`${id}-password`)?.focus();
      return;
    }
    setPending(true);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (!error) return onDone();
      if (error.code === "INVALID_TOKEN") return onExpired();
      setFormError(authErrorMessage(error));
    } catch {
      setFormError(authErrorMessage(null));
    }
    setPending(false);
  };

  return (
    <form method="post" noValidate onSubmit={submit} className="flex flex-col gap-4">
      <Field
        id={`${id}-password`}
        label="Senha nova"
        hint={`Pelo menos ${PASSWORD_MIN} caracteres.`}
        error={fieldError}
        input={{
          type: shown ? "text" : "password",
          autoComplete: "new-password",
          value: password,
          onChange: (value) => {
            setPassword(value);
            if (fieldError) setFieldError(undefined);
          },
        }}
        trailing={<PasswordToggle shown={shown} onToggle={() => setShown((v) => !v)} />}
      />
      {formError && <AuthError>{formError}</AuthError>}
      <button type="submit" aria-disabled={pending || undefined} className={primaryButtonClass}>
        {pending ? "Salvando…" : "Salvar senha"}
      </button>
    </form>
  );
};
