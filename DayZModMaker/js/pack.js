// Binary packers used by DayZ Mod Maker: SHA-1, CRC-32, PBO (Bohemia archive) and ZIP.
// No dependencies, works offline from file:// and in Node (for tests).
(function (root) {
  'use strict';
  const enc = new TextEncoder();
  const toBytes = (x) => (typeof x === 'string' ? enc.encode(x) : x);

  function concat(parts) {
    let len = 0;
    for (const p of parts) len += p.length;
    const out = new Uint8Array(len);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  function u32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return b; }
  function u16(v) { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v & 0xffff, true); return b; }
  function asciiz(s) { return concat([enc.encode(s), new Uint8Array([0])]); }

  // ---------- SHA-1 ----------
  function sha1(bytes) {
    const ml = bytes.length;
    const total = (((ml + 9) + 63) >> 6) << 6;
    const buf = new Uint8Array(total);
    buf.set(bytes);
    buf[ml] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(total - 8, Math.floor(ml / 0x20000000));
    dv.setUint32(total - 4, (ml * 8) % 0x100000000);
    let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
    const w = new Uint32Array(80);
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
      let a = h0, b = h1, c = h2, d = h3, e = h4;
      for (let i = 0; i < 80; i++) {
        let f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
        e = d; d = c; c = ((b << 30) | (b >>> 2)) >>> 0; b = a; a = t;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
    }
    const out = new Uint8Array(20);
    const odv = new DataView(out.buffer);
    [h0, h1, h2, h3, h4].forEach((h, i) => odv.setUint32(i * 4, h));
    return out;
  }

  // ---------- CRC-32 ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // ---------- PBO ----------
  // files: [{ path: 'scripts/4_World/Mod/File.c', data: string|Uint8Array }]
  // props: { prefix: 'ModName', ... }
  function buildPbo(files, props) {
    const now = Math.floor(Date.now() / 1000);
    const head = [];
    // Header entry with the "sreV" packing method, followed by the properties
    head.push(asciiz(''), u32(0x56657273), u32(0), u32(0), u32(0), u32(0));
    for (const [k, v] of Object.entries(props || {})) head.push(asciiz(k), asciiz(String(v)));
    head.push(asciiz(''));
    const datas = [];
    for (const f of files) {
      const data = toBytes(f.data);
      datas.push(data);
      const name = f.path.replace(/\//g, '\\');
      // name, packing method (0 = stored), original size (0 when stored), reserved, timestamp, data size
      head.push(asciiz(name), u32(0), u32(0), u32(0), u32(now), u32(data.length));
    }
    head.push(asciiz(''), u32(0), u32(0), u32(0), u32(0), u32(0));
    const body = concat(head.concat(datas));
    return concat([body, new Uint8Array([0]), sha1(body)]);
  }

  // Reads a PBO back (used by tests and the "check" step)
  function readPbo(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const dec = new TextDecoder();
    let o = 0;
    const str = () => { const s = o; while (bytes[o] !== 0) o++; const r = dec.decode(bytes.subarray(s, o)); o++; return r; };
    const entries = [];
    const props = {};
    let first = true;
    for (;;) {
      const name = str();
      const method = dv.getUint32(o, true), size = dv.getUint32(o + 16, true);
      o += 20;
      if (first && name === '' && method === 0x56657273) {
        for (;;) { const k = str(); if (!k) break; props[k] = str(); }
        first = false;
        continue;
      }
      first = false;
      if (name === '') break;
      entries.push({ name, size });
    }
    for (const e of entries) { e.data = bytes.subarray(o, o + e.size); o += e.size; }
    const body = bytes.subarray(0, o);
    const sum = bytes.subarray(o + 1, o + 21);
    const expect = sha1(body);
    const checksumOk = bytes[o] === 0 && sum.length === 20 && sum.every((b, i) => b === expect[i]);
    return { props, entries, checksumOk };
  }

  // ---------- ZIP (stored, no compression) ----------
  function dosTime(d) {
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time, date };
  }
  // files: [{ path, data }]
  function buildZip(files) {
    const { time, date } = dosTime(new Date());
    const locals = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.path);
      const data = toBytes(f.data);
      const crc = crc32(data);
      const local = concat([
        u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(time), u16(date),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name, data,
      ]);
      central.push(concat([
        u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(time), u16(date),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0),
        u16(0), u16(0), u32(0), u32(offset), name,
      ]));
      locals.push(local);
      offset += local.length;
    }
    const cd = concat(central);
    const end = concat([
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(cd.length), u32(offset), u16(0),
    ]);
    return concat(locals.concat([cd, end]));
  }

  root.DZPack = { sha1, crc32, buildPbo, readPbo, buildZip, toBytes };
})(typeof window !== 'undefined' ? window : globalThis);
