export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export class ModelClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string
  ) {}

  get enabled(): boolean { return Boolean(this.baseUrl && this.model); }

  async reply(messages: ChatMessage[]): Promise<string> {
    if (!this.enabled) throw new Error('AI model is not configured');
    const endpoint = this.baseUrl.replace(/\/$/, '') + '/chat/completions';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {})
      },
      body: JSON.stringify({ model: this.model, messages, temperature: 0.4 }),
      signal: AbortSignal.timeout(45_000)
    });
    if (!response.ok) throw new Error(`Model provider returned HTTP ${response.status}`);
    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Model provider returned an empty response');
    return content;
  }
}
