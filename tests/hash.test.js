import { describe, it, expect } from 'vitest';
import { digestHex, digestAll, matchChecksum, normaliseChecksum, HASH_ALGORITHMS } from '../src/lib/hash.js';

// FIPS 180 example values (NIST CSRC "Examples with intermediate values")
// and the widely published empty-string digests.
const ABC = 'abc';
const M448 = 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq';
const M896 = 'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu';

const VECTORS = {
  'SHA-1': {
    '': 'da39a3ee5e6b4b0d3255bfef95601890afd80709',
    [ABC]: 'a9993e364706816aba3e25717850c26c9cd0d89d',
    [M448]: '84983e441c3bd26ebaae4aa1f95129e5e54670f1'
  },
  'SHA-256': {
    '': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    [ABC]: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    [M448]: '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'
  },
  'SHA-384': {
    '': '38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b',
    [ABC]: 'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
    [M896]: '09330c33f71147e83d192fc782cd1b4753111b173b3b05d22fa08086e3b0f712fcc7c71a557e2db966c3e9fa91746039'
  },
  'SHA-512': {
    '': 'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e',
    [ABC]: 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    [M896]: '8e959b75dae313da8cf4f72814fc143f8f7779c6eb9f7fa17299aeadb6889018501d289e4900f7e4331b99dec4b5433ac7d329eeb6dd26545e96e55b874be909'
  }
};

describe('SHA digests match the NIST FIPS 180 test vectors', () => {
  for (const [alg, cases] of Object.entries(VECTORS)) {
    for (const [msg, hex] of Object.entries(cases)) {
      it(`${alg}("${msg.length > 12 ? `${msg.slice(0, 12)}…` : msg}")`, async () => {
        expect(await digestHex(alg, msg)).toBe(hex);
      });
    }
  }

  it('SHA-256 and SHA-1 of one million "a" characters', async () => {
    const a = 'a'.repeat(1_000_000);
    expect(await digestHex('SHA-256', a)).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
    expect(await digestHex('SHA-1', a)).toBe('34aa973cd4c4daa4f61eeb2bdbad27316534016f');
  });

  it('hashes text as UTF-8', async () => {
    // "é" is c3 a9 in UTF-8.
    expect(await digestHex('SHA-256', 'é')).toBe(await digestHex('SHA-256', new Uint8Array([0xc3, 0xa9])));
  });

  it('rejects unknown algorithms', async () => {
    let threw = false;
    try {
      await digestHex('MD5', 'x');
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });
});

describe('checksum compare', () => {
  it('finds which algorithm matches, ignoring case, spaces and prefixes', async () => {
    const r = await digestAll(ABC);
    expect(Object.keys(r)).toEqual(HASH_ALGORITHMS);
    expect(matchChecksum(r, 'BA7816BF 8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD')).toBe('SHA-256');
    expect(matchChecksum(r, 'sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')).toBe('SHA-256');
    expect(matchChecksum(r, 'a9993e364706816aba3e25717850c26c9cd0d89d')).toBe('SHA-1');
    expect(matchChecksum(r, r['SHA-512'].base64)).toBe('SHA-512');
    expect(matchChecksum(r, 'deadbeef')).toBe(false);
    expect(matchChecksum(r, '  ')).toBeNull();
    expect(normaliseChecksum(' SHA-256: AB CD ')).toBe('abcd');
  });
});
