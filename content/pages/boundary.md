# Batas Publikasi

Halaman ini menjelaskan apa yang **sengaja tidak** ikut dipublikasikan, mengapa, dan bagaimana
pernyataan itu bisa diperiksa. Situs ini memuat dokumentasi, laporan audit, contoh sintetis, dan
demo yang berjalan di peramban — bukan berkas hasil analisis perangkat keras.

## 1. Yang tidak dipublikasikan

| Kelompok | Status | Alasan |
|---|---|---|
| APK, AAB, AAR, JAR, SO, DEX | Tidak disertakan | Artefak hasil build; hak dan asal-usulnya belum terbukti untuk redistribusi |
| Database ECM lengkap | Tidak disertakan | Berisi materi pihak ketiga; hanya skema dan contoh sintetis yang diterbitkan |
| Database kendaraan nyata | Tidak disertakan | Hasil pengumpulan yang hak pakainya belum jelas |
| Berkas MAP pihak ketiga | Tidak disertakan | Definisi peta proprietary milik pembuatnya |
| Manifest profil pihak ketiga | Tidak disertakan | Termasuk namanya, sesuai keputusan cakupan |
| Katalog tabel Live Data bawaan | Dikosongkan | Konstanta proprietary ditarik dari source, test, fixture, dan dokumentasi |
| Workflow flash/remap dan jalur tulis ROM | Tidak disertakan | Di luar cakupan dokumentasi publik |
| Kripto kontainer MAP | Tidak disertakan | Bagian dari jalur tulis |
| Firmware, bootloader, binary ECU | Tidak disertakan | Materi analisis perangkat keras |
| Keystore, private key, sertifikat signing, token | Tidak disertakan | Rahasia; tidak pernah masuk repository |
| Kredensial, path personal, output build | Tidak disertakan | Tidak relevan dan berisiko |

## 2. Yang dipublikasikan

| Kelompok | Isi |
|---|---|
| Pustaka inti | Source Kotlin `:core` dan `:app` beserta test |
| Utilitas desktop | Source C# utilitas Windows |
| Dokumen teknis | 24 halaman di bagian [Dokumentasi](/docs/) |
| Laporan audit | 6 halaman di bagian [Laporan audit](/audit/) |
| Contoh | Dataset sintetis berawalan `SAMPLE-` dan fixture frame |
| Demo | Pemindai browser pada [/demo/](/demo/) |
| Legal | Notices, lisensi dependensi, atribusi pada [Legal](/legal/) |

## 3. Aturan penamaan status

Setiap pernyataan teknis di dokumentasi memakai satu dari tiga label ini. Tujuannya supaya pembaca
tidak perlu menebak seberapa jauh sebuah bagian sudah teruji.

| Label | Arti |
|---|---|
| `ORIGINAL` | Source identik dengan proyek sumber; provenance tercatat |
| `RECONSTRUCTED` | Ditulis ulang dari pemahaman protokol; teruji unit dan fixture, belum tentu teruji perangkat keras |
| `HYPOTHESIS` | Dugaan yang belum punya bukti; dilarang dipakai sebagai jalur otomatis |
| `UNRESOLVED` | Modul referensi ditemukan, tetapi konstanta atau frame-nya belum terbukti |

`AMBIGUOUS` dipakai pada pencocokan identitas ECM: bila lebih dari satu kandidat cocok, hasilnya
bukan "didukung", melainkan tanda bahwa perlu penguatan kunci.

## 4. Larangan tetap

- Jangan mengunggah APK, materi analisis, database atau MAP nyata, maupun firmware.
- Jangan menambahkan kredensial, keystore, atau private key.
- Jangan menyertakan katalog proprietary yang hak pakainya belum jelas.
- Jangan mengklaim pengujian kendaraan yang tidak dilakukan.

Empat larangan ini berlaku untuk kontribusi apa pun, termasuk issue, lampiran, log, dan contoh test.

## 5. Cara memeriksa

Pemeriksaan yang dijalankan sebelum publikasi, dan boleh diulang siapa pun yang punya berkas sumber
di direktori yang sama:

```bat
py tools/validate_fixtures.py --verbose
py tools/validate_datasets.py --verbose --demo
```

Kedua validator itu menuntut dataset sintetis, sehingga terhadap tree pengembangan ia memang gagal:
database kerja memuat identitas nyata dan aset pihak ketiga berada di tree yang sama. Kegagalannya
signal batas, bukan bug. Untuk menjaga **angka pada dokumen** tetap benar, ada penjaga ketiga:

```bat
py tools/check_repo_claims.py --verbose
```

Guard itu menghitung ulang jumlah `@Test`, jumlah berkas tertrack, dan komposisi `ecm_database.json`
dari source serta `git ls-files`, lalu menolak berkas tertrack berupa paket build, bahan kunci, token
nyata, artefak biner yang belum diakui, atau path pengguna pada berkas yang belum diakui. Artefak biner
yang memang dipertahankan pada repository pengembangan dilaporkan sebagai catatan terbuka, bukan sebagai
butir yang hilang dari laporan. Ia membuktikan dokumen tidak menulis angka
usang; ia tidak menjalankan test dan tidak membuktikan sebuah arsip bersih. Pada repository pengembangan
guard ini dijalankan otomatis setiap push, dan hijau di sana berarti dokumen cocok dengan source — bukan
berarti test perangkat lulus.

```bash
# pola yang tidak boleh muncul pada berkas yang dipublikasikan
grep -rniE "BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|keystore|password[[:space:]]*=|api[_-]?key|bearer " .
grep -rn "Users" --include="*.md" --include="*.kt" --include="*.cs" .
```

Rincian perintah dan hasilnya ada di [audit/SECURITY_AUDIT.md](/audit/security-audit/) dan
[audit/PUBLICATION_AUDIT.md](/audit/publication-audit/).

## 6. Catatan hak

Repository ini **bukan** perangkat lunak sumber terbuka OSI. Hak atas materi milik pihak ketiga tetap
pada pemiliknya, dan penerbitan dokumentasi tidak berarti pemberian hak atas materi tersebut. Teks
lengkap pada [Notices](/legal/notice/), dasar hukum tiap dependensi pada
[Lisensi dependensi](/legal/license-dependencies/), dan atribusi pada
[Third-party notices](/legal/third-party-notices/).
