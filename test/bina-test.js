/* bina testleri — node test/bina-test.js · hepsi geçmeli
   Sunucu mantığı (olay → ışık, sıra, süre, git commit/push) ve bina.html çizimi (sahte tuvalle).
   Gerçek ~/.gad-sema/olaylar.jsonl'a dokunmaz; git işleri geçici klasörde, uzak = yerel boş depo (ağ yok).
   BINA_DUMP=<klasör> verilirse her kat için bir .ppm kare yazar (gözle bakmak için). */
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");
const { execFileSync } = require("child_process");

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "bina-test-"));
const OLAY = path.join(TMP, "olaylar.jsonl");
process.env.GADSEMA_OLAY = OLAY;                           // sunucu.js yüklenmeden ÖNCE
const S = require("../bina/sunucu.js");

let gecen = 0, dusen = 0;
const bekleyen = [];
function t(ad, f) { bekleyen.push([ad, f]); }
function esit(a, b, m) { if (a !== b) throw new Error((m || "") + " beklenen " + JSON.stringify(b) + " gelen " + JSON.stringify(a)); }
function dogru(v, m) { if (!v) throw new Error(m || "doğru değil"); }
const yerelISO = (ms) => new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19);   // hermes _olay biçimi: saat dilimsiz
const yaz = (o) => fs.appendFileSync(OLAY, JSON.stringify(o) + "\n");
const temizle = () => { S.olaylar.length = 0; fs.writeFileSync(OLAY, ""); S.olayDosyasiOku(); };
const aktifler = (d) => Object.keys(d.katlar).filter((k) => d.katlar[k].aktif).join();

/* ---------------- sunucu ---------------- */
t("B1 olay yokken hiçbir kat yanmaz (süs yok)", () => {
  temizle(); esit(aktifler(S.durum()), "");
});
t("B2 hermes biçimli tanı olayı: tanı hemen yanar, kategori tanıdan SONRA", () => {
  temizle(); const t0 = Date.now();
  yaz({ t: yerelISO(t0), kat: "tani", ne: "sema haritası · x", etki: ["tani", "kategori"] });
  S.olayDosyasiOku();
  esit(aktifler(S.durum(t0 + 1500)), "tani", "t+1.5sn");
  esit(aktifler(S.durum(t0 + S.SIRA_GECIKME.kategori + 1500)), "kategori", "tanıdan sonra");
});
t("B3 pencere bitince ışık söner", () => {
  temizle(); const t0 = Date.now();
  yaz({ t: yerelISO(t0), kat: "dagitim", ne: "köprü", etki: ["dagitim"] }); S.olayDosyasiOku();
  esit(aktifler(S.durum(t0 + 2000)), "dagitim");
  esit(aktifler(S.durum(t0 + S.PENCERE_MS.dagitim + 3000)), "");
});
t("B4 bozuk satır ve bilinmeyen kat ışık yakmaz, sunucu düşmez", () => {
  temizle(); fs.appendFileSync(OLAY, "{bozuk\n"); yaz({ t: yerelISO(Date.now()), kat: "uydurma", ne: "x" }); S.olayDosyasiOku();
  esit(aktifler(S.durum()), ""); esit(S.olaylar.length, 0);
});
t("B5 yarım satır tüketilmez, tamamlanınca okunur", () => {
  temizle(); const parca = JSON.stringify({ t: yerelISO(Date.now()), kat: "haber", ne: "n", etki: ["haber"] });
  fs.appendFileSync(OLAY, parca.slice(0, 20)); S.olayDosyasiOku(); esit(S.olaylar.length, 0, "yarım satır");
  fs.appendFileSync(OLAY, parca.slice(20) + "\n"); S.olayDosyasiOku(); esit(S.olaylar.length, 1, "tamamlanan satır");
});

const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", GIT_CONFIG_GLOBAL: "/dev/null" };
const g = (cwd, ...a) => execFileSync("git", ["-C", cwd, ...a], { env: GIT_ENV, encoding: "utf8" }).trim();
const dagitimSayisi = () => S.olaylar.filter((e) => e.kat === "dagitim").length;
t("B6 git: commit yanar; checkout yanmaz; push yanar; fetch ile gelen başkası push sayılmaz", async () => {
  temizle();
  const uzak = path.join(TMP, "uzak.git"), depo = path.join(TMP, "depo");
  execFileSync("git", ["init", "-q", "--bare", uzak], { env: GIT_ENV });
  fs.mkdirSync(depo); g(depo, "init", "-q", "-b", "main"); g(depo, "remote", "add", "origin", uzak);
  fs.writeFileSync(path.join(depo, "a.txt"), "1"); g(depo, "add", "."); g(depo, "commit", "-qm", "ilk");
  S.repoAyarla(depo); await S.gitTara();                       // taban çizgisi
  esit(dagitimSayisi(), 0, "taban çizgisinde olay");
  fs.writeFileSync(path.join(depo, "a.txt"), "2"); g(depo, "commit", "-qam", "ikinci"); await S.gitTara();
  esit(dagitimSayisi(), 1, "commit"); dogru(/commit .* · ikinci/.test(S.olaylar[S.olaylar.length - 1].ne), "commit metni");
  g(depo, "checkout", "-qb", "yan"); await S.gitTara(); g(depo, "checkout", "-q", "main"); await S.gitTara();
  esit(dagitimSayisi(), 1, "checkout ışık yaktı");
  g(depo, "push", "-q", "origin", "main"); await S.gitTara();
  esit(dagitimSayisi(), 2, "ilk push (uzak dal ilk kez doğuyor) sayılmadı");
  dogru(/^push → origin\/main/.test(S.olaylar[S.olaylar.length - 1].ne), "push metni: " + S.olaylar[S.olaylar.length - 1].ne);
  fs.writeFileSync(path.join(depo, "a.txt"), "3"); g(depo, "commit", "-qam", "ucuncu"); await S.gitTara();
  g(depo, "push", "-q", "origin", "main"); await S.gitTara();
  esit(S.olaylar.filter((e) => /^push/.test(e.ne)).length, 2, "ikinci push sayılmadı");
  const once = dagitimSayisi();
  const baska = g(depo, "commit-tree", "-p", "main~1", "-m", "baskasi", "main^{tree}");   // HEAD'in atası OLMAYAN uç
  g(depo, "update-ref", "refs/remotes/origin/main", baska); await S.gitTara();
  esit(dagitimSayisi(), once, "fetch ile gelen başkası push sayıldı");
});

/* ---------------- bina.html (sahte tuval + sahte DOM) ---------------- */
const HTML = fs.readFileSync(path.join(__dirname, "..", "bina", "bina.html"), "utf8");
const BETIK = HTML.match(/<script>([\s\S]*)<\/script>/)[1];
function hexRgb(h) { h = h.replace("#", ""); if (h.length === 3) h = h.split("").map((x) => x + x).join(""); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); }
function dom(durumDonus) {
  const el = {}, vuruslar = { n: 0, tasma: 0 };
  const yap = (id) => {
    const e = { id, classes: new Set(), textContent: "", innerHTML: "", buf: null,
      classList: { toggle: (n, v) => (v ? e.classes.add(n) : e.classes.delete(n)) },
      querySelector: () => (e._durum = e._durum || { textContent: "" }) };
    if (id.startsWith("cv-")) {
      e.buf = new Uint8Array(160 * 40 * 3);
      e.getContext = () => ({ globalAlpha: 1, fillStyle: "#000", fillRect(x, y, w, h) {
        vuruslar.n++; const [R, G, B] = hexRgb(this.fillStyle), a = this.globalAlpha;
        if (x < 0 || y < 0 || x + w > 160 || y + h > 40) vuruslar.tasma++;
        for (let j = Math.max(0, y); j < Math.min(40, y + h); j++) for (let i = Math.max(0, x); i < Math.min(160, x + w); i++) {
          const o = (j * 160 + i) * 3; e.buf[o] = e.buf[o] * (1 - a) + R * a; e.buf[o + 1] = e.buf[o + 1] * (1 - a) + G * a; e.buf[o + 2] = e.buf[o + 2] * (1 - a) + B * a;
        }
      } });
    }
    return e;
  };
  const document = { getElementById: (id) => (el[id] = el[id] || yap(id)) };
  const kuyruk = [];
  const sandbox = { document, vuruslar, el, kuyruk, requestAnimationFrame: (f) => kuyruk.push(f), setTimeout: () => 0,
    fetch: async () => ({ ok: true, json: async () => durumDonus() }) };
  vm.createContext(sandbox); vm.runInContext(BETIK, sandbox);
  return sandbox;
}
const hash = (b) => require("crypto").createHash("md5").update(b).digest("hex");
const tum = ["tani", "kategori", "dagitim", "haber"];

t("B7 katlar yukarıdan aşağıya doğru adlarla ve sırayla duruyor", () => {
  const sira = ["TANI MERKEZİ", "KATEGORİZASYON", "DAĞITIM MERKEZİ", "HABER ALMA"].map((a) => HTML.indexOf("<b>" + a + "</b>"));
  dogru(sira.every((i) => i > 0), "ad eksik: " + sira); dogru(sira.every((v, i) => !i || v > sira[i - 1]), "sıra bozuk: " + sira);
});
t("B8 her katın çizimi boş değil, aktifken hareketli (iki an farklı); tanı ve dağıtım kenara taşmaz", () => {
  const w = dom(() => ({ katlar: {}, olaylar: [] }));
  for (const k of tum) {
    const c = w.document.getElementById("cv-" + k);
    w.ciz(k, true, 1000); const a = hash(c.buf);
    w.ciz(k, true, 1900); const b = hash(c.buf);
    dogru(a !== b, k + ": aktifken hareket yok");
    dogru(c.buf.some((v) => v > 0), k + ": boş kare");
    if (k === "tani" || k === "dagitim") {                     // (kategoride dosya tavandan girer, halka sinyali kırpılır: bilerek)
      w.vuruslar.tasma = 0; for (let T = 0; T < 5000; T += 100) w.ciz(k, true, T);
      esit(w.vuruslar.tasma, 0, k + ": tuval kenarına taşma");
    }
  }
});
t("B9 beklerken kat statik ve aktiften farklı (süs animasyonu yok)", () => {
  const w = dom(() => ({ katlar: {}, olaylar: [] }));
  for (const k of tum) {
    const c = w.document.getElementById("cv-" + k);
    w.ciz(k, false, 0); const a = hash(c.buf); w.ciz(k, false, 1234); const b = hash(c.buf); w.ciz(k, true, 1234); const d = hash(c.buf);
    esit(a, b, k + ": bekleme karesi zamanla değişiyor"); dogru(a !== d, k + ": aktif = bekleme");
  }
});
t("B10 döngü: olay yokken bekleme bir kez çizilir sonra durur; aktif kat sürekli çizilir", async () => {
  let durum = { katlar: { tani: { aktif: false }, kategori: { aktif: false }, dagitim: { aktif: false }, haber: { aktif: false } }, olaylar: [], simdi: new Date().toISOString() };
  const w = dom(() => durum); await new Promise((r) => setImmediate(r));
  let T = 100; const turla = (n) => { for (let i = 0; i < n; i++) { const f = w.kuyruk.shift(); T += 60; f(T); } };
  turla(3); const n0 = w.vuruslar.n; turla(20); esit(w.vuruslar.n, n0, "olay yokken boyama sürüyor");
  durum = { ...durum, katlar: { ...durum.katlar, dagitim: { aktif: true, ne: "commit abc" } } };
  w.yaz(durum); dogru(w.el["kat-dagitim"].classes.has("aktif"), "kat sınıfı"); dogru(!w.el["kat-tani"].classes.has("aktif"), "başka kat yandı");
  turla(10); dogru(w.vuruslar.n > n0, "aktifken boyama yok");
  dogru(/çalışıyor · commit abc/.test(w.el["kat-dagitim"]._durum.textContent), "durum metni");
});
t("B11 haber katı: gh yoksa bunu söyler, ışık yakmaz", async () => {
  const w = dom(() => ({ katlar: {}, olaylar: [] }));
  w.yaz({ katlar: { haber: { aktif: false, son: null, ne: null } }, olaylar: [], gh: "girişsiz", simdi: new Date().toISOString() });
  dogru(/gh girişsiz/.test(w.el["kat-haber"]._durum.textContent)); dogru(!w.el["kat-haber"].classes.has("aktif"));
});

t("B12 hata: köprü SIR_VAR derse dağıtım katı hata bayrağı ve kırmızı sınıfı alır", () => {
  temizle(); const t0 = Date.now();
  yaz({ t: yerelISO(t0), kat: "dagitim", ne: "köprü: SIR_VAR evet · x", etki: ["dagitim"], seviye: "hata" });
  S.olayDosyasiOku();
  const d = S.durum(t0 + 1500);
  dogru(d.katlar.dagitim.hata === true, "hata bayrağı yok");
  const w = dom(() => ({ katlar: {}, olaylar: [] }));
  w.yaz(d); dogru(w.el["kat-dagitim"].classes.has("hata"), "kırmızı sınıf yok");
  temizle(); yaz({ t: yerelISO(t0), kat: "dagitim", ne: "köprü raporu · x", etki: ["dagitim"] });
  S.olayDosyasiOku();
  esit(S.durum(t0 + 1500).katlar.dagitim.hata, false, "normal köprüde hata bayrağı");
  const w2 = dom(() => ({ katlar: {}, olaylar: [] }));
  w2.yaz(S.durum(t0 + 1500)); dogru(!w2.el["kat-dagitim"].classes.has("hata"), "kırmızı sınıf sönmeli");
});

if (process.env.BINA_DUMP) t("B12 (görsel) kareleri .ppm olarak yaz", () => {
  const w = dom(() => ({ katlar: {}, olaylar: [] })); fs.mkdirSync(process.env.BINA_DUMP, { recursive: true });
  for (const k of tum) for (const [ad, ak, T] of [["bekle", false, 0], ["aktif1", true, 700], ["aktif2", true, 1500], ["aktif3", true, 2300]]) {
    const c = w.document.getElementById("cv-" + k); w.ciz(k, ak, T);
    fs.writeFileSync(path.join(process.env.BINA_DUMP, `${k}-${ad}.ppm`), Buffer.concat([Buffer.from("P6\n160 40\n255\n"), Buffer.from(c.buf)]));
  }
});

(async () => {
  for (const [ad, f] of bekleyen) {
    try { await f(); gecen++; console.log("  ✓ " + ad); } catch (e) { dusen++; console.log("  ✗ " + ad + " — " + e.message); }
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log("\n" + gecen + " geçti · " + dusen + " düştü");
  process.exit(dusen ? 1 : 0);
})();
