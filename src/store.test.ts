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
