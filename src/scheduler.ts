import type { Bot } from 'grammy';
import type { Store } from './store.js';
import { inspectPublicPage } from './browser.js';

export function startScheduler(bot: Bot, store: Store): () => void {
  let running = false;
  let browserRunning = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const due = store.listPendingReminders().filter(item => Date.parse(item.dueAt) <= Date.now());
      for (const reminder of due) {
        try {
          await bot.api.sendMessage(reminder.chatId, `⏰ Напоминание\n\n${reminder.text}`);
          if (reminder.intervalMinutes) {
            // Schedule from delivery time to avoid a burst of missed occurrences after downtime.
            await store.rescheduleReminder(reminder.id, new Date(Date.now() + reminder.intervalMinutes * 60_000), reminder.chatId);
          } else {
            await store.setReminderStatus(reminder.id, 'sent', reminder.chatId);
          }
        } catch (error) {
          console.error('Reminder delivery failed:', error instanceof Error ? error.message : 'unknown error');
          await store.setReminderStatus(reminder.id, 'failed', reminder.chatId);
        }
      }
    } finally {
      running = false;
    }
  }, 15_000);
  const browserTimer = setInterval(async () => {
    if (browserRunning) return;
    browserRunning = true;
    try {
      const job = store.listApprovedBrowserJobs()[0];
      if (!job) return;
      await store.updateBrowserJob(job.chatId, job.id, { status: 'running' });
      try {
        const result = await inspectPublicPage(job.url);
        await store.updateBrowserJob(job.chatId, job.id, { status: 'completed', title: result.title, text: result.text });
        const message = `🌐 Готово: ${result.title || 'страница'}\n${result.finalUrl}\n\n${result.text || 'Текст страницы не найден.'}`;
        await store.appendConversation(job.chatId, { role: 'assistant', content: message, createdAt: new Date().toISOString() });
        await bot.api.sendMessage(job.chatId, message.slice(0, 3900));
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Browser task failed';
        await store.updateBrowserJob(job.chatId, job.id, { status: 'failed', error: reason });
        await bot.api.sendMessage(job.chatId, `Не удалось открыть страницу: ${reason}`).catch(() => undefined);
      }
    } finally {
      browserRunning = false;
    }
  }, 3000);
  timer.unref();
  browserTimer.unref();
  return () => { clearInterval(timer); clearInterval(browserTimer); };
}
