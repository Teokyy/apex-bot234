import { chromium } from 'playwright';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4) return true;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}
export async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only HTTP and HTTPS pages are allowed');
  if (url.username || url.password) throw new Error('Credentials in URLs are not allowed');
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) throw new Error('Local network addresses are blocked');
  const ipType = isIP(host);
  if (ipType === 4 && isPrivateIPv4(host)) throw new Error('Private network addresses are blocked');
  if (ipType === 6 && (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80'))) throw new Error('Private network addresses are blocked');
  if (!ipType) {
    const records = await lookup(host, { all: true });
    if (!records.length || records.some(record => isIP(record.address) === 4 ? isPrivateIPv4(record.address) : record.address === '::1' || record.address.startsWith('fc') || record.address.startsWith('fd') || record.address.startsWith('fe80'))) {
      throw new Error('The hostname resolves to a private or unavailable address');
    }
  }
  return url;
}

export async function inspectPublicPage(rawUrl: string): Promise<{ title: string; text: string; finalUrl: string }> {
  await assertPublicUrl(rawUrl);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const context = await browser.newContext({ javaScriptEnabled: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.route('**/*', async route => {
      try {
        await assertPublicUrl(route.request().url());
        await route.continue();
      } catch {
        await route.abort('blockedbyclient');
      }
    });
    await page.goto(rawUrl, { waitUntil: 'domcontentloaded', timeout: 25_000 });
    await page.waitForTimeout(1200);
    const title = (await page.title()).slice(0, 300);
    const text = (await page.locator('body').innerText({ timeout: 5000 }).catch(() => '')).replace(/\s+/g, ' ').slice(0, 12_000);
    return { title, text, finalUrl: page.url() };
  } finally {
    await browser.close();
  }
}
