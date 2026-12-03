/*
 * Tests for subnet.js. Run with: node subnet.test.js
 * Uses only node:test and node:assert, so there is nothing to install.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./subnet.js');

test('parseIPv4 accepts dotted quads', () => {
  assert.equal(S.parseIPv4('0.0.0.0'), 0);
  assert.equal(S.parseIPv4('255.255.255.255'), 4294967295);
  assert.equal(S.parseIPv4('192.168.1.10'), 3232235786);
  assert.equal(S.parseIPv4(' 10.0.0.1 '), 167772161);
});

test('parseIPv4 rejects junk', () => {
  ['', '1.2.3', '1.2.3.4.5', '256.1.1.1', 'a.b.c.d', '1.2.3.-4', '1.2.3.4/24', null]
    .forEach((bad) => assert.equal(S.parseIPv4(bad), null, 'should reject ' + String(bad)));
});

test('intToIp round-trips', () => {
  ['192.168.0.1', '8.8.8.8', '172.16.254.1'].forEach((ip) => {
    assert.equal(S.intToIp(S.parseIPv4(ip)), ip);
  });
});

test('toBinary pads every octet to eight bits', () => {
  assert.equal(S.toBinary(S.parseIPv4('192.168.1.10')),
    '11000000.10101000.00000001.00001010');
  assert.equal(S.toBinary(S.parseIPv4('1.2.3.4')),
    '00000001.00000010.00000011.00000100');
});

test('maskForPrefix and prefixFromMask agree', () => {
  for (let prefix = 0; prefix <= 32; prefix++) {
    const mask = S.maskForPrefix(prefix);
    assert.equal(S.prefixFromMask(mask), prefix, 'prefix ' + prefix);
  }
  assert.equal(S.intToIp(S.maskForPrefix(24)), '255.255.255.0');
});

test('prefixFromMask rejects a mask with a gap', () => {
  assert.equal(S.prefixFromMask(S.parseIPv4('255.0.255.0')), -1);
});

test('parseCidr understands the three input shapes', () => {
  assert.deepEqual(S.parseCidr('192.168.10.130/26'), { ip: 3232238210, prefix: 26 });
  assert.deepEqual(S.parseCidr('172.16.5.130/255.255.240.0'), { ip: 2886731138, prefix: 20 });
  assert.deepEqual(S.parseCidr('10.0.0.5 255.255.0.0'), { ip: 167772165, prefix: 16 });
  assert.deepEqual(S.parseCidr('10.0.0.5'), { ip: 167772165, prefix: 32 });
});

test('parseCidr rejects impossible input', () => {
  ['192.168.1.1/33', '192.168.1.1/-1', '192.168.1.1/24/24', 'nope', '', '300.1.1.1/24']
    .forEach((bad) => assert.equal(S.parseCidr(bad), null, 'should reject ' + bad));
});

test('computeSubnet fills in the /26 facts', () => {
  const detail = S.computeSubnet(S.parseIPv4('192.168.10.130'), 26);
  assert.equal(detail.cidr, '192.168.10.128/26');
  assert.equal(detail.mask, '255.255.255.192');
  assert.equal(detail.wildcard, '0.0.0.63');
  assert.equal(detail.network, '192.168.10.128');
  assert.equal(detail.broadcast, '192.168.10.191');
  assert.equal(detail.firstHost, '192.168.10.129');
  assert.equal(detail.lastHost, '192.168.10.190');
  assert.equal(detail.totalAddresses, 64);
  assert.equal(detail.usableHosts, 62);
  assert.equal(detail.ipClass, 'C');
  assert.equal(detail.scope, 'private (RFC 1918)');
});

test('a network address and a host address in it give the same subnet', () => {
  const a = S.computeSubnet(S.parseIPv4('10.20.30.0'), 20);
  const b = S.computeSubnet(S.parseIPv4('10.20.30.200'), 20);
  assert.equal(a.cidr, b.cidr);
  assert.equal(a.cidr, '10.20.16.0/20');
});

test('/31 and /32 follow the point-to-point and host-route rules', () => {
  const pair = S.computeSubnet(S.parseIPv4('10.0.0.1'), 31);
  assert.equal(pair.usableHosts, 2);
  assert.equal(pair.firstHost, '10.0.0.0');
  assert.equal(pair.lastHost, '10.0.0.1');

  const single = S.computeSubnet(S.parseIPv4('10.0.0.1'), 32);
  assert.equal(single.usableHosts, 1);
  assert.equal(single.firstHost, '10.0.0.1');
});

test('/0 covers the whole internet', () => {
  const everything = S.computeSubnet(S.parseIPv4('8.8.8.8'), 0);
  assert.equal(everything.cidr, '0.0.0.0/0');
  assert.equal(everything.broadcast, '255.255.255.255');
  assert.equal(everything.totalAddresses, 4294967296);
});

test('scope labels the special ranges', () => {
  assert.equal(S.scopeOf(S.parseIPv4('127.0.0.1')), 'loopback');
  assert.equal(S.scopeOf(S.parseIPv4('169.254.10.1')), 'link-local');
  assert.equal(S.scopeOf(S.parseIPv4('100.64.0.1')), 'carrier-grade NAT');
  assert.equal(S.scopeOf(S.parseIPv4('172.20.0.1')), 'private (RFC 1918)');
  assert.equal(S.scopeOf(S.parseIPv4('8.8.8.8')), 'public');
});

test('splitSubnet divides a /24 into four /26s', () => {
  const parts = S.splitSubnet(S.parseIPv4('192.168.10.0'), 24, 26);
  assert.equal(parts.length, 4);
  assert.deepEqual(parts.map((part) => part.cidr), [
    '192.168.10.0/26',
    '192.168.10.64/26',
    '192.168.10.128/26',
    '192.168.10.192/26'
  ]);
  parts.forEach((part) => assert.equal(part.usableHosts, 62));
  assert.equal(parts[3].broadcast, '192.168.10.255');
});

test('splitSubnet caps the row count', () => {
  const parts = S.splitSubnet(S.parseIPv4('10.0.0.0'), 8, 16, 16);
  assert.equal(parts.length, 16);
  assert.equal(parts[1].cidr, '10.1.0.0/16');
});

test('splitSubnet refuses a shorter prefix', () => {
  assert.deepEqual(S.splitSubnet(S.parseIPv4('10.0.0.0'), 24, 24), []);
  assert.deepEqual(S.splitSubnet(S.parseIPv4('10.0.0.0'), 24, 20), []);
});
