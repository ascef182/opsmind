import { UnprocessableEntityException } from '@nestjs/common';
import { parseReading, pickDocuments } from './edital-reader.service';

const doc = (kind: string, title = 'x.pdf') => ({ kind, title, url: 'https://pncp.gov.br/a', publishedAt: null });

describe('pickDocuments', () => {
  it('pula ato de autorização e comunicado, e prefere aviso e termo de referência', () => {
    const picked = pickDocuments([doc('Ato que autoriza a Contratação Direta'), doc('Aviso de Contratação Direta'), doc('Termo de Referência'), doc('Outro')]);
    expect(picked.map((d) => d.kind)).toEqual(['Aviso de Contratação Direta', 'Termo de Referência']);
  });

  it('sem preferidos, usa o que sobrou e limita a 3', () => {
    const picked = pickDocuments([doc('A'), doc('B'), doc('C'), doc('D')]);
    expect(picked).toHaveLength(3);
  });
});

describe('parseReading', () => {
  it('aceita JSON bem formado, mesmo cercado de texto', () => {
    const r = parseReading('Aqui:\n{"deliveryAddress":"Rua A, 1","deliveryDeadlineDays":10,"paymentDeadlineDays":30,"requiredDocuments":["CRF do FGTS"],"notes":null,"evidence":{"deliveryAddress":"entregar na Rua A"}}');
    expect(r.deliveryAddress).toBe('Rua A, 1');
    expect(r.deliveryDeadlineDays).toBe(10);
    expect(r.requiredDocuments).toEqual(['CRF do FGTS']);
    expect(r.evidence.deliveryAddress).toBe('entregar na Rua A');
  });

  it('descarta valores fora do formato (prazo absurdo, texto no lugar de número)', () => {
    const r = parseReading('{"deliveryDeadlineDays":9999,"paymentDeadlineDays":"30","requiredDocuments":[1,"ok",""]}');
    expect(r.deliveryDeadlineDays).toBeNull();
    expect(r.paymentDeadlineDays).toBeNull();
    expect(r.requiredDocuments).toEqual(['ok']);
  });

  it('lê o parecer e limita a lista de impedimentos', () => {
    const r = parseReading('{"canApply":"talvez","blockers":["amostra","atestado","a","b","c","d"]}');
    expect(r.canApply).toBe('talvez');
    expect(r.blockers).toHaveLength(5);
    expect(parseReading('{"canApply":"claro"}').canApply).toBeNull();
  });

  it('resposta que não é JSON vira 422', () => {
    expect(() => parseReading('não sei')).toThrow(UnprocessableEntityException);
  });
});
