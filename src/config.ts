import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function parseIds(raw: string | undefined): Set<number> {
  const values = (raw ?? '').split(',').map(v => v.trim()).filter(Boolean);
  const ids = values.map(Number);
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error('TELEGRAM_ALLOWED_USER_IDS must be comma-separated positive numeric Telegram IDs');
  }
  return new Set(ids);
}

export const config = {
  telegramToken: required('TELEGRAM_BOT_TOKEN'),
  allowedUserIds: parseIds(process.env.TELEGRAM_ALLOWED_USER_IDS),
  dataDir: process.env.DATA_DIR?.trim() || '/data',
  modelBaseUrl: process.env.MODEL_BASE_URL?.trim() || '',
  modelApiKey: process.env.MODEL_API_KEY?.trim() || '',
  modelName: process.env.MODEL_NAME?.trim() || '',
  port: Number(process.env.PORT || 3000)
};

if (config.allowedUserIds.size === 0) {
  throw new Error('TELEGRAM_ALLOWED_USER_IDS must contain at least one authorized user ID');
}
if (config.port < 1 || config.port > 65535) throw new Error('PORT is invalid');
