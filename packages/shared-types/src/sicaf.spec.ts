import { procurementReadiness } from './procurement';
import { SICAF_LEVEL_INFO, sicafCoverage, sicafLevelForCertificate } from './sicaf';

describe('sicafLevelForCertificate', () => {
  it('mapeia cada certidão para o nível que a comprova', () => {
    expect(sicafLevelForCertificate('CND_FEDERAL')).toBe(3);
    expect(sicafLevelForCertificate('FGTS_CRF')).toBe(3);
    expect(sicafLevelForCertificate('CNDT_TRABALHISTA')).toBe(3);
    expect(sicafLevelForCertificate('ESTADUAL')).toBe(4);
    expect(sicafLevelForCertificate('MUNICIPAL')).toBe(4);
    expect(sicafLevelForCertificate('FALENCIA')).toBe(6);
  });

  it('nenhuma certidão aparece em dois níveis', () => {
    const all = Object.values(SICAF_LEVEL_INFO).flatMap((i) => i.certificateTypes);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('sicafCoverage', () => {
  const levels = [{ level: 3 as const, validUntil: '2026-12-20' }];

  it('cobre enquanto a validade do SICAF alcança a data', () => {
    expect(sicafCoverage(levels, 'FGTS_CRF', '2026-12-20')?.level).toBe(3);
    expect(sicafCoverage(levels, 'FGTS_CRF', '2026-12-21')).toBeNull();
  });

  it('nível validado não cobre certidão de outro nível', () => {
    expect(sicafCoverage(levels, 'MUNICIPAL', '2026-12-16')).toBeNull();
  });
});

describe('procurementReadiness com SICAF', () => {
  const base = {
    requirements: [
      { id: 'cnd', type: 'CERTIDAO' as const, description: 'CND', certificateType: 'CND_FEDERAL' as const, requiredCnae: null, technicalCertificateId: null, manuallyMet: false },
      { id: 'mun', type: 'CERTIDAO' as const, description: 'Municipal', certificateType: 'MUNICIPAL' as const, requiredCnae: null, technicalCertificateId: null, manuallyMet: false },
    ],
    certificates: [],
    activities: [],
    registrationPeriods: [{ validFrom: '2025-01-01', validTo: null }],
    regimePeriods: [{ validFrom: '2025-01-01', validTo: null }],
    technicalCertificateIds: new Set<string>(),
    sessionDate: '2026-12-17',
    today: '2026-12-15',
  };

  it('nível 3 validado atende a CND sem certidão registrada; o municipal segue pendente', () => {
    const r = procurementReadiness({ ...base, sicafLevels: [{ level: 3, validUntil: '2027-01-10' }] });
    expect(r.checks[0]).toEqual({ requirementId: 'cnd', met: true, reason: 'Coberta pelo SICAF nível 3 (válido até 10/01/2027)' });
    expect(r.checks[1]?.met).toBe(false);
  });

  it('sem SICAF o comportamento antigo continua', () => {
    expect(procurementReadiness(base).checks[0]?.reason).toBe('Nenhuma certidão registrada');
  });
});
