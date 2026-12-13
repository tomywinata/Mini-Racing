# TURBO CIRCUIT — Top-Down Arcade Racer

Game balapan arcade tampak-atas (top-down racer) bergaya kartun, dibuat dengan **TypeScript + Phaser 3.90**.
Seluruh sirkuit tampil di satu layar: 4 mobil balapan (kuning untuk pemain + 3 rival AI),
penghitung lap per mobil, timer balapan, garis start kotak-kotak, rintangan barrel api,
dan crate turbo boost — meniru gaya gameplay video referensi `stock1.mp4`.

Aset: **sprite mobil** diambil dari `stock2.jpg` (4 mobil + api exhaust, latar dihapus),
**sirkuit** dari `stock3.jpg` — dibersihkan otomatis (pohon, motor, bangunan, kolam,
barrier, mobil parkir, dan watermark dihapus) sehingga tersisa lintasan + kerb + garis
lajur + garis start saja di atas rumput. Garis tengah lintasan diekstrak dari mask jalan
(distance-transform ridge follower) menjadi 240 waypoint untuk AI dan penghitung lap.

## Cara main

**Online:** buka **https://tomywinata.github.io/Mini-Racing/** (GitHub Pages, entry point `index.html`).

**Offline:** buka **`turbo-circuit.html`** di root repo pada browser apa pun — file tunggal,
seluruh game + Phaser + aset sudah tertanam, tanpa internet, tanpa server.

| Aksi | Kontrol |
| --- | --- |
| Kemudi | **Drag** (mouse/sentuh) — geser kiri/kanan, atau tombol panah / A-D |
| Gas | Otomatis |
| Rem | Panah bawah / S |
| Balapan | 3 lap melawan 3 rival |
| Crate biru | Turbo boost 2,6 detik (api exhaust menyala) |
| Barrel api | Spin out — hindari! |
| Jeda | **ESC** / **P**, atau tombol ❚❚ di kanan atas (Resume / Restart / Exit to Title) |

## Fitur

- Fisika arcade: akselerasi otomatis, grip per permukaan (aspal penuh, kerb 80%, rumput 42%), scrub kecepatan saat menikung tajam
- 3 rival AI mengikuti garis tengah lintasan dengan kecepatan adaptif tikungan + offset lajur masing-masing
- Penghitung lap anti-cheat (progres waypoint berurutan; memotong lewat rumput tidak dihitung)
- Klasemen langsung (1ST–4TH), kotak lap per pembalap ala referensi, timer balapan
- 3 barrel api yang berpindah posisi setiap ±12 detik (spin out + ledakan + screen shake)
- Crate boost dengan respawn, partikel asap off-road, jejak ban saat menikung keras
- Tabrakan antar-mobil dengan pantulan: tiap mobil dimodelkan dua lingkaran (depan/belakang) — impuls knockback, hidung mobil menyerah menjauhi kontak, percikan + suara *thud* + screen shake saat pemain terlibat
- Menu pause (ESC / P / tombol ❚❚) dengan Resume, Restart, dan Exit to Title
- Best lap tersimpan di localStorage (dengan fallback aman bila storage diblokir)
- SFX & suara mesin disintesis WebAudio (pitch mengikuti kecepatan), mute tersimpan di localStorage
- Responsive (Phaser FIT) untuk ponsel & desktop

## Struktur source

```
├── turbo-circuit.html  — hasil build, file tunggal siap main
├── src/
│   ├── main.ts         — entry point, config Phaser (590×1180, FIT)
│   ├── race.ts         — scene balapan: fisika, AI, lap, hazard, crate, HUD, hasil
│   ├── title.ts        — layar judul
│   ├── textures.ts     — loader aset + tekstur prosedural (wheel, crate, barrel, partikel)
│   ├── assets.ts       — aset base64 + data waypoint (AUTO-GENERATED)
│   ├── font.ts         — bitmap font 5×7 → canvas texture (PixelLabel)
│   ├── storage.ts      — localStorage helper (aman bila storage diblokir)
│   └── audio.ts        — mesin & SFX WebAudio
├── package.json        — deps: phaser 3.90; dev: typescript
├── tsconfig.json       — strict mode
├── build-html.mjs      — menanam bundle JS ke satu file HTML
└── gen_assets_ts.py    — (opsional) regenerasi assets.ts dari PNG aset
```

## Build dari source

Butuh [Bun](https://bun.sh):

```bash
bun install          # pasang phaser + typescript
bun run build        # = typecheck (tsc --noEmit) + bundle (bun build --format iife) + build:html
```

Hasil: `turbo-circuit.html` di root (arahkan output lain lewat env var `SG_OUT`).
`assets.ts` sudah disertakan (tergenerasi); untuk membuat ulang dari PNG mentah:
`python3 gen_assets_ts.py`.
