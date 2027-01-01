import { CLEAR_NOW_MS, type EraseRequest } from "@/lib/clear-request";

/**
 * Peso, idade e sexo, e o peso, as calorias e a FC estimadas de cada cardio, são dados de
 * saúde (LGPD, art. 5º, II): só se gravam com o consentimento específico da pessoa
 * (art. 11, I), marcado nos Ajustes antes de preencher o perfil.
 */
export const hasHealthConsent = (settings: { healthConsentAt: Date | null } | undefined): boolean =>
  settings?.healthConsentAt instanceof Date;

/**
 * A hora a guardar para uma autorização que pode ter esperado o sinal na fila: a do servidor
 * menos a espera, medida no aparelho, como no corte da retirada (`clearCutoff`). Guardar a hora
 * em que ela chegou a deixaria mais nova que uma retirada pedida depois dela, na mesma fila, e
 * a retirada não apagaria nada. Nunca fica no futuro.
 */
export const consentTime = ({ requestedAt, sentAt }: EraseRequest, now: number): number => {
  const at = now - Math.max(0, sentAt - requestedAt);
  // pouco depois da hora do aparelho: é a demora do envio, que também não pode passar a retirada
  const late = at - requestedAt;
  return Math.max(0, late > 0 && late < CLEAR_NOW_MS ? requestedAt : at);
};
