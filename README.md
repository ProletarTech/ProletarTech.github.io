# proletartech.github.io

Situs publik ProletarTech: halaman beranda, dokumentasi teknis, laporan audit,
dan demo pemindai browser. Diterbitkan lewat GitHub Pages.

Sumber materi adalah repository privat `ProletarTech/proletar-project-GitHub-Upload`.
Situs ini hanya berisi dokumen, contoh sintetis, dan demo — tanpa APK, basis data
kendaraan nyata, berkas MAP pihak ketiga, firmware, atau kredensial.
Batasnya dijelaskan di <https://proletartech.github.io/boundary/>.

## Struktur

| Berkas / direktori | Isi |
|---|---|
| `build.mjs` | Generator situs statis; membaca `content/` dan `static/`, menulis `_site/` |
| `check.mjs` | Validator hasil build: tautan mati, sisa Markdown, materi terlarang, metadata |
| `serve.mjs` | Server pratinjau lokal untuk `_site/` |
| `content/docs/` | dokumen teknis (Markdown, disalin dari repo sumber) |
| `content/audit/` | laporan audit |
| `content/legal/` | Notice hak, lisensi dependensi, notices pihak ketiga |
| `content/repo/` | `CHANGELOG.md`, `CONTRIBUTING.md` |
| `content/pages/` | Beranda, halaman batas publikasi, kerangka pencarian, `facts.json` |
| `static/` | `brand.css`, `brand.js`, logo, dan demo `web/` |
| `.github/workflows/deploy-pages.yml` | Build dan deploy ke Pages |

## Menjalankan

Butuh Node.js 20 atau lebih baru. Tidak ada dependensi npm.

```sh
node build.mjs     # hasil di _site/
node check.mjs     # validasi; keluar dengan kode 0 jika lulus
node serve.mjs     # pratinjau di http://127.0.0.1:8099
```

`check.mjs` memeriksa:

1. setiap `href` internal menunjuk berkas yang benar-benar ada;
2. tidak ada sisa sintaks Markdown di luar blok kode;
3. tidak ada ekstensi artefak biner di `_site/`;
4. tidak ada jalur pengguna, kunci privat, atau token;
5. metadata `title`, `description`, `canonical` di setiap halaman;
6. indeks pencarian tidak menunjuk URL mati;
7. nama modul profil pihak ketiga dan jalur aset internal repo tidak muncul;
8. `git ls-files` tidak melacak artefak terlarang;
9. dengan `PROLETARTECH_SRC` diisi: setiap salinan di `content/` identik dengan berkas aslinya di repo sumber;
10. setiap `github.com/<pemilik>/<repo>` yang dikutip halaman publik tercatat di `content/legal/THIRD_PARTY_NOTICES.md` (kecuali organisasi `ProletarTech` sendiri);
11. metadata berbagi (`og:image`, `twitter:card`), JSON-LD yang dapat diurai, favicon yang benar-benar ada, `lastmod` sitemap, penyala tema di setiap halaman, dan `th scope` pada tabel;
12. bilangan pada beranda: `facts.json` harus punya `n`, tanggal, perintah, dan cakupan; halaman muka harus menampilkannya; dengan `PROLETARTECH_SRC` diisi, jumlah baris Kotlin dan C# dihitung ulang dari sumber dan wajib sama.

```sh
# hanya di Windows: jalankan pemeriksaan mandiri desktop dan cocokkan jumlahnya
PROLETARTECH_SRC=/path/to/repo-sumber PROLETARTECH_RUN_TESTS=1 node check.mjs
```

## Penerbitan

Push ke `main` menjalankan workflow `deploy-pages.yml`: `node build.mjs`,
assertion berkas kunci, `node check.mjs`, lalu `actions/configure-pages` + `upload-pages-artifact`.
Situs tidak diterbitkan bila validator gagal.
Situs tampil di <https://proletartech.github.io/>.

## Menyinkronkan ulang dari repo sumber

`content/` adalah salinan. Setelah dokumen di repo sumber berubah, salin ulang
berkas terkait lalu jalankan `node build.mjs && node check.mjs`.
Periksa kembali hasil `check.mjs` sebelum mendorong — situs ini publik.

Untuk memastikan tidak ada suntingan yang tertinggal di repo sumber, bandingkan langsung:

```sh
PROLETARTECH_SRC=/path/to/proletar-project-GitHub-Upload node check.mjs
```

Perbandingan mencakup `content/docs`, `content/audit`, `content/legal`, dan `CONTRIBUTING.md`.
`CHANGELOG.md` sengaja diringkas untuk publik (entri pengembangan privat tidak disalin), sehingga
tidak ikut dibandingkan.
