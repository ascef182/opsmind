import { proposalReminderOffset } from './proposal-reminder';

const now = new Date('2026-12-16T12:00:00Z');
const inHours = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe('proposalReminderOffset', () => {
  it('longe do prazo não avisa', () => expect(proposalReminderOffset(inHours(30), now)).toBeNull());
  it('até 24h: primeira janela', () => expect(proposalReminderOffset(inHours(20), now)).toBe(1));
  it('até 3h: janela urgente', () => expect(proposalReminderOffset(inHours(2), now)).toBe(0));
  it('prazo vencido não avisa', () => expect(proposalReminderOffset(inHours(-1), now)).toBeNull());
});
