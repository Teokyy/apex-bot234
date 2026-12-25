import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { MemoryEntry, Reminder, StoreState, StoredMessage, WorkItem, ComputerAction, BrowserJob } from './types.js';

const emptyState = (): StoreState => ({ memories: [], reminders: [], conversations: {}, workItems: [], computerActions: [], browserJobs: [] });

export class Store {
  private readonly file: string;
  private state: StoreState = emptyState();
  private queue: Promise<void> = Promise.resolve();

  constructor(dataDir: string) { this.file = join(dataDir, 'teoky-ai.json'); }

  async init(): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true });
    try {
      const parsed = JSON.parse(await readFile(this.file, 'utf8')) as Partial<StoreState>;
      this.state = {
        memories: Array.isArray(parsed.memories) ? parsed.memories : [],
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders.filter(item => Number.isSafeInteger(item.chatId)) : [],
        conversations: parsed.conversations && typeof parsed.conversations === 'object' ? parsed.conversations : {},
        workItems: Array.isArray(parsed.workItems) ? parsed.workItems : [],
        computerActions: Array.isArray(parsed.computerActions) ? parsed.computerActions : [],
        browserJobs: Array.isArray(parsed.browserJobs) ? parsed.browserJobs : []
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
      return;
    }
    // A process can be killed while Chromium is inspecting a page. Re-queue
    // those jobs after restart instead of leaving them stuck in `running`.
    let recovered = false;
    for (const job of this.state.browserJobs) {
      if (job.status === 'running') {
        job.status = 'approved';
        job.updatedAt = new Date().toISOString();
        recovered = true;
      }
    }
    if (recovered) await this.persist();
  }

  private async persist(): Promise<void> {
    const temp = `${this.file}.tmp`;
    await writeFile(temp, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 });
    await rename(temp, this.file);
  }

  private async mutate<T>(fn: () => T): Promise<T> {
    let result!: T;
    const operation = this.queue.then(async () => { result = fn(); await this.persist(); });
    this.queue = operation.catch(() => undefined);
    await operation;
    return result;
  }

  async addMemory(text: string): Promise<MemoryEntry> {
    return this.mutate(() => {
      const item = { id: randomUUID().slice(0, 8), text: text.trim(), createdAt: new Date().toISOString() };
      this.state.memories.unshift(item);
      return item;
    });
  }
  listMemories(): MemoryEntry[] { return [...this.state.memories]; }
  searchMemories(query: string): MemoryEntry[] {
    const terms = query.toLocaleLowerCase('ru-RU').split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return this.state.memories
      .map(item => ({ item, score: terms.reduce((score, term) => score + (item.text.toLocaleLowerCase('ru-RU').includes(term) ? 1 : 0), 0) }))
      .filter(result => result.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20)
      .map(result => result.item);
  }
  async deleteMemory(id: string): Promise<boolean> {
    return this.mutate(() => {
      const before = this.state.memories.length;
      this.state.memories = this.state.memories.filter(item => item.id !== id);
      return this.state.memories.length !== before;
    });
  }
  async addReminder(text: string, dueAt: Date, chatId: number, intervalMinutes?: number): Promise<Reminder> {
    return this.mutate(() => {
      const item: Reminder = { id: randomUUID().slice(0, 8), chatId, text: text.trim(), dueAt: dueAt.toISOString(), createdAt: new Date().toISOString(), status: 'pending', ...(intervalMinutes ? { intervalMinutes } : {}) };
      this.state.reminders.push(item);
      return item;
    });
  }
  listPendingReminders(chatId?: number): Reminder[] {
    return this.state.reminders.filter(item => item.status === 'pending' && (chatId === undefined || item.chatId === chatId)).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  }
  async rescheduleReminder(id: string, nextDueAt: Date, chatId: number): Promise<boolean> {
    return this.mutate(() => {
      const item = this.state.reminders.find(reminder => reminder.id === id && reminder.chatId === chatId && reminder.status === 'pending' && reminder.intervalMinutes);
      if (!item) return false;
      item.dueAt = nextDueAt.toISOString();
      return true;
    });
  }
  async setReminderStatus(id: string, status: Reminder['status'], chatId?: number): Promise<boolean> {
    return this.mutate(() => {
      const item = this.state.reminders.find(reminder => reminder.id === id && (chatId === undefined || reminder.chatId === chatId));
      if (!item) return false;
      item.status = status;
      return true;
    });
  }
  listWorkItems(chatId: number): WorkItem[] {
    return this.state.workItems.filter(item => item.chatId === chatId).sort((a, b) => {
      const priority = { high: 0, normal: 1, low: 2 };
      return priority[a.priority] - priority[b.priority] || b.updatedAt.localeCompare(a.updatedAt);
    });
  }
  async addWorkItem(chatId: number, input: { title: string; goal: string; nextAction: string; priority?: WorkItem['priority'] }): Promise<WorkItem> {
    return this.mutate(() => {
      const now = new Date().toISOString();
      const item: WorkItem = {
        id: randomUUID().slice(0, 8), chatId, title: input.title.trim(), goal: input.goal.trim(),
        status: 'planned', nextAction: input.nextAction.trim(), priority: input.priority ?? 'normal',
        createdAt: now, updatedAt: now
      };
      this.state.workItems.unshift(item);
      return item;
    });
  }
  async updateWorkItem(chatId: number, id: string, patch: Partial<Pick<WorkItem, 'status' | 'nextAction' | 'priority'>>): Promise<WorkItem | null> {
    return this.mutate(() => {
      const item = this.state.workItems.find(entry => entry.id === id && entry.chatId === chatId);
      if (!item) return null;
      if (patch.status) item.status = patch.status;
      if (patch.nextAction !== undefined) item.nextAction = patch.nextAction.trim();
      if (patch.priority) item.priority = patch.priority;
      item.updatedAt = new Date().toISOString();
      return item;
    });
  }
  listComputerActions(chatId: number): ComputerAction[] {
    return this.state.computerActions.filter(item => item.chatId === chatId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async requestComputerAction(chatId: number, instruction: string): Promise<ComputerAction> {
    return this.mutate(() => {
      const now = new Date().toISOString();
      const item: ComputerAction = { id: randomUUID().slice(0, 8), chatId, instruction: instruction.trim(), status: 'awaiting_approval', createdAt: now, updatedAt: now };
      this.state.computerActions.unshift(item);
      return item;
    });
  }
  async decideComputerAction(chatId: number, id: string, approve: boolean): Promise<ComputerAction | null> {
    return this.mutate(() => {
      const item = this.state.computerActions.find(entry => entry.chatId === chatId && entry.id === id && entry.status === 'awaiting_approval');
      if (!item) return null;
      item.status = approve ? 'approved' : 'rejected';
      item.updatedAt = new Date().toISOString();
      return item;
    });
  }
  listBrowserJobs(chatId: number): BrowserJob[] {
    return this.state.browserJobs.filter(item => item.chatId === chatId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async requestBrowserJob(chatId: number, url: string): Promise<BrowserJob> {
    return this.mutate(() => {
      const now = new Date().toISOString();
      const item: BrowserJob = { id: randomUUID().slice(0, 8), chatId, url, status: 'awaiting_approval', createdAt: now, updatedAt: now };
      this.state.browserJobs.unshift(item);
      return item;
    });
  }
  async decideBrowserJob(chatId: number, id: string, approve: boolean): Promise<BrowserJob | null> {
    return this.mutate(() => {
      const item = this.state.browserJobs.find(entry => entry.chatId === chatId && entry.id === id && entry.status === 'awaiting_approval');
      if (!item) return null;
      item.status = approve ? 'approved' : 'rejected';
      item.updatedAt = new Date().toISOString();
      return item;
    });
  }
  async updateBrowserJob(chatId: number, id: string, patch: Partial<Pick<BrowserJob, 'status' | 'title' | 'text' | 'error'>>): Promise<BrowserJob | null> {
    return this.mutate(() => {
      const item = this.state.browserJobs.find(entry => entry.chatId === chatId && entry.id === id);
      if (!item) return null;
      Object.assign(item, patch, { updatedAt: new Date().toISOString() });
      return item;
    });
  }
  listApprovedBrowserJobs(): BrowserJob[] {
    return this.state.browserJobs.filter(item => item.status === 'approved').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async appendConversation(chatId: number, message: StoredMessage): Promise<void> {
    await this.mutate(() => {
      const key = String(chatId);
      const history = this.state.conversations[key] ?? [];
      history.push(message);
      this.state.conversations[key] = history.slice(-24);
    });
  }
  getConversation(chatId: number): StoredMessage[] { return [...(this.state.conversations[String(chatId)] ?? [])]; }
  async clearConversation(chatId: number): Promise<void> {
    await this.mutate(() => { delete this.state.conversations[String(chatId)]; });
  }
}
