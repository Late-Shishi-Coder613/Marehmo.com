'use strict';
const zlib = require('zlib');
// Reads a zip held in memory. Returns a Map of name -> contents (folders left out). Throws when it is not a sound zip.
module.exports = (buf, limit = 600e6) => {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Not a zip file');
  const out = new Map(); let p = buf.readUInt32LE(e + 16), total = 0;
  for (let n = buf.readUInt16LE(e + 10); n > 0; n--) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Damaged zip file');
    const how = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), full = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    p += 46 + nl + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    if (name.endsWith('/')) continue;
    if ((total += full) > limit) throw new Error('Too big');
    if (buf.readUInt32LE(at) !== 0x04034b50) throw new Error('Damaged zip file');
    const s = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), raw = buf.subarray(s, s + size);
    if (raw.length !== size || (how !== 0 && how !== 8)) throw new Error('Damaged zip file');
    const data = how ? zlib.inflateRawSync(raw, { maxOutputLength: full + 1 }) : raw;
    if (data.length !== full) throw new Error('Damaged zip file');
    out.set(name, data);
  }
  return out;
};
