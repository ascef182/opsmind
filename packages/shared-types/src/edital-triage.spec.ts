import { triageEdital } from './edital-triage';

const AVISO = `
7.2. A habilitação dos fornecedores será verificada por meio do Sicaf, quanto aos documentos por ele abrangidos.
Participação exclusiva de microempresas e empresas de pequeno porte.
1.1. A entrega do equipamento deverá ser efetuada de forma única e no prazo de 15 (quinze) dias úteis, a contar da data de recebimento da Autorização de Fornecimento.
O pagamento será efetuado em até 30 (trinta) dias após o recebimento definitivo.
Garantia mínima de 12 (doze) meses.
Multa de 1% (um por cento) por dia de atraso na entrega.
`;

describe('triageEdital', () => {
  it('dá para aplicar quando habilita pelo SICAF, é exclusivo ME/EPP e os prazos são folgados', () => {
    const t = triageEdital(AVISO);
    expect(t.verdict).toBe('DA_PARA');
    expect(t.deliveryDays).toBe(15);
    expect(t.paymentDays).toBe(30);
    expect(t.positives.join(' ')).toContain('SICAF');
    expect(t.findings.find((f) => f.label === 'Multa por atraso')?.value).toBe('1% ao dia');
    expect(t.findings.find((f) => f.label === 'Prazo de entrega')?.evidence).toContain('15');
  });

  it('é difícil quando exige amostra ou dá prazo de poucos dias', () => {
    expect(triageEdital('O licitante deverá apresentar amostra do produto. Entrega em até 3 (três) dias corridos.').verdict).toBe('DIFICIL');
  });

  it('põe ressalva quando pede certidões fora do SICAF', () => {
    const t = triageEdital('Prova de regularidade com a Fazenda Estadual e a Fazenda Municipal. Entrega em 20 dias. Pagamento em até 30 dias.');
    expect(t.verdict).toBe('COM_RESSALVAS');
    expect(t.requiredCertificates).toEqual(['Certidão estadual', 'Certidão municipal']);
  });

  it('não confunde o prazo da amostra com o prazo de entrega do produto', () => {
    const t = triageEdital('A entrega da amostra deverá ser de até 3 dias úteis. A entrega do equipamento deverá ser feita em até 20 dias corridos.');
    expect(t.deliveryDays).toBe(20);
  });

  it('não inventa: texto vazio não acha nada', () => {
    const t = triageEdital('Objeto: aquisição de bens.');
    expect(t.findings).toEqual([]);
    expect(t.deliveryDays).toBeNull();
  });
});
