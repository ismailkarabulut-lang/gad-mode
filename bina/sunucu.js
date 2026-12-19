#!/usr/bin/env node
/* bina/sunucu.js — Bina ekranının canlı durumu (bağımlılık yok).
   Kullanım:  node bina/sunucu.js [--repo <git klasörü>] [--port 8781]
   Uçlar:     /            → bina.html
              /durum.json  → {katlar, olaylar}

   Işıklar yalnız GERÇEK olaydan yanar:
   - tanı / kategori : ~/.gad-sema/olaylar.jsonl (sema_harita aleti yazar)
   - dağıtım         : izlenen depoda git commit ve git push (origin dalı ilerleyince)
   - haber           : gh bildirim sayısı artınca (gh girişliyse; 30 sn'de bir)
*/
"use strict";
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");

const PENCERE_MS = 25000;      // olaydan sonra ışık bu süre yanar
const OLAY_DOSYA = path.join(os.homedir(), ".gad-sema", "olaylar.jsonl");
const KAT_ADI = { tani: "Tanı merkezi", kategori: "Kategorizasyon", dagitim: "Dağıtım merkezi", haber: "Haber alma" };

let repo = null, port = 8781;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === "--repo") repo = path.resolve(process.argv[++i] || "");
  else if (process.argv[i] === "--port") port = parseInt(process.argv[++i], 10) || port;
}
if (!repo) repo = path.resolve(__dirname, "..");   // varsayılan: bu depo

const olaylar = [];             // {t, kat, ne, etki[]}
let dosyaOfset = 0;

function olayEkle(kat, ne, etki) {
  const t = Date.now();
  olaylar.push({ t, kat, ne: String(ne).slice(0, 160), etki: etki || [kat] });
  if (olaylar.length > 60) olaylar.splice(0, olaylar.length - 60);
}

/* ---- aletlerin yazdığı olay dosyası ---- */
function olayDosyasiOku() {
  try {
    const boy = fs.statSync(OLAY_DOSYA).size;
    if (boy < dosyaOfset) dosyaOfset = 0;                    // dosya döndürülmüş
    if (boy === dosyaOfset) return;
    const fd = fs.openSync(OLAY_DOSYA, "r");
    const buf = Buffer.alloc(boy - dosyaOfset);
    fs.readSync(fd, buf, 0, buf.length, dosyaOfset);
    fs.closeSync(fd);
    dosyaOfset = boy;
    for (const satir of buf.toString("utf8").split("\n")) {
      if (!satir.trim()) continue;
      try {
        const e = JSON.parse(satir);
        const t = e.t ? new Date(e.t).getTime() : Date.now();
        olaylar.push({ t, kat: e.kat, ne: e.ne || "", etki: e.etki || [e.kat] });
      } catch (_) { /* bozuk satır atlanır */ }
    }
    if (olaylar.length > 60) olaylar.splice(0, olaylar.length - 60);
  } catch (_) { /* dosya henüz yok */ }
}

/* ---- git izleme: commit ve push ---- */
function git(args) {
  return new Promise((res) => execFile("git", ["-C", repo, ...args], { timeout: 4000 }, (err, out) => res(err ? null : String(out).trim())));
}
let sonHead = null, sonUzak = null, dal = null;
async function gitTara() {
  const h = await git(["rev-parse", "HEAD"]);
  if (!h) return;                                  // repo değil / boş
  if (h !== sonHead) {
    if (sonHead !== null) {
      const msg = (await git(["log", "-1", "--pretty=%s"])) || "";
      olayEkle("dagitim", `commit ${h.slice(0, 7)} · ${msg.slice(0, 60)}`, ["dagitim"]);
    }
    sonHead = h;
  }
  if (!dal) dal = await git(["rev-parse", "--abbrev-ref", "HEAD"]);
  if (dal && dal !== "HEAD") {
    const u = await git(["rev-parse", `refs/remotes/origin/${dal}`]);
    if (u && sonUzak !== null && u !== sonUzak) {
      olayEkle("dagitim", `push → origin/${dal} ${u.slice(0, 7)}`, ["dagitim"]);
    }
    if (u) sonUzak = u;
  }
}

/* ---- gh bildirimleri ---- */
let sonBildirim = null;
function ghTara() {
  execFile("gh", ["api", "notifications", "--jq", "length"], { timeout: 8000 }, (err, out) => {
    if (err) return;
    const n = parseInt(String(out).trim(), 10);
    if (!Number.isFinite(n)) return;
    if (sonBildirim !== null && n > sonBildirim) olayEkle("haber", `yeni bildirim · ${n} okunmamış`, ["haber"]);
    sonBildirim = n;
  });
}

/* ---- durum ---- */
function durum() {
  const simdi = Date.now();
  const katlar = {};
  for (const k of Object.keys(KAT_ADI)) {
    const ilgili = olaylar.filter((e) => e.etki.includes(k) || e.kat === k);
    const son = ilgili.length ? ilgili[ilgili.length - 1] : null;
    katlar[k] = {
      ad: KAT_ADI[k],
      aktif: !!(son && simdi - son.t < PENCERE_MS),
      son: son ? iso(son.t) : null,
      ne: son ? son.ne : null,
      sayi: ilgili.length,
    };
  }
  return { katlar, olaylar: olaylar.slice(-20), repo, simdi: iso(simdi) };
}
const iso = (t) => new Date(t).toISOString();

/* ---- sunucu ---- */
const sunucu = http.createServer((req, res) => {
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

olayDosyasiOku(); gitTara(); ghTara();
setInterval(olayDosyasiOku, 800);
setInterval(gitTara, 2000);
setInterval(ghTara, 30000);
sunucu.listen(port, "127.0.0.1", () => console.log(`bina: http://127.0.0.1:${port}/ · repo: ${repo}`));
