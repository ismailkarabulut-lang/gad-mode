# gad-sema — ajana yabancı bir uygulama ver, o devralsın

**GAD = Git Agent Delegation Mode** (git/GitHub işlerini ajana devretme kipi) · **sema** = Şema Üretici (yabancı uygulamanın haritasını çıkarır).

Bir skill paketi (**GAD Mode** + **devral** + **sema-tani**) ile yerel bir araç (**Şema Üretici**) tek eklentide.

```
Yabancı uygulama → 1 Tanı (sema) → 2 Köprü (kopru) → 3 Repoya al (özel) → 4 Yönet (GAD Mode)
```

![gad-sema akışı: yabancı uygulama → tanı → köprü → repoya al → yönet](assets/akis.svg)

| Parça | Ne yapar |
|---|---|
| `skills/devral` | 4 aşamalı akışı yürütür: haritala, temizle, özel repoya al, GAD Mode'a devret |
| `skills/sema-tani` | Haritayı dürüstçe okumayı öğretir (`bağ yok ≠ kullanılmıyor`, `okunmadı ≠ güvenli`) |
| `skills/gad-mode` | GitHub işlerinin sahibi ajan; geri alınamaz kararlar sahipte (v1.2: ilk import istisnası + ölçüm bölümü) |
| `app/` | Şema Üretici: pencere (`baslat.sh`) ve tarayıcısız `cli.js` / `sema` |
| `scripts/kopru.js` | Commit öncesi rapor: sır dosyaları, anahtar biçimli satırlar, `.gitignore` eksikleri, büyük/ikili dosya. Sır **değerini** asla yazmaz, hiçbir şey silmez |
| `hermes/` | Hermes köprüsü: iki alet (`sema_harita`, `kopru_rapor`) + üç skill kaydı; skill'ler `skills/` klasöründen okunur, kopya yok |
| `bina/` | Canlı durum ekranı: dört kat + sunucu (`sunucu.js`). Işık = gerçek olay (sema · commit/push · gh bildirimi) |

## Bina — canlı durum ekranı

`bina/` — devral'ın dört katı: **Tanı merkezi** (sema haritası), **Kategorizasyon** (dosyalar raflara),
**Dağıtım merkezi** (commit ve push), **Haber alma** (gh bildirimleri). Işık yalnız gerçek olayda yanar.

```bash
node bina/sunucu.js --port 8781     # http://127.0.0.1:8781/
```

Olay kaynakları: `sema_harita` ve `kopru_rapor` aletleri `~/.gad-sema/olaylar.jsonl`a yazar; sunucu
izlenen depodaki commit ve push'u, `gh` bildirim sayısını kendisi dinler. Olay yoksa kat karanlık
kalır — süs animasyonu yoktur.

- Piksel görünüm: her kat 160×40 piksellik tuval (tarayıcı ışık · raflara inen dosyalar · konveyör ve bulut · anten halkaları).
  Kat yalnız aktifken hareket eder; beklerken tek kare çizilir ve durur. `prefers-reduced-motion` açıksa yanık ama durağan kare.
- Sıra: tanı olayı önce **Tanı merkezi**ni yakar (8 sn), raflar bunun **hemen ardından** (12 sn) başlar.
- Commit: HEAD değişir **ve** reflog'un son kaydı `commit…` ise (checkout/pull/reset ışık yakmaz). Push: `origin/<dal>` ilerler
  **ve** yeni uç yerel HEAD'in atasıdır (fetch ile gelen başkasının commit'i push sayılmaz).
- `gh` yoksa ya da girişsizse **Haber alma** karanlık kalır ve ekran bunu yazar (`/durum.json` → `gh`).
- **Kırmızı ışık**: `kopru_rapor` `SIR_VAR: evet` derse dağıtım katı kırmızı yanar (olay `seviye: "hata"`); normal köprü raporunda yeşildir.
- `GADSEMA_OLAY=<dosya>`: olay dosyasını değiştirir (testler gerçek dosyayı kirletmesin diye).

## Güvenlik ilkeleri

Projenin kodu devralma sırasında **çalıştırılmaz** · repo **özel** açılır, public sahibin kararı · sır varsa commit yok ·
ölçülemeyen yer "ölçülmedi" diye söylenir · ilk import `main`'e tek istisnadır, sonrası branch + PR.

## Kurulum

Gereken: `node` (18+), `git`, `gh` (GitHub girişi yapılmış).

- **Claude Code** (yerelde denemek için): `claude --plugin-dir ./gad-sema`
- **Hermes** (köprü — iki alet + üç skill tek seferde):

```bash
ln -s "$PWD/hermes" ~/.hermes/plugins/gad-sema
hermes plugins enable gad-sema
hermes gateway restart
```

  Symlink şart: aletler `app/` ve `scripts/` yolunu plugin'in iki üstünden bulur; kopyalarsan
  `GADSEMA_KOK=<depo kökü>` ortam değişkenini ver.

- **Başka ajan**: `skills/` altındaki klasörleri ajanın skill dizinine kopyala.
  Skill'ler araçlara `../../app` ve `../../scripts` yoluyla ulaşır; klasörleri **tek tek** kopyalarsan yol bozulur.
  Ya tüm `gad-sema/` klasörünü bir arada tut ya da araçları PATH'e bağla:
  `ln -s "$PWD/app/sema" ~/.local/bin/sema && ln -s "$PWD/scripts/kopru" ~/.local/bin/kopru`

## Test

```bash
node test/kopru-test.js     # 13 test
node app/test/kendi-test.js            # 22 test (Şema Üretici motoru)
python3 hermes/duman-testi.py          # 8 adım: Hermes köprüsü (alet + skill kaydı + gerçek çıktılar + olay yazımı)
node test/bina-test.js                 # 11 test: bina sunucusu (olay→ışık, sıra, süre, git) + piksel çizim
```

## Durum — v0.2

Denendi: köprü betiği (13 test), sema motoru (22 test), yerel `git init → commit → push` akışı sahte uzak depoyla.
Hermes köprüsü (`hermes/`): iki alet + üç skill kaydı, duman testi 8 adım — geçti (19.12). Bina: 11 test.
**Henüz denenmedi:** gerçek `gh repo create` (GitHub girişi gerekir) ve skill'lerin bir ajan tarafından baştan sona yürütülmesi.

Sıradaki: sema'ya Markdown bağı + frontmatter okuması (skill klasörleri düzgün haritalansın) · Dart/Go/PHP/Swift desteği ·
`devral` için gerçek bir ajanla deneme senaryoları.

MIT
