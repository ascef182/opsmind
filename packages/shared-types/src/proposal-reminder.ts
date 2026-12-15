/**
 * Aviso de fechamento de proposta. Janelas em horas até o fim do prazo:
 * 1 = falta até 24h, 0 = falta até 3h. O número é o `offsetDays` gravado em
 * ComplianceReminder (único por licitação+offset), então cada janela avisa uma vez.
 */
export const PROPOSAL_REMINDER_WINDOWS = [
  { offset: 0, hours: 3 },
  { offset: 1, hours: 24 },
] as const;

export type ProposalReminderOffset = (typeof PROPOSAL_REMINDER_WINDOWS)[number]['offset'];

/** Janela mais urgente já alcançada, ou null se o prazo já passou ou ainda está longe. */
export function proposalReminderOffset(closesAt: Date, now: Date): ProposalReminderOffset | null {
  const hoursLeft = (closesAt.getTime() - now.getTime()) / 3_600_000;
  if (hoursLeft <= 0) return null;
  for (const window of PROPOSAL_REMINDER_WINDOWS) {
    if (hoursLeft <= window.hours) return window.offset;
  }
  return null;
}
