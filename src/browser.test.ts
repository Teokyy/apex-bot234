import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertPublicUrl, isPrivateAddress } from './browser.js';

describe('Cloud browser URL safety', () => {
  it('accepts public HTTP and HTTPS URL syntax', async () => {
    assert.equal((await assertPublicUrl('https://example.com')).hostname, 'example.com');
    assert.equal((await assertPublicUrl('http://8.8.8.8')).hostname, '8.8.8.8');
    assert.equal(isPrivateAddress('1.1.1.1'), false);
  });

  it('blocks private, loopback, link-local, multicast and reserved IPv4 ranges', () => {
    for (const address of [
      '0.1.2.3', '10.0.0.2', '127.0.0.1', '169.254.169.254',
      '172.16.0.1', '192.168.1.1', '192.0.2.10', '198.18.0.1',
      '198.51.100.4', '203.0.113.8', '224.0.0.1', '255.255.255.255'
    ]) assert.equal(isPrivateAddress(address), true, address);
  });

  it('blocks private IPv6 and IPv4-mapped IPv6 addresses', () => {
    for (const address of ['::', '::1', 'fc00::1', 'fd12::1', 'fe80::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:7f00:1']) {
      assert.equal(isPrivateAddress(address), true, address);
    }
    assert.equal(isPrivateAddress('2606:4700:4700::1111'), false);
  });

  it('blocks local, private, credentialed and non-web URLs', async () => {
    for (const url of [
      'http://127.0.0.1', 'http://10.0.0.2', 'http://192.168.1.1',
      'http://169.254.169.254/latest/meta-data', 'http://user:pass@example.com',
      'file:///etc/passwd', 'http://[::1]', 'http://[::ffff:7f00:1]',
      'http://router.local', 'http://localhost'
    ]) await assert.rejects(() => assertPublicUrl(url));
  });
});
