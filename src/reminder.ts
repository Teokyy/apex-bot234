export interface ParsedReminderCommand { minutes: number; text: string }

export function parseReminderCommand(input: string): ParsedReminderCommand | null {
  const match = input.trim().match(/^(\d{1,6})\s+([\s\S]+)$/);
  if (!match) return null;
  const minutes = Number(match[1]);
  const text = match[2].trim();
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 525600 || !text) return null;
  return { minutes, text };
}
