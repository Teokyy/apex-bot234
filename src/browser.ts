import { chromium } from 'playwright';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b, c] = parts;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113);
}

function isPrivateIPv6(ip: string): boolean {
  const value = ip.toLowerCase().split('%')[0];
  if (value === '::' || value === '::1' || value.startsWith('fc') || value.startsWith('fd') ||
      value.startsWith('fe8') || value.startsWith('fe9') || value.startsWith('fea') ||
      value.startsWith('feb') || value.startsWith('ff')) return true;

  // IPv4-mapped IPv6 addresses must inherit the IPv4 restrictions.
  const mapped = value.match(/^(?:::ffff:)(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  const hexMapped = value.match(/^(?:::ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMapped) {
    const high = Number.parseInt(hexMapped[1], 16);
    const low = Number.parseInt(hexMapped[2], 16);
    return isPrivateIPv4([high >> 8, high & 255, low >> 8, low & 255].join('.'));
  }
  return false;
}

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  return version === 4 ? isPrivateIPv4(address) : version === 6 ? isPrivateIPv6(address) : true;
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only HTTP and HTTPS pages are allowed');
  if (url.username || url.password) throw new Error('Credentials in URLs are not allowed');
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new Error('Local network addresses are blocked');
  }
  const ipType = isIP(host);
  if (ipType && isPrivateAddress(host)) throw new Error('Private network addresses are blocked');
  if (!ipType) {
    let records;
    try { records = await lookup(host, { all: true, verbatim: true }); }
    catch { throw new Error('The hostname could not be resolved'); }
    if (!records.length || records.some(record => isPrivateAddress(record.address))) {
      throw new Error('The hostname resolves to a private or unavailable address');
    }
  }
  return url;
}

export async function inspectPublicPage(rawUrl: string): Promise<{ title: string; text: string; finalUrl: string }> {
  await assertPublicUrl(rawUrl);
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking']
  });
  try {
    const context = await browser.newContext({
      javaScriptEnabled: true,
      serviceWorkers: 'block',
      acceptDownloads: false,
      permissions: []
    });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(20_000);
    page.setDefaultTimeout(5_000);

    let requestCount = 0;
    await page.route('**/*', async route => {
      try {
        requestCount += 1;
        if (requestCount > 100) throw new Error('Page exceeded the request limit');
        const requestUrl = await assertPublicUrl(route.request().url());
        if (['media', 'font'].includes(route.request().resourceType())) {
          await route.abort('blockedbyclient');
          return;
        }
        // Re-check every redirect and subresource, not only the initial URL.
        if (!['http:', 'https:'].includes(requestUrl.protocol)) throw new Error('Blocked protocol');
        await route.continue();
      } catch {
        await route.abort('blockedbyclient').catch(() => undefined);
      }
    });
    page.on('popup', popup => { void popup.close().catch(() => undefined); });
    await page.goto(rawUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 });
    await assertPublicUrl(page.url());
    await page.waitForTimeout(700);
    const title = (await page.title()).slice(0, 300);
    const text = (await page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 12_000);
    return { title, text, finalUrl: page.url() };
  } finally {
    await browser.close();
  }
}
