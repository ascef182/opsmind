import { normalizeCnae, normalizeCnpj } from './opsgov';

describe('normalizeCnae', () => {
  it('aceita com ou sem pontuação e devolve no formato da Receita', () => {
    expect(normalizeCnae('7319-0/02')).toBe('7319-0/02');
    expect(normalizeCnae('73.19-0-02')).toBe('7319-0/02');
    expect(normalizeCnae('7490104')).toBe('7490-1/04');
  });

  it('recusa tamanho errado', () => {
    expect(normalizeCnae('7319-0/0')).toBeNull();
  });
});

describe('normalizeCnpj', () => {
  it('valida dígitos verificadores e devolve só dígitos', () => {
    expect(normalizeCnpj('11.222.333/0001-81')).toBe('11222333000181');
  });

  it('recusa dígito verificador errado e sequência repetida', () => {
    expect(normalizeCnpj('11.222.333/0001-82')).toBeNull();
    expect(normalizeCnpj('11111111111111')).toBeNull();
  });
});
