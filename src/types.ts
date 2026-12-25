export interface MemoryEntry { id: string; text: string; createdAt: string }
export interface Reminder {
  id: string; chatId: number; text: string; dueAt: string; createdAt: string;
  status: 'pending' | 'sent' | 'cancelled' | 'failed';
  intervalMinutes?: number;
}
export interface StoredMessage { role: 'user' | 'assistant'; content: string; createdAt: string }
export interface StoreState {
  memories: MemoryEntry[];
  reminders: Reminder[];
  conversations: Record<string, StoredMessage[]>;
  workItems: WorkItem[];
  computerActions: ComputerAction[];
  browserJobs: BrowserJob[];
}

export interface WorkItem {
  id: string;
  chatId: number;
  title: string;
  goal: string;
  status: 'planned' | 'in_progress' | 'waiting' | 'completed' | 'cancelled';
  nextAction: string;
  priority: 'low' | 'normal' | 'high';
  createdAt: string;
  updatedAt: string;
}

export interface ComputerAction {
  id: string;
  chatId: number;
  instruction: string;
  status: 'awaiting_approval' | 'approved' | 'running' | 'completed' | 'rejected' | 'failed';
  createdAt: string;
  updatedAt: string;
  result?: string;
}

export interface BrowserJob {
  id: string;
  chatId: number;
  url: string;
  status: 'awaiting_approval' | 'approved' | 'running' | 'completed' | 'rejected' | 'failed';
  createdAt: string;
  updatedAt: string;
  title?: string;
  text?: string;
  error?: string;
}
