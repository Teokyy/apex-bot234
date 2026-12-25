import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './store.js';

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

describe('Store', () => {
  it('persists memories and supports deletion after restart', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const first = new Store(dir);
    await first.init();
    const item = await first.addMemory('Project context');
    const second = new Store(dir);
    await second.init();
    assert.equal(second.listMemories()[0]?.text, 'Project context');
    assert.equal(await second.deleteMemory(item.id), true);
    assert.equal(second.listMemories().length, 0);
  });

  it('persists reminders and filters them by pending status', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    const reminder = await store.addReminder('Check deployment', new Date(Date.now() + 60_000), 123456);
    assert.equal(store.listPendingReminders().length, 1);
    assert.equal(await store.setReminderStatus(reminder.id, 'sent'), true);
    assert.equal(store.listPendingReminders().length, 0);
    const saved = JSON.parse(await readFile(join(dir, 'teoky-ai.json'), 'utf8'));
    assert.equal(saved.reminders[0].status, 'sent');
  });
});

describe('Conversation history', () => {
  it('keeps chat histories isolated and can clear one chat', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    await store.appendConversation(101, { role: 'user', content: 'hello', createdAt: new Date().toISOString() });
    await store.appendConversation(202, { role: 'user', content: 'private', createdAt: new Date().toISOString() });
    assert.equal(store.getConversation(101).length, 1);
    assert.equal(store.getConversation(202)[0]?.content, 'private');
    await store.clearConversation(101);
    assert.equal(store.getConversation(101).length, 0);
    assert.equal(store.getConversation(202).length, 1);
  });

  it('limits conversation history to the most recent 24 messages', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    for (let i = 0; i < 30; i++) {
      await store.appendConversation(101, { role: 'user', content: String(i), createdAt: new Date().toISOString() });
    }
    assert.equal(store.getConversation(101).length, 24);
    assert.equal(store.getConversation(101)[0]?.content, '6');
  });
});

describe('Memory search', () => {
  it('ranks memories by matching keywords', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    await store.addMemory('Apex simracing center in Yekaterinburg');
    await store.addMemory('Anime news Telegram channel');
    await store.addMemory('Apex business monthly rent and expenses');
    const results = store.searchMemories('Apex business');
    assert.equal(results.length, 2);
    assert.equal(results[0]?.text, 'Apex business monthly rent and expenses');
  });
});

describe('Reminder failure state', () => {
  it('does not keep failed deliveries in the pending queue', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    const reminder = await store.addReminder('Delivery test', new Date(Date.now() - 1000), 123456);
    assert.equal(await store.setReminderStatus(reminder.id, 'failed', 123456), true);
    assert.equal(store.listPendingReminders(123456).length, 0);
    const saved = JSON.parse(await readFile(join(dir, 'teoky-ai.json'), 'utf8'));
    assert.equal(saved.reminders[0].status, 'failed');
  });
});

describe('Ongoing work items', () => {
  it('persists work items, isolates chats and updates next action', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    const item = await store.addWorkItem(101, {
      title: 'TEOKY AI', goal: 'Build a proactive cloud assistant',
      nextAction: 'Add persistent work tracking', priority: 'high'
    });
    assert.equal(store.listWorkItems(101).length, 1);
    assert.equal(store.listWorkItems(202).length, 0);
    const updated = await store.updateWorkItem(101, item.id, {
      status: 'in_progress', nextAction: 'Implement scheduled agent runs'
    });
    assert.equal(updated?.status, 'in_progress');
    assert.equal(updated?.nextAction, 'Implement scheduled agent runs');
    const restarted = new Store(dir);
    await restarted.init();
    assert.equal(restarted.listWorkItems(101)[0]?.title, 'TEOKY AI');
  });
});

describe('Computer action approvals', () => {
  it('requires explicit approval and isolates requests by chat', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    const item = await store.requestComputerAction(101, 'Open the browser and inspect a page');
    assert.equal(item.status, 'awaiting_approval');
    assert.equal(store.listComputerActions(202).length, 0);
    const approved = await store.decideComputerAction(101, item.id, true);
    assert.equal(approved?.status, 'approved');
    assert.equal(await store.decideComputerAction(101, item.id, false), null);
    const restarted = new Store(dir);
    await restarted.init();
    assert.equal(restarted.listComputerActions(101)[0]?.status, 'approved');
  });
});

describe('Browser jobs', () => {
  it('requires approval, isolates chats and persists inspection results', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    const job = await store.requestBrowserJob(101, 'https://example.com');
    assert.equal(job.status, 'awaiting_approval');
    assert.equal(store.listBrowserJobs(202).length, 0);
    const approved = await store.decideBrowserJob(101, job.id, true);
    assert.equal(approved?.status, 'approved');
    await store.updateBrowserJob(101, job.id, { status: 'completed', title: 'Example', text: 'Example Domain' });
    const restarted = new Store(dir);
    await restarted.init();
    assert.equal(restarted.listBrowserJobs(101)[0]?.title, 'Example');
  });
});


describe('Browser job recovery', () => {
  it('re-queues a browser job interrupted by a process restart', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const first = new Store(dir);
    await first.init();
    const job = await first.requestBrowserJob(101, 'https://example.com');
    await first.decideBrowserJob(101, job.id, true);
    await first.updateBrowserJob(101, job.id, { status: 'running' });

    const restarted = new Store(dir);
    await restarted.init();
    assert.equal(restarted.listApprovedBrowserJobs().length, 1);
    assert.equal(restarted.listBrowserJobs(101)[0]?.status, 'approved');
  });
});


describe('Recurring reminders', () => {
  it('reschedules after delivery and can be cancelled', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    const item = await store.addReminder('Check project', new Date(Date.now() - 1000), 123456, 30);
    assert.equal(item.intervalMinutes, 30);
    const next = new Date(Date.now() + 30 * 60_000);
    assert.equal(await store.rescheduleReminder(item.id, next, 123456), true);
    assert.equal(store.listPendingReminders(123456).length, 1);
    assert.equal(store.listPendingReminders(123456)[0]?.dueAt, next.toISOString());
    assert.equal(await store.setReminderStatus(item.id, 'cancelled', 123456), true);
    assert.equal(store.listPendingReminders(123456).length, 0);
  });

  it('does not reschedule a one-time reminder', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'teoky-ai-'));
    dirs.push(dir);
    const store = new Store(dir);
    await store.init();
    const item = await store.addReminder('One time', new Date(), 123456);
    assert.equal(await store.rescheduleReminder(item.id, new Date(Date.now() + 60_000), 123456), false);
  });
});
