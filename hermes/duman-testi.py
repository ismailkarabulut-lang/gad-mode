#!/usr/bin/env python3
"""Duman testi: Hermes köprüsü — iki alet kaydı + gerçek çıktılar.

Çalıştır:  python3 hermes/duman-testi.py
Hedef: bu deponun kendisi (app/ + skills/ + scripts/) ve ~/projeler/gad-mode.
"""
import importlib.util
import json
import os
import sys
import tempfile
import time
from pathlib import Path

# Test, gerçek ~/.gad-sema/olaylar.jsonl'a yazmasın: bina ekranı sahte ışık yakmasın.
_OLAY = Path(tempfile.mkdtemp(prefix="gad-olay-")) / "olaylar.jsonl"
os.environ["GADSEMA_OLAY"] = str(_OLAY)

KOK = Path(__file__).resolve().parents[1]
MOD = KOK / "hermes" / "__init__.py"

spec = importlib.util.spec_from_file_location("gad_sema_hermes", MOD)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class SahteCtx:
    def __init__(self):
        self.tools = {}
        self.skills = {}

    def register_tool(self, **kw):
        self.tools[kw["name"]] = kw

    def register_skill(self, **kw):
        self.skills[kw["name"]] = kw


ctx = SahteCtx()
mod.register(ctx)
assert set(ctx.tools) == {"sema_harita", "kopru_rapor"}, f"aletler: {list(ctx.tools)}"
assert set(ctx.skills) == {"devral", "sema-tani", "gad-mode"}, f"skill'ler: {list(ctx.skills)}"
assert set(ctx.tools["sema_harita"]["schema"]["parameters"]["required"]) == {"klasor"}
print("1) register ✓  aletler:", ", ".join(sorted(ctx.tools)), "· skill'ler:", ", ".join(sorted(ctx.skills)))

t0 = time.time()
ozet = mod._sema_handler({"klasor": str(KOK), "mod": "ozet"})
print(f"2) sema ozet ✓  ({time.time()-t0:.1f} sn) {ozet[:110]}")
assert "gad-sema" in ozet and "dosya" in ozet

md = mod._sema_handler({"klasor": str(KOK), "mod": "md", "sinir": 1500})
assert "Şema Haritası" in md, "md çıktısı beklenmedik"
print(f"3) sema md ✓  {len(md)} karakter (sınır 1500)")

metin = mod._sema_handler({"klasor": str(KOK), "mod": "metin", "sinir": 800})
assert len(metin) <= 900 and metin, "metin modu boş/uzun"
print(f"4) sema metin ✓  {len(metin)} karakter (sınır 800)")

rapor = mod._kopru_handler({"klasor": str(KOK)})
assert "KÖPRÜ" in rapor.upper() or "SIR_VAR" in rapor, f"kopru çıktısı beklenmedik: {rapor[:120]}"
print("5) kopru_rapor ✓  ilk satır:", rapor.splitlines()[0][:110])

rapor_j = mod._kopru_handler({"klasor": str(KOK), "json": True})
assert rapor_j.lstrip().startswith("{"), "json çıktısı beklenmedik"
print("6) kopru_rapor --json ✓ ", len(rapor_j), "karakter")

hata = mod._sema_handler({"klasor": "/olmayan/klasor"})
assert hata.startswith("HATA:"), "olmayan klasör sessiz geçmemeli"
print("7) hata yakalama ✓ ", hata[:60])

satirlar = [json.loads(x) for x in _OLAY.read_text(encoding="utf-8").splitlines() if x.strip()]
assert {x["kat"] for x in satirlar} == {"tani", "dagitim"}, f"olay katları: {satirlar}"
assert any(x["kat"] == "tani" and x["etki"] == ["tani", "kategori"] for x in satirlar), "tanı olayı kategoriyi etkilemiyor"
print(f"8) bina olayları ✓  {len(satirlar)} satır, geçici dosyaya yazıldı (gerçek olay dosyası kirlenmedi)")

print("DUMAN TESTİ GEÇTİ")
sys.exit(0)
