/*
 * subnet.js - IPv4 subnet maths, no dependencies, no DOM.
 * Pure functions so the same code runs in the browser and under `node`.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Subnet = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var OCTET = /^\d{1,3}$/;

  /** "192.168.1.10" -> 3232235786, or null when the text is not an IPv4 address. */
  function parseIPv4(text) {
    if (typeof text !== 'string') return null;
    var parts = text.trim().split('.');
    if (parts.length !== 4) return null;
    var value = 0;
    for (var i = 0; i < 4; i++) {
      var part = parts[i];
      if (!OCTET.test(part)) return null;
      var octet = parseInt(part, 10);
      if (octet > 255) return null;
      value = value * 256 + octet;
    }
    return value;
  }

  /** 3232235786 -> "192.168.1.10" */
  function intToIp(value) {
    value = value >>> 0;
    return [
      (value >>> 24) & 255,
      (value >>> 16) & 255,
      (value >>> 8) & 255,
      value & 255
    ].join('.');
  }

  /** 3232235786 -> "11000000.10101000.00000001.00001010" */
  function toBinary(value) {
    return intToIp(value)
      .split('.')
      .map(function (octet) {
        var bits = Number(octet).toString(2);
        while (bits.length < 8) bits = '0' + bits;
        return bits;
      })
      .join('.');
  }

  /** Number of leading 1 bits in a 32-bit mask, or -1 when the mask has a gap. */
  function prefixFromMask(mask) {
    mask = mask >>> 0;
    var prefix = 0;
    var seenZero = false;
    for (var bit = 31; bit >= 0; bit--) {
      var on = (mask >>> bit) & 1;
      if (on === 1 && seenZero) return -1;
      if (on === 1) prefix++;
      else seenZero = true;
    }
    return prefix;
  }

  /** 24 -> 4294967040 (255.255.255.0) */
  function maskForPrefix(prefix) {
    if (prefix === 0) return 0;
    return (0xffffffff << (32 - prefix)) >>> 0;
  }

  /**
   * Accepts "192.168.1.10/24", "192.168.1.10/255.255.255.0" or
   * "192.168.1.10 255.255.255.0". Returns { ip, prefix } or null.
   */
  function parseCidr(text) {
    if (typeof text !== 'string') return null;
    var cleaned = text.trim().replace(/\s+/g, ' ');
    if (!cleaned) return null;

    var ipPart = cleaned;
    var maskPart = null;

    if (cleaned.indexOf('/') !== -1) {
      var halves = cleaned.split('/');
      if (halves.length !== 2) return null;
      ipPart = halves[0].trim();
      maskPart = halves[1].trim();
    } else if (cleaned.indexOf(' ') !== -1) {
      var words = cleaned.split(' ');
      if (words.length !== 2) return null;
      ipPart = words[0];
      maskPart = words[1];
    }

    var ip = parseIPv4(ipPart);
    if (ip === null) return null;

    var prefix = 32;
    if (maskPart !== null) {
      if (/^\d{1,2}$/.test(maskPart)) {
        prefix = parseInt(maskPart, 10);
      } else {
        var maskValue = parseIPv4(maskPart);
        if (maskValue === null) return null;
        prefix = prefixFromMask(maskValue);
        if (prefix < 0) return null;
      }
    }
    if (prefix > 32) return null;

    return { ip: ip, prefix: prefix };
  }

  /** Classful label, kept because CCNA-style questions still ask for it. */
  function ipClass(value) {
    var first = (value >>> 24) & 255;
    if (first < 128) return 'A';
    if (first < 192) return 'B';
    if (first < 224) return 'C';
    if (first < 240) return 'D (multicast)';
    return 'E (reserved)';
  }

  var SCOPE_RULES = [
    { cidr: '0.0.0.0/8', label: 'this network' },
    { cidr: '10.0.0.0/8', label: 'private (RFC 1918)' },
    { cidr: '100.64.0.0/10', label: 'carrier-grade NAT' },
    { cidr: '127.0.0.0/8', label: 'loopback' },
    { cidr: '169.254.0.0/16', label: 'link-local' },
    { cidr: '172.16.0.0/12', label: 'private (RFC 1918)' },
    { cidr: '192.0.2.0/24', label: 'documentation (TEST-NET-1)' },
    { cidr: '192.168.0.0/16', label: 'private (RFC 1918)' },
    { cidr: '198.18.0.0/15', label: 'benchmarking' },
    { cidr: '198.51.100.0/24', label: 'documentation (TEST-NET-2)' },
    { cidr: '203.0.113.0/24', label: 'documentation (TEST-NET-3)' },
    { cidr: '224.0.0.0/4', label: 'multicast' },
    { cidr: '240.0.0.0/4', label: 'reserved' }
  ].map(function (rule) {
    var parsed = rule.cidr.split('/');
    return { network: parseIPv4(parsed[0]), prefix: parseInt(parsed[1], 10), label: rule.label };
  });

  function inBlock(value, block) {
    var mask = maskForPrefix(block.prefix);
    return ((value & mask) >>> 0) === block.network;
  }

  /** Human label for the address range it sits in. */
  function scopeOf(value) {
    for (var i = 0; i < SCOPE_RULES.length; i++) {
      if (inBlock(value, SCOPE_RULES[i])) return SCOPE_RULES[i].label;
    }
    return 'public';
  }

  function usableHosts(prefix) {
    if (prefix >= 32) return 1;
    if (prefix === 31) return 2; // RFC 3021 point-to-point link
    return Math.pow(2, 32 - prefix) - 2;
  }

  /**
   * Everything worth showing about one address inside a subnet.
   * `value` is any address in the subnet, not only the network address.
   */
  function computeSubnet(value, prefix) {
    if (typeof value !== 'number' || prefix < 0 || prefix > 32) return null;
    var mask = maskForPrefix(prefix);
    var network = (value & mask) >>> 0;
    var broadcast = (network | (~mask >>> 0)) >>> 0;
    var notes = [];

    var firstHost;
    var lastHost;
    if (prefix >= 32) {
      firstHost = network;
      lastHost = network;
      notes.push('/32 is a single host route: one address, no room for a network or broadcast.');
    } else if (prefix === 31) {
      firstHost = network;
      lastHost = broadcast;
      notes.push('/31 is a point-to-point link (RFC 3021): both addresses are usable.');
    } else {
      firstHost = (network + 1) >>> 0;
      lastHost = (broadcast - 1) >>> 0;
    }

    if (prefix <= 30 && prefix >= 25) {
      notes.push('The subnet mask lines up with the last octet, so the ranges are easy to check by hand.');
    }

    return {
      input: value,
      prefix: prefix,
      cidr: intToIp(network) + '/' + prefix,
      mask: intToIp(mask),
      wildcard: intToIp(~mask >>> 0),
      network: intToIp(network),
      broadcast: intToIp(broadcast),
      firstHost: intToIp(firstHost),
      lastHost: intToIp(lastHost),
      totalAddresses: Math.pow(2, 32 - prefix),
      usableHosts: usableHosts(prefix),
      ipClass: ipClass(network),
      scope: scopeOf(network),
      binaryIp: toBinary(value),
      binaryMask: toBinary(mask),
      binaryNetwork: toBinary(network),
      notes: notes
    };
  }

  /**
   * Split one subnet into smaller equal ones.
   * Returns at most `limit` subnets so a /8 -> /30 does not lock up the page.
   */
  function splitSubnet(networkValue, prefix, newPrefix, limit) {
    limit = limit || 64;
    if (newPrefix <= prefix || newPrefix > 32) return [];
    var count = Math.pow(2, newPrefix - prefix);
    var size = Math.pow(2, 32 - newPrefix);
    var base = (networkValue & maskForPrefix(prefix)) >>> 0;
    var out = [];
    for (var i = 0; i < count && i < limit; i++) {
      var start = (base + i * size) >>> 0;
      var detail = computeSubnet(start, newPrefix);
      out.push({
        cidr: detail.cidr,
        network: detail.network,
        broadcast: detail.broadcast,
        firstHost: detail.firstHost,
        lastHost: detail.lastHost,
        usableHosts: detail.usableHosts
      });
    }
    return out;
  }

  return {
    parseIPv4: parseIPv4,
    intToIp: intToIp,
    toBinary: toBinary,
    maskForPrefix: maskForPrefix,
    prefixFromMask: prefixFromMask,
    parseCidr: parseCidr,
    computeSubnet: computeSubnet,
    splitSubnet: splitSubnet,
    usableHosts: usableHosts,
    ipClass: ipClass,
    scopeOf: scopeOf
  };
});
