#!/bin/sh
# SCHEMAMME · Şema Üretici başlatıcı
# Electron bulunursa kendi penceresinde açar; yoksa dosyayı varsayılan tarayıcıda açar.
# Electron yolunu değiştirmek için: SEMA_ELECTRON=/yol/electron ./baslat.sh
DIZIN=$(cd "$(dirname "$0")" && pwd)
ELEKTRON="${SEMA_ELECTRON:-$(command -v electron 2>/dev/null || true)}"
if [ -n "$ELEKTRON" ] && [ -x "$ELEKTRON" ]; then
    exec "$ELEKTRON" "$DIZIN" "$@"
fi
exec xdg-open "$DIZIN/sema-uretici.html"
