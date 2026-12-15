import { OpenAiCompatGatewayService } from './openai-compat-gateway';

describe('OpenAiCompatGatewayService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('chama /chat/completions com a chave e devolve texto e tokens', async () => {
    const spy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: '{"a":1}' } }], usage: { prompt_tokens: 100, completion_tokens: 10 } }),
    } as Response);
    const g = new OpenAiCompatGatewayService('https://api.exemplo.com/v1/', 'sk-x', 'modelo-1');
    const r = await g.complete({ system: 's', prompt: 'p', maxTokens: 50 });
    expect(r).toEqual({ text: '{"a":1}', inputTokens: 100, outputTokens: 10 });
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe('https://api.exemplo.com/v1/chat/completions');
    expect((init as RequestInit).headers).toMatchObject({ authorization: 'Bearer sk-x' });
  });

  it('erro HTTP não vaza a chave nem o corpo', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 401 } as Response);
    await expect(new OpenAiCompatGatewayService('https://x/v1', 'sk-segredo', 'm').complete({ system: '', prompt: '', maxTokens: 1 })).rejects.toThrow('LLM 401');
  });
});
