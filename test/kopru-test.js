/* kopru.js testleri — node test/kopru-test.js · hepsi geçmeli */
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const KOPRU = path.join(__dirname, "..", "scripts", "kopru.js");
let gecen = 0, dusen = 0;
function t(ad, f) { try { f(); gecen++; console.log("  ✓ " + ad); } catch (e) { dusen++; console.log("  ✗ " + ad + " — " + e.message); } }
function esit(a, b, m) { if (a !== b) throw new Error((m || "") + " beklenen " + JSON.stringify(b) + " gelen " + JSON.stringify(a)); }
function kur(dosyalar) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "kopru-"));
  for (const [y, i] of Object.entries(dosyalar)) { fs.mkdirSync(path.dirname(path.join(d, y)), { recursive: true }); fs.writeFileSync(path.join(d, y), i); }
  return d;
}
const calistir = (d, ...a) => execFileSync("node", [KOPRU, d, ...a], { encoding: "utf8" });
const json = (d) => JSON.parse(calistir(d, "--json"));
const TOKEN = "ghp_" + "A".repeat(36);

t("T1 .env sır sayılır, .env.example sayılmaz", () => {
  const r = json(kur({ ".env": "A=1", ".env.example": "A=", "a.py": "x=1" }));
  esit(r.sirDosyaAdi.join(), ".env");
});
t("T2 token biçimi satır numarasıyla bulunur, DEĞER çıktıya yazılmaz", () => {
  const d = kur({ "src/c.py": "x=1\nT='" + TOKEN + "'\n" });
  const m = calistir(d); const j = json(d);
  esit(j.sirIcerik[0].satir, 2); esit(m.includes(TOKEN), false, "metinde değer");
  esit(JSON.stringify(j).includes(TOKEN), false, "json'da değer");
});
t("T3 yer tutucu parola yanlış alarm vermez", () => {
  esit(json(kur({ "a.py": "password = 'changeme-please-now'\napi_key = '${KEY_VALUE_HERE}'\n" })).sirIcerik.length, 0);
});
t("T4 .bak ve yedek eski kopya sayılır", () => {
  esit(json(kur({ "a.py.bak": "x", "b.html.yedek-16.11": "x", "c.py": "x" })).eskiKopya.length, 2);
});
t("T5 node_modules içine girilmez, dizin olarak bildirilir", () => {
  const d = kur({ "node_modules/x/k.js": "T='" + TOKEN + "'", "a.js": "1" });
  const r = json(d); esit(r.sirIcerik.length, 0); esit(r.gitignoreEksikKesin.includes("node_modules/"), true);
});
t("T6 --gitignore-yaz yalnız eksikleri ekler, varolanı bozmaz, ikinci çalıştırma boş", () => {
  const d = kur({ ".gitignore": "benim-satirim\n.env\n", "a.py": "1" });
  calistir(d, "--gitignore-yaz");
  const g = fs.readFileSync(path.join(d, ".gitignore"), "utf8");
  esit(g.startsWith("benim-satirim\n.env\n"), true, "başlangıç korunmalı");
  esit(g.split("\n").filter((s) => s === ".env").length, 1, ".env tekrar eklenmemeli");
  esit(json(d).gitignoreEksikKesin.length, 0);
});
t("T7 dist/ yalnız 'dikkat' — otomatik yazılmaz", () => {
  const d = kur({ "dist/a.js": "1", "a.js": "1" });
  const r = json(d); esit(r.gitignoreDikkat.join(), "dist/");
  calistir(d, "--gitignore-yaz");
  esit(fs.readFileSync(path.join(d, ".gitignore"), "utf8").includes("dist/"), false);
});
t("T8 hiçbir dosya silinmez", () => {
  const d = kur({ "a.py.bak": "x", ".env": "A=1" }); calistir(d, "--gitignore-yaz");
  esit(fs.existsSync(path.join(d, "a.py.bak")) && fs.existsSync(path.join(d, ".env")), true);
});
t("T9 olmayan klasör çıkış kodu 1", () => {
  try { execFileSync("node", [KOPRU, "/yok/yok"], { stdio: "pipe" }); throw new Error("hata beklenirdi"); }
  catch (e) { esit(e.status, 1); }
});
t("T10 .gitignore'da korunan .env alarm vermez; korunmayan verir", () => {
  const a = json(kur({ ".env": "A=1", ".gitignore": ".env\n" }));
  esit(a.sir, false); esit(a.sirKorunan.join(), ".env");
  const b = json(kur({ ".env": "A=1", "secrets.json": "{}" }));
  esit(b.sir, true); esit(b.sirAcik.length, 2);
});
t("T11 --gitignore-yaz sonrası .env korunmuş sayılır", () => {
  const d = kur({ ".env": "A=1", "a.py": "1" }); esit(json(d).sir, true);
  calistir(d, "--gitignore-yaz"); esit(json(d).sir, false);
});
t("T12 !kuralı korumayı geri alır", () => {
  esit(json(kur({ ".env.local": "A=1", ".gitignore": ".env.*\n!.env.local\n" })).sir, true);
});
t("T13 2 MB üstü ikili (bilinmeyen uzantı) ikili listesine girer, küçük dosya girmez", () => {
  const d = kur({ "a.py": "1" }); fs.writeFileSync(path.join(d, "x.bin"), Buffer.alloc(3 * 1024 * 1024)); fs.writeFileSync(path.join(d, "k.bin"), Buffer.alloc(100));
  esit(json(d).ikili.map((b) => b.yol).join(), "x.bin");
});
console.log("\n" + gecen + " geçti · " + dusen + " düştü"); process.exit(dusen ? 1 : 0);
