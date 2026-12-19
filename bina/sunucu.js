#!/usr/bin/env node
/* bina/sunucu.js — Bina ekranının canlı durumu (bağımlılık yok).
   Kullanım:  node bina/sunucu.js [--repo <git klasörü>] [--port 8781]
   Uçlar:     /            → bina.html
              /durum.json  → {katlar, olaylar, gh}

   Işıklar yalnız GERÇEK olaydan yanar:
   - tanı / kategori : ~/.gad-sema/olaylar.jsonl (sema_harita aleti yazar)
                       (dosya yolu GADSEMA_OLAY ortam değişkeniyle değiştirilebilir — testler için)
   - dağıtım         : izlenen depoda git commit (reflog "commit…") ve git push
                       (origin dalı ilerler VE yeni uç yerel HEAD'in atası olur)
   - haber           : gh bildirim sayısı artınca (gh girişliyse; 30 sn'de bir)

   Kategorizasyon, tanının hemen ARDINDAN yanar: tanıdan türeyen olayda raflar
   tanı penceresi bitince başlar (SIRA_GECIKME). Kendi olayı varsa hemen yanar.
*/
"use strict";
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");

/* olaydan sonra ışığın yanma süresi (ms) — kat başına */
const PENCERE_MS = { tani: 8000, kategori: 12000, dagitim: 12000, haber: 15000 };
/* başka kattan türeyen olayda bu kat kaç ms sonra başlar (tanı → kategori sırası) */
const SIRA_GECIKME = { kategori: 8000 };
const OLAY_DOSYA = process.env.GADSEMA_OLAY || path.join(os.homedir(), ".gad-sema", "olaylar.jsonl");
const KAT_ADI = { tani: "Tanı merkezi", kategori: "Kategorizasyon", dagitim: "Dağıtım merkezi", haber: "Haber alma" };
const ILK_OKUMA_SINIRI = 256 * 1024;   // dosya büyükse yalnız sondan bu kadar okunur

let repo = path.resolve(__dirname, "..");   // varsayılan: bu depo
const olaylar = [];                          // {t, kat, ne, etki[]}
let dosyaOfset = -1;                         // -1: henüz hiç okunmadı

function olayEkle(kat, ne, etki, seviye) {
  olaylar.push({ t: Date.now(), kat, ne: String(ne).slice(0, 160), etki: etki || [kat], seviye: seviye || null });
  if (olaylar.length > 60) olaylar.splice(0, olaylar.length - 60);
}

/* ---- aletlerin yazdığı olay dosyası ---- */
function olayDosyasiOku() {
  try {
    const boy = fs.statSync(OLAY_DOSYA).size;
    let atlaIlkSatir = false;
    if (dosyaOfset < 0) {                                    // ilk okuma
      dosyaOfset = Math.max(0, boy - ILK_OKUMA_SINIRI);
      atlaIlkSatir = dosyaOfset > 0;                         // yarım satır olabilir
    }
    if (boy < dosyaOfset) dosyaOfset = 0;                    // dosya döndürülmüş / kısalmış
    if (boy === dosyaOfset) return;
    const fd = fs.openSync(OLAY_DOSYA, "r");
    const buf = Buffer.alloc(boy - dosyaOfset);
    fs.readSync(fd, buf, 0, buf.length, dosyaOfset);
    fs.closeSync(fd);
    const son = buf.lastIndexOf(10);                         // yalnız TAM satırlar tüketilir;
    if (son < 0) return;                                     // yazar şu an satırın ortasında olabilir
    dosyaOfset += son + 1;
    const satirlar = buf.subarray(0, son).toString("utf8").split("\n");
    if (atlaIlkSatir) satirlar.shift();
    for (const satir of satirlar) {
      if (!satir.trim()) continue;
      try {
        const e = JSON.parse(satir);
        if (!e || !KAT_ADI[e.kat]) continue;                 // bilinmeyen kat: ışık yakmaz
        const t = e.t ? new Date(e.t).getTime() : Date.now();
        if (!Number.isFinite(t)) continue;
        const etki = Array.isArray(e.etki) ? e.etki.filter((k) => KAT_ADI[k]) : [e.kat];
        olaylar.push({ t, kat: e.kat, ne: String(e.ne || "").slice(0, 160), etki: etki.length ? etki : [e.kat],
          seviye: e.seviye === "hata" ? "hata" : null });
      } catch (_) { /* bozuk satır atlanır */ }
    }
    olaylar.sort((a, b) => a.t - b.t);
    if (olaylar.length > 60) olaylar.splice(0, olaylar.length - 60);
  } catch (_) { /* dosya henüz yok */ }
}

/* ---- git izleme: commit ve push ---- */
function git(args) {
  return new Promise((res) => execFile("git", ["-C", repo, ...args], { timeout: 4000 }, (err, out) => res(err ? null : String(out).trim())));
}
let sonHead = null, sonUzak = null, dal = null, gitIlkTarama = true, gitTaramada = false;
function gitSifirla() { sonHead = null; sonUzak = null; dal = null; gitIlkTarama = true; }
async function gitTara() {
  if (gitTaramada) return;
  gitTaramada = true;
  try {
    const h = await git(["rev-parse", "HEAD"]);
    if (!h) return;                                // repo değil / henüz commit yok
    /* commit: HEAD değişti VE reflog'un son kaydı bir commit. checkout/pull/reset ışık yakmaz. */
    if (h !== sonHead) {
      if (sonHead !== null) {
        const gs = (await git(["reflog", "-1", "--format=%gs"])) || "";
        if (/^commit/.test(gs)) {
          const msg = (await git(["log", "-1", "--pretty=%s"])) || "";
          olayEkle("dagitim", `commit ${h.slice(0, 7)} · ${msg.slice(0, 60)}`, ["dagitim"]);
        }
      }
      sonHead = h;
    }
    /* push: origin/<dal> ilerledi VE yeni uç yerel HEAD'in atası (fetch ile gelen başkasının commit'i push değildir) */
    const d = await git(["rev-parse", "--abbrev-ref", "HEAD"]);
    if (d !== dal) { dal = d; sonUzak = null; gitIlkTarama = true; }   // dal değişti: yeniden başla, olay yok
    if (dal && dal !== "HEAD") {
      const u = await git(["rev-parse", `refs/remotes/origin/${dal}`]);
      if (u && u !== sonUzak && !gitIlkTarama) {
        const ata = await git(["merge-base", "--is-ancestor", u, "HEAD"]);   // "" = evet, null = hayır
        if (ata !== null) olayEkle("dagitim", `push → origin/${dal} ${u.slice(0, 7)}`, ["dagitim"]);
      }
      sonUzak = u || sonUzak;
    }
    gitIlkTarama = false;
  } finally { gitTaramada = false; }
}

/* ---- gh bildirimleri ---- */
let sonBildirim = null, ghDurum = "bekleniyor";   // bekleniyor | hazır | yok | girişsiz
function ghTara() {
  execFile("gh", ["api", "notifications", "--jq", "length"], { timeout: 8000 }, (err, out) => {
    if (err) { ghDurum = err.code === "ENOENT" ? "yok" : "girişsiz"; return; }
    const n = parseInt(String(out).trim(), 10);
    if (!Number.isFinite(n)) { ghDurum = "girişsiz"; return; }
    ghDurum = "hazır";
    if (sonBildirim !== null && n > sonBildirim) olayEkle("haber", `yeni bildirim · ${n} okunmamış`, ["haber"]);
    sonBildirim = n;
  });
}

/* ---- durum ---- */
const iso = (t) => new Date(t).toISOString();
function durum(simdi) {
  simdi = simdi || Date.now();
  const katlar = {};
  for (const k of Object.keys(KAT_ADI)) {
    let aktif = false, son = null, sayi = 0, hata = false;
    for (const e of olaylar) {
      if (!(e.etki.includes(k) || e.kat === k)) continue;
      sayi++;
      const gecikme = e.kat === k ? 0 : (SIRA_GECIKME[k] || 0);
      const bas = e.t + gecikme;
      if (simdi >= bas && simdi < bas + PENCERE_MS[k]) { aktif = true; hata = e.seviye === "hata"; }
      if (bas <= simdi && (!son || bas >= son.bas)) son = { bas, ne: e.ne };
    }
    katlar[k] = { ad: KAT_ADI[k], aktif, hata: aktif && hata, son: son ? iso(son.bas) : null, ne: son ? son.ne : null, sayi };
  }
  return { katlar, olaylar: olaylar.slice(-20), repo, gh: ghDurum, simdi: iso(simdi) };
}

/* ---- sunucu ---- */
function sunucuKur() {
  return http.createServer((req, res) => {
    if (req.url.startsWith("/durum.json")) {
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify(durum()));
    } else if (req.url === "/" || req.url.startsWith("/bina.html")) {
      fs.readFile(path.join(__dirname, "bina.html"), (e, b) => {
        if (e) { res.writeHead(404); res.end("bina.html yok"); return; }
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(b);
      });
    } else { res.writeHead(404); res.end("yok"); }
  });
}

function repoAyarla(yol) { repo = path.resolve(yol); gitSifirla(); }

if (require.main === module) {
  let port = 8781;
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === "--repo") repoAyarla(process.argv[++i] || "");
    else if (process.argv[i] === "--port") port = parseInt(process.argv[++i], 10) || port;
  }
  olayDosyasiOku(); gitTara(); ghTara();
  setInterval(olayDosyasiOku, 800);
  setInterval(gitTara, 2000);
  setInterval(ghTara, 30000);
  sunucuKur().listen(port, "127.0.0.1", () => console.log(`bina: http://127.0.0.1:${port}/ · repo: ${repo}`));
} else {
  module.exports = { durum, olayDosyasiOku, gitTara, olayEkle, repoAyarla, olaylar, KAT_ADI, OLAY_DOSYA, PENCERE_MS, SIRA_GECIKME };
}
