import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Resend } from "resend";
import type { EmailContent } from "@/lib/email-templates";
import { EMAIL_FROM, PRIVACY_EMAIL } from "@/lib/site";

export type EmailTransport = "resend" | "outbox" | "log" | "missing";

type Env = Record<string, string | undefined>;

/**
 * Por onde o e-mail sai:
 * - `resend`: com `RESEND_API_KEY` (produção).
 * - `missing`: na Vercel sem a chave. O envio falha com erro, em vez de sumir calado.
 * - `outbox`: com `EMAIL_OUTBOX` (só o E2E), grava um arquivo JSON por e-mail nessa pasta.
 * - `log`: em desenvolvimento, mostra o e-mail (com o link) no terminal.
 */
export function emailTransport(env: Env): EmailTransport {
  if (env.RESEND_API_KEY) return "resend";
  if (env.VERCEL) return "missing";
  if (env.EMAIL_OUTBOX) return "outbox";
  return "log";
}

let client: Resend | undefined;

/** Envia um e-mail da conta. Lança erro se o envio falhar. */
export async function sendEmail(to: string, content: EmailContent): Promise<void> {
  const env = process.env;
  switch (emailTransport(env)) {
    case "resend": {
      client ??= new Resend(env.RESEND_API_KEY);
      const { error } = await client.emails.send({
        from: EMAIL_FROM,
        to,
        replyTo: PRIVACY_EMAIL,
        subject: content.subject,
        html: content.html,
        text: content.text,
      });
      if (error) throw new Error(`Resend: ${error.name}: ${error.message}`);
      return;
    }
    case "missing":
      throw new Error("RESEND_API_KEY não configurada: o e-mail não foi enviado.");
    case "outbox": {
      const dir = env.EMAIL_OUTBOX!;
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, `${Date.now()}-${randomUUID()}.json`), JSON.stringify({ to, ...content }));
      return;
    }
    case "log":
      console.info(`[e-mail] para ${to}: ${content.subject}\n${content.text}`);
  }
}
