import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { MemoryEntry, Reminder, StoreState } from './types.js';

const emptyState = (): StoreState => ({ memories: [], reminders: [] });

export class Store {
  private readonly file: string;
  private state: StoreState = emptyState();
  private queue: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.file = join(dataDir, 'teoky-ai.json');
  }

  async init(): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true });
    try {
      const raw = await readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreState>;
      this.state = {
        memories: Array.isArray(parsed.memories) ? parsed.memories : [],
        reminders: Array.isArray(parsed.reminders)
          ? parsed.reminders.filter(item => Number.isSafeInteger(item.chatId))
          : []
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await this.persist();
    }
  }

  private async persist(): Promise<void> {
    const temp = `${this.file}.tmp`;
    await writeFile(temp, JSON.stringify(this.state, null, 2), { encoding: 'utf8', mode: 0o600 });
    await rename(temp, this.file);
  }

  private async mutate<T>(fn: () => T): Promise<T> {
    let result!: T;
    const operation = this.queue.then(async () => {
      result = fn();
      await this.persist();
    });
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

  async deleteMemory(id: string): Promise<boolean> {
    return this.mutate(() => {
      const before = this.state.memories.length;
      this.state.memories = this.state.memories.filter(item => item.id !== id);
      return this.state.memories.length !== before;
    });
  }

  async addReminder(text: string, dueAt: Date, chatId: number): Promise<Reminder> {
    return this.mutate(() => {
      const item: Reminder = {
        id: randomUUID().slice(0, 8), chatId, text: text.trim(),
        dueAt: dueAt.toISOString(), createdAt: new Date().toISOString(), status: 'pending'
      };
      this.state.reminders.push(item);
      return item;
    });
  }

  listPendingReminders(): Reminder[] {
    return this.state.reminders.filter(item => item.status === 'pending').sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  }

  async setReminderStatus(id: string, status: Reminder['status']): Promise<boolean> {
    return this.mutate(() => {
      const item = this.state.reminders.find(reminder => reminder.id === id);
      if (!item) return false;
      item.status = status;
      return true;
    });
  }
}
