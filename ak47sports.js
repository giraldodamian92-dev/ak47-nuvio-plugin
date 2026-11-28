const KEY_STR = "l9K5bT5xC1wP7pK1";
const IV_STR  = "k5K4nN7oU8hL6l19";
const SPORTS_URL = "https://hellobaba.site/sports.txt";

// Decodificador AES-128-CBC puro en JavaScript (funciona en cualquier versión de Nuvio sin depender de librerías externas)
const SBOX = [
  0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
  0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
  0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
  0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
  0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
  0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
  0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
  0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
  0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
  0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
  0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
  0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
  0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
  0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
  0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
  0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16
];
const INV_SBOX = new Array(256);
for (let i = 0; i < 256; i++) INV_SBOX[SBOX[i]] = i;
const RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36];

function gmul(a, b) {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p;
}

function expandKey(keyBytes) {
  const w = new Uint8Array(176);
  w.set(keyBytes);
  let bytesGen = 16, rconIter = 1;
  const temp = new Uint8Array(4);
  while (bytesGen < 176) {
    for (let i = 0; i < 4; i++) temp[i] = w[bytesGen - 4 + i];
    if (bytesGen % 16 === 0) {
      const t = temp[0];
      temp[0] = SBOX[temp[1]] ^ RCON[rconIter - 1];
      temp[1] = SBOX[temp[2]];
      temp[2] = SBOX[temp[3]];
      temp[3] = SBOX[t];
      rconIter++;
    }
    for (let i = 0; i < 4; i++) {
      w[bytesGen] = w[bytesGen - 16] ^ temp[i];
      bytesGen++;
    }
  }
  return w;
}

function decryptBlock(block, w) {
  const s = new Uint8Array(block);
  for (let i = 0; i < 16; i++) s[i] ^= w[160 + i];
  for (let r = 9; r >= 1; r--) {
    let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
    t = s[10]; s[10] = s[2]; s[2] = t; t = s[14]; s[14] = s[6]; s[6] = t;
    t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
    for (let i = 0; i < 16; i++) s[i] = INV_SBOX[s[i]] ^ w[r * 16 + i];
    for (let c = 0; c < 4; c++) {
      const i = c * 4;
      const a0 = s[i], a1 = s[i+1], a2 = s[i+2], a3 = s[i+3];
      s[i]   = gmul(a0,0x0e)^gmul(a1,0x0b)^gmul(a2,0x0d)^gmul(a3,0x09);
      s[i+1] = gmul(a0,0x09)^gmul(a1,0x0e)^gmul(a2,0x0b)^gmul(a3,0x0d);
      s[i+2] = gmul(a0,0x0d)^gmul(a1,0x09)^gmul(a2,0x0e)^gmul(a3,0x0b);
      s[i+3] = gmul(a0,0x0b)^gmul(a1,0x0d)^gmul(a2,0x09)^gmul(a3,0x0e);
    }
  }
  let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
  t = s[10]; s[10] = s[2]; s[2] = t; t = s[14]; s[14] = s[6]; s[6] = t;
  t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
  for (let i = 0; i < 16; i++) s[i] = INV_SBOX[s[i]] ^ w[i];
  return s;
}

function base64ToBytes(b64) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, "");
  const len = clean.length;
  let pad = 0;
  if (clean[len - 1] === "=") pad++;
  if (clean[len - 2] === "=") pad++;
  const bytes = new Uint8Array((len * 3) / 4 - pad);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = chars.indexOf(clean[i]);
    const c2 = chars.indexOf(clean[i + 1]);
    const c3 = chars.indexOf(clean[i + 2]);
    const c4 = chars.indexOf(clean[i + 3]);
    bytes[p++] = (c1 << 2) | (c2 >> 4);
    if (c3 !== -1 && clean[i + 2] !== "=") bytes[p++] = ((c2 & 15) << 4) | (c3 >> 2);
    if (c4 !== -1 && clean[i + 3] !== "=") bytes[p++] = ((c3 & 3) << 6) | c4;
  }
  return bytes;
}

function decryptAesCbc(base64Str) {
  const keyBytes = new TextEncoder().encode(KEY_STR);
  const ivBytes = new TextEncoder().encode(IV_STR);
  const cipherBytes = base64ToBytes(base64Str);
  const w = expandKey(keyBytes);
  const out = new Uint8Array(cipherBytes.length);
  let prev = ivBytes;
  for (let i = 0; i < cipherBytes.length; i += 16) {
    const block = cipherBytes.subarray(i, i + 16);
    const dec = decryptBlock(block, w);
    for (let j = 0; j < 16; j++) out[i + j] = dec[j] ^ prev[j];
    prev = block;
  }
  const padLen = out[out.length - 1];
  const unpadded = (padLen > 0 && padLen <= 16) ? out.subarray(0, out.length - padLen) : out;
  return new TextDecoder("utf-8").decode(unpadded);
}

function parseM3U(m3uText) {
  const lines = m3uText.split(/\r?\n/);
  const list = [];
  let current = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF:")) {
      const nameMatch = line.match(/,(.*)$/);
      current = { title: nameMatch ? nameMatch[1].trim() : "AK47 Live", headers: {} };
    } else if (line.startsWith("#EXTVLCOPT:") && current) {
      const opt = line.replace("#EXTVLCOPT:", "").trim();
      if (opt.startsWith("http-user-agent=")) current.headers["User-Agent"] = opt.replace("http-user-agent=", "");
      if (opt.startsWith("http-referrer=")) current.headers["Referer"] = opt.replace("http-referrer=", "");
    } else if (!line.startsWith("#") && current) {
      const [url, pipeHeaders] = line.split("|");
      current.url = url.trim();
      if (pipeHeaders) {
        pipeHeaders.split("&").forEach(pair => {
          const [k, v] = pair.split("=");
          if (k && v) current.headers[k.trim()] = decodeURIComponent(v.trim());
        });
      }
      if (current.url) list.push(current);
      current = null;
    }
  }
  return list;
}

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const res = await fetch(SPORTS_URL, { headers: { "User-Agent": "okhttp/4.9.3" } });
    const encrypted = await res.text();
    const rawData = JSON.parse(decryptAesCbc(encrypted));
    const list = Array.isArray(rawData) ? rawData : (rawData.data || rawData.categories || Object.values(rawData));

    const results = [];
    for (const item of list) {
      const cat = item.cat || item;
      if (!cat || String(cat.visible) === "false" || !cat.api) continue;

      const plRes = await fetch(cat.api, { headers: { "User-Agent": "okhttp/4.9.3" } });
      let m3u = (await plRes.text()).trim();
      if (!m3u.startsWith("#EXTM3U")) {
        try { m3u = decryptAesCbc(m3u); } catch (_) {}
      }

      const channels = parseM3U(m3u);
      for (const ch of channels) {
        results.push({
          name: `AK47 - ${cat.name}`,
          title: `🔴 ${ch.title}`,
          url: ch.url,
          quality: "HD",
          headers: ch.headers
        });
      }
    }
    return results;
  } catch (e) {
    return [];
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { getStreams };
}
