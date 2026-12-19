#!/usr/bin/env node
/* kopru.js — devral'ın 2. adımı: commit'ten ÖNCE temizlik raporu.
   Hiçbir şeyi silmez, değiştirmez. Tek yazma: --gitignore-yaz (yalnız EKSİK satırları .gitignore'a ekler).
   Sır DEĞERİNİ asla yazmaz: yalnız dosya:satır ve tür.
   Bağımlılık yok (yalnız node). */
const fs = require("fs");
const path = require("path");

const YARDIM = `kopru · commit öncesi temizlik raporu
  node kopru.js <klasör> [--json] [--gitignore-yaz]

  --json            makine okunur çıktı
  --gitignore-yaz   .gitignore'a yalnız EKSİK "kesin" satırları ekler (silmez, var olanı değiştirmez)

Çıkış kodu: 0 rapor üretildi · 1 kullanım hatası`;

const MB = 1024 * 1024;
const KESIN_DIZIN = ["node_modules", "__pycache__", ".venv", "venv", ".gradle", ".pytest_cache", ".mypy_cache", ".dart_tool"];
const DIKKAT_DIZIN = ["dist", "build", ".next", "target", "coverage", ".idea", "Pods"];
const HIC_GIRME = new Set([".git", ...KESIN_DIZIN, ...DIKKAT_DIZIN]);
const SIR_AD = /^(\.env(\..+)?|.+\.pem|.+\.key|id_rsa.*|id_ed25519.*|.+\.p12|.+\.pfx|.+\.keystore|.+\.jks|secrets?(\..+)?|credentials(\..+)?|service-account.*\.json)$/i;
const SIR_ORNEK = /\.(example|sample|template|dist)$/i;
const ESKI_KOPYA = /(\.(bak|old|orig|swp|tmp)|~)$|\.yedek|yedek-\d/i;
const URETILMIS = /(\.min\.(js|css)|\.pyc|\.log)$|^(\.DS_Store|Thumbs\.db)$/;
const IKILI_UZANTI = /\.(apk|aab|jar|zip|tar|gz|7z|exe|dll|so|dylib|mp4|mov|mkv|iso|dmg)$/i;
const SIR_ICERIK = [
  [/-----BEGIN (RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/, "özel anahtar"],
  [/\bghp_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/, "GitHub token biçimi"],
  [/\bsk-[A-Za-z0-9_-]{20,}\b/, "API anahtarı biçimi (sk-)"],
  [/\bAKIA[0-9A-Z]{16}\b/, "AWS erişim anahtarı biçimi"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, "Slack token biçimi"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, "Google API anahtarı biçimi"],
  [/(api[_-]?key|secret|token|passwd|password)\s*[:=]\s*['"]([^'"\s]{12,})['"]/i, "olası gömülü anahtar/parola", (m) => !/(your|xxx|changeme|example|placeholder|<|\$\{|\{\{)/i.test(m[2])],
];
const METIN_UZANTI = /\.(js|mjs|cjs|ts|tsx|jsx|py|kt|kts|java|go|rs|php|rb|dart|swift|sh|json|ya?ml|toml|ini|cfg|conf|env|properties|gradle|xml|html|md|txt)$/i;

function argAyikla(argv) {
  const a = { klasor: "", json: false, yaz: false, yardim: false };
  for (const s of argv) {
    if (s === "--json") a.json = true;
    else if (s === "--gitignore-yaz") a.yaz = true;
    else if (s === "-h" || s === "--help" || s === "--yardim") a.yardim = true;
    else if (!a.klasor) a.klasor = s;
  }
  return a;
}

function tara(kok) {
  const R = { dosyaSayisi: 0, dizinler: new Set(), sirAd: [], sirIcerik: [], eskiKopya: [], uretilmis: [], buyuk: [], ikili: [], isaretler: [] };
  const ISARET = ["package.json", "requirements.txt", "pyproject.toml", "build.gradle", "build.gradle.kts", "pubspec.yaml", "go.mod", "Cargo.toml", "composer.json", "pom.xml", "Gemfile"];
  (function yuru(dir, rel) {
    let ogeler;
    try { ogeler = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const o of ogeler.sort((x, y) => x.name.localeCompare(y.name))) {
      const r = rel ? rel + "/" + o.name : o.name;
      if (o.isSymbolicLink()) continue;
      if (o.isDirectory()) {
        if (HIC_GIRME.has(o.name)) { if (o.name !== ".git") R.dizinler.add(o.name); continue; }
        yuru(path.join(dir, o.name), r);
        continue;
      }
      R.dosyaSayisi++;
      if (!rel && ISARET.includes(o.name)) R.isaretler.push(o.name);
      let boyut = 0;
      try { boyut = fs.statSync(path.join(dir, o.name)).size; } catch (e) { continue; }
      const sirAdi = SIR_AD.test(o.name) && !SIR_ORNEK.test(o.name);
      if (sirAdi) R.sirAd.push(r);
      if (ESKI_KOPYA.test(o.name)) R.eskiKopya.push(r);
      if (URETILMIS.test(o.name)) R.uretilmis.push(r);
      if (boyut >= 5 * MB) R.buyuk.push({ yol: r, mb: +(boyut / MB).toFixed(1) });
      else if (boyut >= MB && (IKILI_UZANTI.test(o.name) || (boyut >= 2 * MB && ikiliMi(path.join(dir, o.name))))) R.ikili.push({ yol: r, mb: +(boyut / MB).toFixed(1) });
      if (!sirAdi && boyut <= MB && METIN_UZANTI.test(o.name) && !ESKI_KOPYA.test(o.name)) icerikTara(path.join(dir, o.name), r, R);
    }
  })(kok, "");
  return R;
}

function ikiliMi(tam) {
  try { const fd = fs.openSync(tam, "r"); const b = Buffer.alloc(4096); const n = fs.readSync(fd, b, 0, 4096, 0); fs.closeSync(fd); return b.subarray(0, n).includes(0); } catch (e) { return false; }
}

/* .gitignore satırlarına karşı yalnız DOSYA ADI eşleşmesi (basit glob; '/' içeren satırlar atlanır, '!' kuralı geri alır). */
function korunduMu(ad, satirlar) {
  let korunur = false;
  for (let s of satirlar) {
    s = s.trim();
    if (!s || s[0] === "#") continue;
    let neg = false;
    if (s[0] === "!") { neg = true; s = s.slice(1); }
    s = s.replace(/^\//, "");
    if (s.includes("/")) continue;
    const re = new RegExp("^" + s.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
    if (re.test(ad)) korunur = !neg;
  }
  return korunur;
}

function icerikTara(tam, rel, R) {
  let b;
  try { b = fs.readFileSync(tam); } catch (e) { return; }
  if (b.subarray(0, 4096).includes(0)) return;          /* ikili */
  const satirlar = b.toString("utf8").split("\n");
  for (let i = 0; i < satirlar.length; i++) {
    if (satirlar[i].length > 2000) continue;
    for (const [re, tur, kapi] of SIR_ICERIK) {
      const m = satirlar[i].match(re);
      if (m && (!kapi || kapi(m))) { R.sirIcerik.push({ yol: rel, satir: i + 1, tur }); break; }
    }
  }
}

function gitignoreOneri(R) {
  const kesin = [];
  for (const d of KESIN_DIZIN) if (R.dizinler.has(d)) kesin.push(d + "/");
  kesin.push(".DS_Store", "*.log", "*.pyc");
  kesin.push(".env", ".env.*", "!.env.example", "*.pem", "*.key", "id_rsa*", "*.keystore", "*.jks");
  kesin.push("*.bak", "*.old", "*.orig", "*~");
  const dikkat = [];
  for (const d of DIKKAT_DIZIN) if (R.dizinler.has(d)) dikkat.push(d + "/");
  return { kesin, dikkat };
}

function eksikSatirlar(kok, kesin) {
  const yol = path.join(kok, ".gitignore");
  const var_ = fs.existsSync(yol);
  const mevcut = var_ ? new Set(fs.readFileSync(yol, "utf8").split("\n").map((s) => s.trim())) : new Set();
  return { var: var_, eksik: kesin.filter((s) => !mevcut.has(s)), yol };
}

function main() {
  const a = argAyikla(process.argv.slice(2));
  if (a.yardim || !a.klasor) { console.log(YARDIM); process.exit(a.klasor ? 0 : 1); }
  const kok = path.resolve(a.klasor.replace(/^~(?=\/|$)/, process.env.HOME || "~"));
  if (!fs.existsSync(kok) || !fs.statSync(kok).isDirectory()) { console.error("hata: klasör bulunamadı → " + kok); process.exit(1); }

  const R = tara(kok);
  const { kesin, dikkat } = gitignoreOneri(R);
  const gi = eksikSatirlar(kok, kesin);
  const durum = {
    ad: path.basename(kok), dosya: R.dosyaSayisi,
    git: fs.existsSync(path.join(kok, ".git")),
    readme: fs.readdirSync(kok).some((f) => /^readme(\.|$)/i.test(f)),
    lisans: fs.readdirSync(kok).some((f) => /^licen[sc]e(\.|$)/i.test(f)),
    gitignore: gi.var,
  };

  const eksikOnce = gi.eksik.slice();
  if (a.yaz && gi.eksik.length) {
    const ek = (gi.var && !fs.readFileSync(gi.yol, "utf8").endsWith("\n") ? "\n" : "") + "\n# gad-sema köprü (otomatik eklendi)\n" + gi.eksik.join("\n") + "\n";
    fs.appendFileSync(gi.yol, ek);
  }

  const giSatirlar = fs.existsSync(gi.yol) ? fs.readFileSync(gi.yol, "utf8").split("\n") : [];
  const sirKorunan = R.sirAd.filter((y) => korunduMu(path.basename(y), giSatirlar));
  const sirAcik = R.sirAd.filter((y) => !sirKorunan.includes(y));
  const sirVar = sirAcik.length + R.sirIcerik.length > 0;

  if (a.json) {
    console.log(JSON.stringify({ durum, sir: sirVar, sirDosyaAdi: R.sirAd, sirKorunan, sirAcik, sirIcerik: R.sirIcerik, eskiKopya: R.eskiKopya, uretilmis: R.uretilmis, buyuk: R.buyuk, ikili: R.ikili, gitignoreEksikKesin: a.yaz ? [] : eksikOnce, gitignoreDikkat: dikkat, proje_isaretleri: R.isaretler, yazildi: a.yaz && gi.eksik.length > 0 }, null, 1));
    return;
  }

  const L = [];
  L.push(`# köprü raporu · ${durum.ad} · ${durum.dosya} dosya tarandı`);
  L.push(sirVar ? "SIR_VAR: evet — aşağıdaki sırlar commit'lenmeden önce çözülmeli" : "SIR_VAR: hayır (ölçülen: dosya adı kuralları + içerik biçimleri; her sırrı yakalamaz)");
  L.push(`git: ${durum.git ? "var (.git)" : "yok"} · README: ${durum.readme ? "var" : "yok"} · LICENSE: ${durum.lisans ? "var" : "yok"} · .gitignore: ${durum.gitignore ? "var" : "yok"}`);
  if (R.isaretler.length) L.push("proje işaretleri: " + R.isaretler.join(", "));
  if (sirVar) {
    L.push("", "## ASLA commit'lenmez");
    for (const y of sirAcik) L.push(`- ${y}  (dosya adı sır kuralına uyuyor, .gitignore'da YOK; içeriği okunmadı)`);
    for (const s of R.sirIcerik) L.push(`- ${s.yol}:${s.satir}  ${s.tur}  (değer yazılmadı)`);
  }
  if (sirKorunan.length) L.push("", "## korunuyor (sır dosyası, .gitignore'da — commit'lenmez)", sirKorunan.map((y) => "  " + y).join("\n"));
  L.push("", `## .gitignore'a eklenecek — kesin (${eksikOnce.length} eksik satır)`);
  L.push(eksikOnce.length ? eksikOnce.map((s) => "  " + s).join("\n") : "  (hepsi zaten var)");
  if (a.yaz) L.push(eksikOnce.length ? "  → .gitignore'a yazıldı" : "  → yazılacak bir şey yoktu");
  if (dikkat.length) L.push("", "## dikkat — kaynak olabilir, ajan karar verir (otomatik yazılmaz)", dikkat.map((s) => "  " + s).join("\n"));
  if (R.eskiKopya.length) L.push("", `## eski kopya (${R.eskiKopya.length}) — silinmez, yalnız yok sayılır`, R.eskiKopya.slice(0, 15).map((s) => "  " + s).join("\n"));
  if (R.uretilmis.length) L.push("", `## üretilmiş (${R.uretilmis.length})`, R.uretilmis.slice(0, 15).map((s) => "  " + s).join("\n"));
  if (R.buyuk.length || R.ikili.length) L.push("", "## büyük / ikili dosyalar — sahibine sor ya da yok say", [...R.buyuk, ...R.ikili].map((b) => `  ${b.yol}  ${b.mb} MB`).join("\n"));
  L.push("", "KURAL: bu rapor ölçümdür, hüküm değil. Taranmayan klasörler: " + ([...R.dizinler].join(", ") || "yok") + ". Hiçbir dosya silinmedi.");
  console.log(L.join("\n"));
}

main();
