import type { Bot } from 'grammy';
import type { Store } from './store.js';

export function startScheduler(bot: Bot, store: Store): NodeJS.Timeout {
  const timer = setInterval(async () => {
    const due = store.listPendingReminders().filter(item => Date.parse(item.dueAt) <= Date.now());
    for (const reminder of due) {
      try {
        await bot.api.sendMessage(reminder.chatId, `⏰ Напоминание\n\n${reminder.text}`);
        await store.setReminderStatus(reminder.id, 'sent');
      } catch (error) {
        console.error('Reminder delivery failed:', error instanceof Error ? error.message : 'unknown error');
      }
    }
  }, 15_000);
  timer.unref();
  return timer;
}
