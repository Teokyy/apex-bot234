export interface MemoryEntry { id: string; text: string; createdAt: string }
export interface Reminder {
  id: string; chatId: number; text: string; dueAt: string; createdAt: string;
  status: 'pending' | 'sent' | 'cancelled' | 'failed';
}
export interface StoredMessage { role: 'user' | 'assistant'; content: string; createdAt: string }
export interface StoreState {
  memories: MemoryEntry[];
  reminders: Reminder[];
  conversations: Record<string, StoredMessage[]>;
}
