/**
 * Peso, idade e sexo, e o peso, as calorias e a FC estimadas de cada cardio, são dados de
 * saúde (LGPD, art. 5º, II): só se gravam com o consentimento específico da pessoa
 * (art. 11, I), marcado nos Ajustes antes de preencher o perfil.
 */
export const hasHealthConsent = (settings: { healthConsentAt: Date | null } | undefined): boolean =>
  settings?.healthConsentAt instanceof Date;
