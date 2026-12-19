---
name: sema-tani
description: "Use before changing unknown code: read the Şema map honestly — roles, links, etki, what was not measured."
version: 0.1.0
author: Theia
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [code-map, analysis, impact, onboarding]
    category: software-development
    related_skills: [devral, gad-mode]
---

# Sema-tani — read the map, do not trust it blindly

Sema (Şema Üretici) turns a folder into a map: files, roles, links between them, and how far a
change reaches. It is a **rough preview** (`KABA`). The map gives direction, the code decides.

## Run it

```bash
node ../../app/cli.js <folder>             # model text (default) — read this first
node ../../app/cli.js <folder> --json      # exact numbers: files + edges
node ../../app/cli.js <folder> --sessiz    # one header line only
node ../../app/cli.js <folder> --sinir 6000 # cut the text if the context is tight
```

(Paths are relative to this skill's folder. If a `sema` command is on PATH, it is the same thing.)
Needs `node`. No network, no account; files never leave the machine. Exit code 2 = nothing readable in the folder.

## How to read the model text

1. **Header line** — folder, file count, link count, `KABA`.
2. **`amaç` / `çalıştır` / `giriş`** — quoted from the project's own README, package file or entry file; the source is in brackets. `—` means not found. Never fill a `—` with a guess.
3. **`riskli`** — files where a change reaches the most others.
4. **`durum` counts** — `okunmadı` (not measured), `bağ yok`, `belirsiz`, `sır`, `eski kopya`.
5. **Table columns** — path · role · lines · calls · called-by · `etki` · risk · status · danger tag · what it does (quoted).
6. **`ilk 10`** — a reading order: what a file calls, so start from the leaves.

### Roles

`başlatıcı` entry point · `aracı` middle of a chain · `temel parça` many files depend on it ·
`bölüm` extension functions · `test` · `yapılandırma` build/settings · `belge` docs ·
`bağsız` no link found · `okunmadı` not read (secret, unsupported extension, 4 MB+, binary).

### Link classes (strongest first)

`import` (path matches) · `ad` (name appears, defined in one file) · `kaynak` (file name only inside a string — **not** counted in `etki`).

## Honesty rules — say them out loud to the owner when they matter

- **`bağ yok` ≠ unused.** It means "not found in this map". Dynamic calls (`getattr`, reflection, loading by string) are invisible.
- **`okunmadı` ≠ safe.** It means *not measured*. Never call an unread file independent.
- **`etki`** is a count of files reached along `import`/`ad` links. A low number is not a guarantee.
- Before telling the owner a file can be deleted: map says `etki 0` **and** `grep` for its name finds nothing **and** the owner agrees. Deleting is their decision.
- The map is not saved or committed. Regenerate it each session.
- Separate **measured** from **guess**: "measured: etki 7 files" vs "guess: probably the login screen". If sema could not measure it, write "not measured".

## When to use it

| Situation | Move |
|---|---|
| First look at an unknown project | `devral` skill — it runs this as stage 1 |
| "What breaks if I change/delete X?" | find X in the table: `etki`, `çağıran`; then `grep` to confirm; report both |
| Reviewing a PR with many files | run on the PR branch checkout; look up the changed files' `etki`; mention the highest in the review as `measured:` |
| "Where do I start reading?" | `ilk 10` order, then the `giriş` files |
| Project in an unsupported language | say how many files are `okunmadı`; fall back to reading the README and file tree by hand |

## What sema reads (and what it does not)

Reads: Python, JS/TS, Kotlin (imports, definitions), config files (as `yapılandırma`), Markdown/text (as `belge`).
Does not link: Dart, Go, PHP, Swift, Java and others — they show as `okunmadı`. Skips: `node_modules`, `.git`, `build`, `dist`, images, audio, video, archives. Limit: 2,500 boxes drawn; the count stays exact above that.

## The window (optional)

For the owner, not for you: `app/baslat.sh` opens the visual map (drag a folder in, click a box for its panel, "↓/↑ erişim" lights the whole chain). Offer it when the owner wants to *see* the project instead of reading text.
