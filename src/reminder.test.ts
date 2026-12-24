import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseReminderCommand } from './reminder.js';

describe('parseReminderCommand', () => {
  it('parses a minute delay and keeps spaces in the reminder text', () => {
    assert.deepEqual(parseReminderCommand('30 check the server status'), {
      minutes: 30,
      text: 'check the server status'
    });
  });
  it('rejects invalid, empty, zero and over-year delays', () => {
    for (const value of ['', '0 text', '525601 text', 'text only', '10   ']) {
      assert.equal(parseReminderCommand(value), null);
    }
  });
});
