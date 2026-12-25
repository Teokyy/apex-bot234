export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>;
}

export const assistantTools = [
  { type: 'function', function: { name: 'remember_memory', description: 'Save a durable fact or preference to personal memory when the user asks or it is clearly useful long-term.', parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false } } },
  { type: 'function', function: { name: 'list_memories', description: 'List saved personal memories.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
  { type: 'function', function: { name: 'search_memories', description: 'Search personal memory by keywords.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false } } },
  { type: 'function', function: { name: 'schedule_reminder', description: 'Create a one-time or recurring Telegram reminder relative to now. For recurring reminders set interval_minutes.', parameters: { type: 'object', properties: { delay_minutes: { type: 'integer', minimum: 1, maximum: 525600 }, interval_minutes: { type: 'integer', minimum: 1, maximum: 525600 }, text: { type: 'string' } }, required: ['delay_minutes', 'text'], additionalProperties: false } } },
  { type: 'function', function: { name: 'list_reminders', description: 'List pending reminders for this chat.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
  { type: 'function', function: { name: 'cancel_reminder', description: 'Cancel a pending reminder by its ID.', parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false } } },
  { type: 'function', function: { name: 'create_work_item', description: 'Track an ongoing project or responsibility with a goal and next action.', parameters: { type: 'object', properties: { title: { type: 'string' }, goal: { type: 'string' }, next_action: { type: 'string' }, priority: { type: 'string', enum: ['low', 'normal', 'high'] } }, required: ['title', 'goal', 'next_action'], additionalProperties: false } } },
  { type: 'function', function: { name: 'list_work_items', description: 'List the current user\'s ongoing projects and responsibilities.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
  { type: 'function', function: { name: 'update_work_item', description: 'Update status, next action, or priority of an existing work item.', parameters: { type: 'object', properties: { id: { type: 'string' }, status: { type: 'string', enum: ['planned', 'in_progress', 'waiting', 'completed', 'cancelled'] }, next_action: { type: 'string' }, priority: { type: 'string', enum: ['low', 'normal', 'high'] } }, required: ['id'], additionalProperties: false } } },
  { type: 'function', function: { name: 'request_computer_action', description: 'Queue a task that requires controlling a graphical desktop. It is not executed until the user explicitly approves it.', parameters: { type: 'object', properties: { instruction: { type: 'string' } }, required: ['instruction'], additionalProperties: false } } },
  { type: 'function', function: { name: 'inspect_webpage', description: 'Request a read-only inspection of a public webpage. It requires the user to approve the URL before the cloud browser opens it.', parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'], additionalProperties: false } } }
] as const;

export class ModelClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string
  ) {}

  get enabled(): boolean { return Boolean(this.baseUrl && this.model); }

  async complete(messages: ChatMessage[]): Promise<ChatMessage> {
    if (!this.enabled) throw new Error('AI model is not configured');
    const endpoint = this.baseUrl.replace(/\/$/, '') + '/chat/completions';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {})
      },
      body: JSON.stringify({ model: this.model, messages, tools: assistantTools, tool_choice: 'auto', temperature: 0.4 }),
      signal: AbortSignal.timeout(45_000)
    });
    if (!response.ok) throw new Error(`Model provider returned HTTP ${response.status}`);
    const data = await response.json() as { choices?: Array<{ message?: ChatMessage }> };
    const message = data.choices?.[0]?.message;
    if (!message) throw new Error('Model provider returned an empty response');
    return message;
  }
}
