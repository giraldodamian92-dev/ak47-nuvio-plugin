const PORTAL_URL = "https://pelotalibreplus.pe/";
const PORTAL_REFERER = "https://pelotalibreplus.pe/";
const PORTAL_LABEL = "Pelota Libre";
const UA_MOBILE = "Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

function bytesToUtf8(bytes) {
  let out = "", i = 0;
  while (i < bytes.length) {
    const c = bytes[i++];
    if (c < 128) out += String.fromCharCode(c);
    else if (c > 191 && c < 224) out += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63));
    else out += String.fromCharCode(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63));
  }
  return out;
}

function decodeBase64Text(b64) {
  try {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const norm = b64.replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
    const pad = norm.length % 4;
    const clean = pad ? norm + "=".repeat(4 - pad) : norm;
    let pCount = 0;
    if (clean.endsWith("=")) pCount++;
    if (clean.endsWith("==")) pCount++;
    const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4) - pCount);
    let p = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const c1 = chars.indexOf(clean[i]);
      const c2 = chars.indexOf(clean[i + 1]);
      const c3 = chars.indexOf(clean[i + 2]);
      const c4 = chars.indexOf(clean[i + 3]);
      bytes[p++] = (c1 << 2) | (c2 >> 4);
      if (c3 !== -1 && clean[i + 2] !== "=") bytes[p++] = ((c2 & 15) << 4) | (c3 >> 2);
      if (c4 !== -1 && clean[i + 3] !== "=") bytes[p++] = ((c3 & 3) << 6) | c4;
    }
    return bytesToUtf8(bytes);
  } catch (_) {
    return "";
  }
}

function detectChannel(text) {
  const rules = [
    [/disney\+?\s*(\d*)/i, m => `Disney+ ${m[1] || ""}`.trim()],
    [/espn\s*deportes/i, () => "ESPN Deportes"],
    [/espn\s*premium/i, () => "ESPN Premium"],
    [/espn\s*(\d+)/i, m => `ESPN ${m[1]}`],
    [/\bespn\b/i, () => "ESPN"],
    [/fox\s*sports\s*(\d+)/i, m => `Fox Sports ${m[1]}`],
    [/fox\s*sports/i, () => "Fox Sports"],
    [/tnt\s*sports/i, () => "TNT Sports"],
    [/win\s*sports\+?/i, () => "Win Sports+"],
    [/\btudn\b/i, () => "TUDN"],
    [/dsports|directv/i, () => "DSports (DirecTV)"],
    [/tyc\s*sports/i, () => "TyC Sports"],
    [/movistar/i, () => "Movistar+"],
    [/dazn/i, () => "DAZN España"]
  ];
  for (const [rx, fn] of rules) {
    const m = text.match(rx);
    if (m) return fn(m);
  }
  return `Señal ${PORTAL_LABEL}`;
}

function extractTokens(tmdbId) {
  const raw = decodeURIComponent(String(tmdbId || "")).replace(/^ak47meta:/, "");
  if (/^\d+$/.test(raw.trim())) return [];
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñ\s]/gi, " ")
    .split(/\s+/)
    .filter(w => w.length >= 3 && !["vs", "del", "las", "los", "the", "live", "vivo", "fútbol", "futbol", "fc", "cf", "real"].includes(w));
}

async function resolvePlayerUrl(embedUrl, referer, depth = 0) {
  if (!embedUrl || depth > 2 || /migu|siamcdn|cctv/i.test(embedUrl)) return null;
  try {
    const rMatch = embedUrl.match(/[?&]r=([A-Za-z0-9+/=_-]+)/);
    if (rMatch) {
      const dec = decodeBase64Text(rMatch[1]);
      if (dec.startsWith("http")) return resolvePlayerUrl(dec, embedUrl, depth + 1);
    }
    if (/\.(m3u8|mpd)(\?|$)/i.test(embedUrl)) {
      return { url: embedUrl, headers: { "User-Agent": UA_MOBILE, "Referer": referer }, clearKey: null };
    }
    const res = await fetch(embedUrl, { headers: { "User-Agent": UA_MOBILE, "Referer": referer } });
    const html = await res.text();
    const origin = new URL(embedUrl).origin + "/";

    let clearKey = null;
    const ck = html.match(/["']([0-9a-f]{32})["']\s*:\s*["']([0-9a-f]{32})["']/i);
    if (ck) clearKey = `${ck[1]}:${ck[2]}`;

    const direct = html.match(/["'](https?:\/\/[^"'\s<>]+\.(?:m3u8|mpd)[^"'\s<>]*)["']/i);
    if (direct) {
      return { url: direct[1].replace(/\\\//g, "/"), headers: { "User-Agent": UA_MOBILE, "Referer": origin }, clearKey };
    }
    for (const m of html.matchAll(/atob\(\s*["']([A-Za-z0-9+/=]{20,})["']\s*\)/g)) {
      const dec = decodeBase64Text(m[1]);
      if (dec.startsWith("http")) {
        if (/\.(m3u8|mpd)/i.test(dec)) return { url: dec, headers: { "User-Agent": UA_MOBILE, "Referer": origin }, clearKey };
        const nested = await resolvePlayerUrl(dec, origin, depth + 1);
        if (nested) return nested;
      }
    }
    const iframe = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (iframe && !/google|facebook|ads|banner|chat/i.test(iframe[1])) {
      const nextUrl = iframe[1].startsWith("//") ? "https:" + iframe[1] : new URL(iframe[1], origin).href;
      return resolvePlayerUrl(nextUrl, origin, depth + 1);
    }
  } catch (_) {}
  return null;
}

async function getStreams(tmdbId) {
  const rawName = decodeURIComponent(String(tmdbId || "")).replace(/^ak47meta:/, "").trim();
  const tokens = extractTokens(tmdbId);

  try {
    const res = await fetch(PORTAL_URL, { headers: { "User-Agent": UA_MOBILE, "Referer": PORTAL_REFERER } });
    const html = await res.text();
    const matchedEmbeds = [];
    const allEmbeds = [];

    for (const m of html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const href = m[1].trim();
      const label = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (!/(embed|canal|stream|vivo|eventos|watch|player|r=)/i.test(href)) continue;

      const context = html.slice(Math.max(0, m.index - 280), m.index + m[0].length).replace(/<[^>]+>/g, " ");
      const item = {
        href: href.startsWith("http") ? href : new URL(href, PORTAL_URL).href,
        channel: detectChannel(`${label} ${href}`),
        title: label || rawName || "Evento en Vivo"
      };
      allEmbeds.push(item);
      if (tokens.length > 0 && tokens.some(t => context.toLowerCase().includes(t))) {
        matchedEmbeds.push(item);
      }
    }

    const targetList = (matchedEmbeds.length > 0 ? matchedEmbeds : allEmbeds).slice(0, 10);
    const results = [];
    const seen = new Set();

    for (const item of targetList) {
      const resolved = await resolvePlayerUrl(item.href, PORTAL_REFERER);
      if (!resolved || !resolved.url || seen.has(resolved.url)) continue;
      seen.add(resolved.url);

      const num = results.length + 1;
      const obj = {
        name: `Opción ${num}\n${item.channel}`,
        title: `📺 Cadena: ${item.channel} (${PORTAL_LABEL})\n⚽ Señal: ${item.title}\n🎙️ Idioma: 🇲🇽 Español Latino  |  🎞️ 1080p HD`,
        url: resolved.url,
        quality: "1080p HD",
        headers: resolved.headers
      };
      if (resolved.clearKey) {
        const [kid, key] = resolved.clearKey.split(":");
        obj.drm = { clearKeys: { [kid]: key } };
      }
      results.push(obj);
    }
    return results;
  } catch (_) {
    return [];
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { getStreams };
}
