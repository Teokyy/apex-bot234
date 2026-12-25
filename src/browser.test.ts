import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertPublicUrl } from './browser.js';

describe('Cloud browser URL safety', () => {
  it('accepts public HTTP and HTTPS URL syntax', async () => {
    assert.equal((await assertPublicUrl('https://example.com')).hostname, 'example.com');
    assert.equal((await assertPublicUrl('http://8.8.8.8')).hostname, '8.8.8.8');
  });
  it('blocks local, private, credentialed and non-web URLs', async () => {
    for (const url of [
      'http://127.0.0.1',
      'http://10.0.0.2',
      'http://192.168.1.1',
      'http://169.254.169.254/latest/meta-data',
      'http://user:pass@example.com',
      'file:///etc/passwd',
      'http://[::1]'
    ]) {
      await assert.rejects(() => assertPublicUrl(url));
    }
  });
});
