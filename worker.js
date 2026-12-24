// Okul yönündeki iki durağın (Küçükyalı Metro ve Marmaray) canlı varış bilgisini İETT'den alıp siteye ileten aracı.
// Cloudflare Workers'a olduğu gibi yapıştırılır. Şifre veya anahtar gerektirmez.
// Yalnızca bu iki durak sorulabilir: adres/?durak=metro veya adres/?durak=marmaray
const DURAKLAR = new Map([["metro", "291622"], ["marmaray", "227312"]]);
const kaynak = kod => `https://iett.istanbul/tr/RouteStation/GetStationInfo?dcode=${kod}&langid=1`;
const SANIYE = 20; // İETT'yi yormamak için aynı cevap bu kadar süre tekrar kullanılır

const duz = s => s
  .replace(/<[^>]+>/g, " ")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim();

export function ayikla(html) {
  // Sayfa beklenen yapıda değilse boş liste değil hata ver: "otobüs yok" sanılmasın.
  if (!html.includes("line-list")) throw new Error("beklenmeyen cevap");
  const liste = [];
  for (const [, hat, govde] of html.matchAll(/<span>\s*([^<]+?)\s*<\/span>\s*<p>([\s\S]*?)<\/p>/g)) {
    const b = duz((govde.match(/<b>([\s\S]*?)<\/b>/) || [])[1] || "");
    const dk = b.match(/(\d+)\s*dk/i);
    if (!dk) continue;
    liste.push({
      hat: duz(hat),
      yon: duz(govde.replace(/<b>[\s\S]*?<\/b>/, "")),
      saat: (b.match(/\d{1,2}:\d{2}/) || [""])[0],
      dk: +dk[1],
      kesin: !/(^|[^A-ZÇĞİÖŞÜ])B([^A-ZÇĞİÖŞÜ]|$)/.test(b), // B: henüz kalkmamış veya sinyali sorunlu
    });
  }
  return liste.sort((x, y) => x.dk - y.dk);
}

const cevap = (veri, status, sure) => new Response(JSON.stringify(veri), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "cache-control": sure ? `public, max-age=${sure}` : "no-store",
  },
});

export default {
  async fetch(istek, env, ctx) {
    if (istek.method !== "GET") return cevap({ hata: "yalnızca GET" }, 405, 0);
    const durak = new URL(istek.url).searchParams.get("durak") || "metro";
    const kod = DURAKLAR.get(durak);
    if (!kod) return cevap({ hata: "bilinmeyen durak" }, 400, 0);
    const anahtar = new Request(new URL("/" + durak, istek.url));
    const hazir = await caches.default.match(anahtar);
    if (hazir) return hazir;
    try {
      const r = await fetch(kaynak(kod), { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error("İETT " + r.status);
      const c = cevap({ durak, zaman: Date.now(), otobusler: ayikla(await r.text()) }, 200, SANIYE);
      ctx.waitUntil(caches.default.put(anahtar, c.clone()));
      return c;
    } catch (e) {
      return cevap({ hata: "canlı bilgi alınamadı" }, 502, 0);
    }
  },
};
