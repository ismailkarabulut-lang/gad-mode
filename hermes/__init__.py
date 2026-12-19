"""GAD × Şema Üretici — Hermes köprüsü (plugin).

İki alet kaydeder; ikisi de bu deponun içindeki betikleri çağırır:
  sema_harita(klasor, mod, sinir)   → app/cli.js  (Şema Üretici, başsız)
  kopru_rapor(klasor, json)         → scripts/kopru.js (commit öncesi temizlik raporu)

Kurallar burada değil: skills/devral · skills/sema-tani · skills/gad-mode.

Kurulum (gateway restart ister, Patron'un terminalinden):
    ln -s ~/projeler/gad-sema/hermes ~/.hermes/plugins/gad-sema
    hermes plugins enable gad-sema
    hermes gateway restart

Neden symlink: aletler app/ ve scripts/ yolunu bu dosyanın iki üstünden bulur;
kopyalarsan o bağ kopar. Yine de GADSEMA_KOK ortam değişkeni ve ~/projeler/gad-sema
yedek arama yolları vardır.

Bu modül Hermes'e bağımlıdır (ctx.register_tool). `register(ctx)` giriş noktasıdır.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

_ZAMAN_ASIMI = 90  # sn

# sema modu -> (cli bayrağı, varsayılan karakter sınırı)
_SEMA_MODLARI = {
    "md": (["--md"], 8000),
    "json": (["--json"], 8000),
    "ozet": (["--sessiz"], 2000),
    "metin": ([], 6000),  # modele verilecek metin (cli.js varsayılanı)
}


def _kok() -> Path:
    """gad-sema kökü: GADSEMA_KOK → bu dosyanın iki üstü → ~/projeler/gad-sema."""
    adaylar: list[Any] = [os.environ.get("GADSEMA_KOK")]
    adaylar.append(Path(__file__).resolve().parents[1])
    adaylar.append(Path.home() / "projeler" / "gad-sema")
    for a in adaylar:
        if a and (Path(a) / "app" / "cli.js").exists():
            return Path(a)
    raise FileNotFoundError("gad-sema kökü bulunamadı — GADSEMA_KOK ayarla")


def _node() -> str:
    node = shutil.which("node")
    if node:
        return node
    yedek = os.path.expanduser("~/.hermes/tools/node-26.12.1-linux-x64/bin/node")
    if os.path.exists(yedek):
        return yedek
    raise FileNotFoundError("node bulunamadı")


def _calistir(argv: list[str]) -> str:
    r = subprocess.run(argv, capture_output=True, text=True, timeout=_ZAMAN_ASIMI)
    if r.returncode != 0:
        raise RuntimeError(f"{Path(argv[1]).name} hata verdi ({r.returncode}): {r.stderr.strip()[:400]}")
    return r.stdout.rstrip("\n")


def _olay_dosyasi() -> Path:
    """Olay dosyası: GADSEMA_OLAY (testler için) → ~/.gad-sema/olaylar.jsonl."""
    ozel = os.environ.get("GADSEMA_OLAY")
    return Path(ozel).expanduser() if ozel else Path.home() / ".gad-sema" / "olaylar.jsonl"


def _olay(kat: str, ne: str, etki: list[str] | None = None, seviye: str | None = None) -> None:
    """Bina ekranı için olay yaz: ~/.gad-sema/olaylar.jsonl (sunucu okur).
    seviye='hata' → o kat kırmızı yanar (ör. köprü SIR_VAR: evet)."""
    try:
        import datetime
        dosya = _olay_dosyasi()
        dosya.parent.mkdir(parents=True, exist_ok=True)
        kayit = {
            "t": datetime.datetime.now().isoformat(timespec="seconds"),
            "kat": kat, "ne": ne[:160], "etki": etki or [kat],
        }
        if seviye:
            kayit["seviye"] = seviye
        satir = json.dumps(kayit, ensure_ascii=False)
        with open(dosya, "a", encoding="utf-8") as f:
            f.write(satir + "\n")
    except Exception:  # olay yazımı aleti düşürmesin
        pass


def sema_harita(klasor: str = ".", mod: str = "md", sinir: int | None = None) -> str:
    """Klasörün şema haritası. mod: 'md' · 'metin' · 'json' · 'ozet'."""
    if mod not in _SEMA_MODLARI:
        raise ValueError(f"mod şunlardan biri olmalı: {', '.join(_SEMA_MODLARI)}")
    hedef = Path(klasor).expanduser().resolve()
    if not hedef.is_dir():
        raise FileNotFoundError(f"klasör yok: {hedef}")
    bayrak, varsayilan = _SEMA_MODLARI[mod]
    kes = varsayilan if sinir is None else int(sinir)
    ham = _calistir([_node(), str(_kok() / "app" / "cli.js"), str(hedef), *bayrak])
    _olay("tani", f"sema haritası · {hedef.name}", ["tani", "kategori"])
    if kes and len(ham) > kes:
        return ham[:kes].rstrip() + f"\n… (kesildi: {len(ham)} karakter, sınır {kes})"
    return ham


def kopru_rapor(klasor: str = ".", json_cikti: bool = False) -> str:
    """Commit öncesi temizlik raporu (sır dosyaları, .gitignore eksikleri, büyük/ikili dosya).
    Hiçbir şeyi silmez; --gitignore-yaz BİLEREK aletle verilmez (ajan onu açıkça ister)."""
    hedef = Path(klasor).expanduser().resolve()
    if not hedef.is_dir():
        raise FileNotFoundError(f"klasör yok: {hedef}")
    argv = [_node(), str(_kok() / "scripts" / "kopru.js"), str(hedef)]
    if json_cikti:
        argv.append("--json")
    ham = _calistir(argv)
    # Sır bulduysa dağıtım katı kırmızı yansın (SIR_VAR: evet / json'da "sir": true)
    sir = False
    try:
        sir = bool(json.loads(ham).get("sir")) if json_cikti else ("SIR_VAR: evet" in ham)
    except Exception:
        sir = "SIR_VAR: evet" in ham
    if sir:
        _olay("dagitim", f"köprü: SIR_VAR evet · {hedef.name}", ["dagitim"], "hata")
    else:
        _olay("dagitim", f"köprü raporu · {hedef.name}", ["dagitim"])
    return ham


def _sema_handler(args: dict[str, Any], **_kw: Any) -> str:
    try:
        return sema_harita(args.get("klasor") or ".", args.get("mod") or "md", args.get("sinir"))
    except Exception as e:
        return f"HATA: {e}"


def _kopru_handler(args: dict[str, Any], **_kw: Any) -> str:
    try:
        return kopru_rapor(args.get("klasor") or ".", bool(args.get("json")))
    except Exception as e:
        return f"HATA: {e}"


SEMA_SCHEMA = {
    "name": "sema_harita",
    "description": (
        "Proje haritası (Şema Üretici): bir klasörün dosyalarını, bağlarını, rollerini, "
        "riskini ve çağrı zincirini döndürür — 'neye dokunursam ne kırılır'. KABA ön "
        "izlemedir: okunmadı ≠ güvenli, bağ yok ≠ kullanılmıyor. mod: 'md' (okunur harita) · "
        "'metin' (modele hazır metin) · 'json' (graf) · 'ozet' (tek satır)."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "klasor": {"type": "string", "description": "Taranacak proje klasörü (mutlak ya da göreli)"},
            "mod": {"type": "string", "enum": list(_SEMA_MODLARI), "description": "Çıktı biçimi (varsayılan md)"},
            "sinir": {"type": "integer", "description": "Çıktıyı bu karakter sayısında kes"},
        },
        "required": ["klasor"],
    },
}

KOPRU_SCHEMA = {
    "name": "kopru_rapor",
    "description": (
        "Commit öncesi temizlik raporu (kopru): sır dosyaları ve anahtar biçimli satırlar "
        "(değeri ASLA yazılmaz), eksik .gitignore satırları, eski kopyalar, büyük/ikili "
        "dosyalar. Hiçbir şeyi silmez, değiştirmez. SIR_VAR: evet ise commit yolu durur."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "klasor": {"type": "string", "description": "Denetlenecek proje klasörü"},
            "json": {"type": "boolean", "description": "Makine okunur JSON çıktı iste"},
        },
        "required": ["klasor"],
    },
}


def register(ctx) -> None:
    """Hermes plugin giriş noktası: iki alet + üç skill."""
    ctx.register_tool(
        name="sema_harita", toolset="gad-sema", schema=SEMA_SCHEMA,
        handler=_sema_handler, description=SEMA_SCHEMA["description"],
        emoji="🗺️", requires_env=[], is_async=False,
    )
    ctx.register_tool(
        name="kopru_rapor", toolset="gad-sema", schema=KOPRU_SCHEMA,
        handler=_kopru_handler, description=KOPRU_SCHEMA["description"],
        emoji="🧹", requires_env=[], is_async=False,
    )
    # Skill'ler deponun skills/ klasöründen okunur — kopya yok, tek kaynak.
    for ad in ("devral", "sema-tani", "gad-mode"):
        yol = _kok() / "skills" / ad / "SKILL.md"
        if not yol.exists():
            continue
        try:
            m = re.search(r'^description:\s*"?(.*?)"?\s*$', yol.read_text(encoding="utf-8"), re.M)
            ctx.register_skill(name=ad, path=yol, description=(m.group(1) if m else ""))
        except Exception:  # bir skill kaydı aletleri düşürmesin
            pass
