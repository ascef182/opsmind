/**
 * Cliente mínimo para qualquer provedor com a API "chat/completions" no formato OpenAI
 * (DeepSeek, NVIDIA build.nvidia.com, Gemini no modo compatível, OpenRouter, Ollama local...).
 * Usado só para ler editais, que são documentos públicos: nunca mande dados da empresa por aqui.
 */
export interface LlmCompletion {
  text: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

export interface OpenAiCompatGateway {
  readonly model: string;
  complete(input: { system: string; prompt: string; maxTokens: number }): Promise<LlmCompletion>;
}

export const EDITAL_LLM_GATEWAY = Symbol('EDITAL_LLM_GATEWAY');

export class OpenAiCompatGatewayService implements OpenAiCompatGateway {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    readonly model: string,
    private readonly timeoutMs: number = 90_000,
  ) {}

  async complete(input: { system: string; prompt: string; maxTokens: number }): Promise<LlmCompletion> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: this.model,
        temperature: 0,
        max_tokens: input.maxTokens,
        messages: [
          { role: 'system', content: input.system },
          { role: 'user', content: input.prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`LLM ${res.status}`);
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = body.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || text.trim() === '') throw new Error('LLM sem resposta');
    return { text, inputTokens: body.usage?.prompt_tokens ?? null, outputTokens: body.usage?.completion_tokens ?? null };
  }
}
