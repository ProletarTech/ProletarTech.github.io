# CHANGELOG

Semua tanggal memakai format `YYYY-MM-DD`. Nomor rilis publikasi ditetapkan `0.3.0` pada Work Order rilis final.

## 0.1.0-dev — 2026-11-16

### Ditambahkan

- Pustaka Android `:core` mandiri untuk Communication Engine, Protocol Engine, dan Diagnostic Engine.
- Source publik untuk:
  - transport USB serial dan driver FTDI native;
  - wire engine K-Line dengan wake pulse, echo filter, timeout, retry, dan validasi frame;
  - lifecycle sesi dan single-flight (`EcuSessionManager`);
  - framing, checksum, dan parser identitas;
  - identifikasi ECU/ECM dengan exact match, ambiguity handling, dan placeholder belum terverifikasi;
  - pembacaan/penghapusan DTC dan database 15 kode referensi;
  - Live Data parser generik, validasi frame, rotasi extension, dan kebijakan polling;
  - model data ECM, identitas, dan katalog.
- 135 unit test yang berjalan tanpa hardware.
- Contoh sintetis untuk frame request, respons identifikasi, DTC, dan live data (tabel contoh 0x7A).
- Dokumentasi developer Bahasa Indonesia dan audit kepemilikan/keamanan.
- `ecm_database.json` contoh berisi tiga record sintetis.

### Diubah dari source proyek

- `EcmDatabase.kt`: kait Security/Integrity dihapus dari jalur pemuatan aset; pembacaan aset dikembalikan ke jalur biasa. Tiga record fallback kendaraan nyata diganti tiga record sintetis. Perubahan ini dicatat di [audit/SOURCE_MAPPING.md](audit/SOURCE_MAPPING.md).
- `EcmCatalogAndIdentityTest.kt`: ID record disesuaikan dengan dataset sintetis. Test Live Data (termasuk pemeriksaan AFR `UNSUPPORTED` dan ketiadaan `O2_RAW`) dipakai apa adanya dari proyek.

### Tidak disertakan

- Application Layer dan Security/Integrity.
- Database ECM lengkap, profil/MAP pihak ketiga yang hak redistribusinya belum terbukti, firmware, dan aset pihak ketiga lain.
- Katalog tabel Live Data bawaan: ditarik sampai hak penggunaan dan validasi perangkat keras selesai.
- Modul tuning, remap, flash, backup, dan UI.
- Keystore, private key, token, dan kredensial.

### Diverifikasi

- `gradle --offline clean test`: 135 test lulus, 0 gagal.
- `gradle --offline assembleDebug`: AAR debug berhasil dibangun.
- APK referensi historis `RevCore build 161126.apk`, SHA-256 `b2b6c5bd68cc9c727c2babe0c510b928a6135fa7ef5e9d8847275887c8647432`, terbaca tanpa key.

### Diketahui belum

- Tidak ada pengujian pada ECU fisik dalam repository ini.
- Profil Keihin KWP, Shindengen, Denso, dan Keihin H99B masih kosong karena frame belum terbukti.
- AFR tidak tersedia dari ECU; host tidak menurunkannya.
- Katalog Live Data bawaan kosong; `queryLiveData()` mengembalikan `UNSUPPORTED_PROFILE` sampai ada profil dengan hak yang jelas dan validasi perangkat keras.

## 0.2.0-dev — 2026-11-17

### Ditambahkan

- [docs/ECM_DATABASE_SCHEMA.md](docs/ECM_DATABASE_SCHEMA.md): skema database kendaraan/ECU generik dan aturan bukti.
- [examples/vehicle_db/vehicle_template.json](examples/vehicle_db/vehicle_template.json): template satu record kendaraan sintetis.
- [docs/MAP_FORMAT.md](docs/MAP_FORMAT.md): format MAP generik, aturan indeks, skala, dan interpolasi bilinear.
- [examples/maps/synthetic_map.json](examples/maps/synthetic_map.json): MAP sintetis 8×11.
- [tools/validate_datasets.py](tools/validate_datasets.py): validator dan parser dataset tanpa dependency, termasuk demo interpolasi.
- [docs/DATASET_CONTRIBUTION.md](docs/DATASET_CONTRIBUTION.md): prosedur menambah kendaraan, profil ECU, profil Live Data, dan MAP.
- [docs/FILE_REQUESTS.md](docs/FILE_REQUESTS.md): kebijakan permintaan berkas dan kriteria peninjauan.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md): teks lisensi dependency langsung dan transitif.
- Bagian README untuk memakai Communication Core, menambah protokol, database kendaraan, MAP, laporan bug, kontribusi, dan permintaan berkas.

### Diubah

- Konstanta dan katalog Live Data bawaan yang hak penggunaannya belum jelas ditarik dari source, test, fixture, dan dokumentasi publik. Parser generik dan contoh sintetis 0x7A dipertahankan.
- Nama dan rujukan pihak ketiga yang tidak diperlukan dihapus dari dokumen publik; provenance tetap dicatat secara faktual.
- Inventaris manifest, audit, dan panduan pengujian disesuaikan dengan 112 berkas, 46 source (8.595 baris), dan 15 test (2.274 baris, 135 `@Test`).

### Diverifikasi

- `gradle --offline clean test`: 135 test lulus, 0 gagal, 0 error, 0 dilewati.
- `gradle --offline assembleDebug`: AAR debug berhasil dibangun.
- `py tools/validate_fixtures.py --verbose`: seluruh fixture sintetis konsisten.
- `py tools/validate_datasets.py --verbose --demo`: 5 pemeriksaan dataset lulus; demo bilinear 1,34 ms pada 3500 rpm dan 45% load.
- Tidak ada pengujian hardware ECU dalam verifikasi ini.

## 0.3.0 — 2026-11-17

### Ditambahkan

- **MAP/Data Engine publik:** `data/map/MapDocument.kt` (model, parser, validator, interpolasi bilinear tanpa ekstrapolasi) dan `MiniJson.kt` (parser JSON mandiri tanpa dependency). ID wajib berawalan `SAMPLE-`.
- **Analisis ROM read-only:** `data/rom/RomImage.kt` dengan pembacaan word 16-bit, checksum aditif, CRC-16/Modbus, dan diff blok. Tidak ada jalur tulis, flash, atau perbaikan checksum. `CalibrationMap.kt` dan `ModifiedBlock.kt` disalin apa adanya dari proyek.
- **Storage utilitas tanpa UI:** `core/storage/ProletarTechStorage.kt` untuk folder `ProletarTech/`, sanitasi nama, dan penamaan berkas unik. Satu adaptasi izin untuk menghindari dependency `androidx.core`.
- **Session log diagnostik:** `core/tuning/TuningLog.kt` dengan status, progres terukur, deduplikasi event terminal, dan ekspor teks. Tanpa UI.
- **Dokumentasi:** [docs/ROM_ANALYSIS.md](docs/ROM_ANALYSIS.md) dan [docs/STORAGE_AND_LOGS.md](docs/STORAGE_AND_LOGS.md).
- **Test:** `MapDocumentTest` (8), `RomImageTest` (5), `ProletarTechStorageTest` (3), `TuningLogTest` (2).

### Diubah

- README, manifest, audit, panduan source, dan panduan pengujian disesuaikan dengan 53 source (9.791 baris), 19 test (2.517 baris, 153 `@Test`), dan 24 dokumen `docs/`.
- Status rilis ditetapkan `0.3.0`; bahasa "menunggu persetujuan" diganti dengan batas cakupan teknis yang berlaku.

### Tidak disertakan

- Modul profil pihak ketiga: container crypto, profil, matcher, flash engine, remap workflow, dan editor berasal dari referensi pihak ketiga atau jalur flash; tidak dipublikasikan.
- UI/Application Layer, Security/Integrity, dan komponen khusus Gate 10.
- Database/MAP nyata, firmware, dan katalog Live Data proprietary.

### Diverifikasi

- `gradle --offline clean test`: 153 test lulus, 0 gagal.
- `gradle --offline assembleDebug`: AAR debug berhasil dibangun.
- `py tools/validate_fixtures.py --verbose` dan `py tools/validate_datasets.py --verbose --demo`: lulus.
- Tidak ada pengujian ECU fisik.

## 0.3.1-dev — 2026-11-20

### Ditambahkan

- **KWP2000 (ISO 14230) di K-Line:** `KwpFrameCodec`, `KwpKlineLink` (fast init 25/25 ms, checksum modulo-256, echo filter), dan `Kwp2000Protocol` (StartCommunication, tester present, identify, read/clear DTC, read data by local identifier) di balik kontrak `EcuProtocol`.
- **DTC Honda toleran format:** `HondaDtcDatabase.parseDtcPacketStrict` menerima count-prefixed pair, count-prefixed `[kode, sub, status]`, daftar kode blink, pasangan langsung, dan kode OBD ASCII; payload tak dikenal menghasilkan `DtcReadResult.Unrecognized` dengan hex mentah, bukan "tidak ada DTC".
- **Routing diagnostik per keluarga:** `HondaEcuProfiles.diagnosticCatalogFor` memakai katalog baseline netral-keluarga bila frame keluarga belum terbukti, dan `queryLiveData()` tetap menjalankan fallback PID walaupun katalog tabel kosong.
- **14 kode MIL Honda terdokumentasi** (1, 7, 8, 9, 11, 12, 21, 29, 33, 52, 54, 67, 86, 91), termasuk entri tingkat-blink (`subCode = 0`).
- **`HondaMilBlinkGuide`:** panduan MIL kedipan offline (panjang = 10, pendek = 1) dengan arti kode dan langkah pemeriksaan; kode tak dikenal dilaporkan jujur.
- **Laporan dan riwayat scan:** `ScanReport` (teks siap-bagi + JSON), `ScanReportCapture` (identitas, DTC, sensor terbaca), `ScanReportStore` (satu JSON per laporan, folder `Reports/`, tidak menimpa berkas).
- **`TelemetryHistory`:** riwayat deret waktu sensor valid untuk grafik dashboard, dengan `series()`, `stats()`, dan `toCsv()`; sensor yang tidak menjawab menjadi celah, bukan nol.
- **Ekspor log hex:** `SnifferExport.hexdump`/`rawHex` dan `CommunicationSniffer.exportAsHexdump()` untuk dump byte setia tanpa decoding.
- **Test:** 30 unit test baru untuk empat fitur di atas; total suite `:core` menjadi 211 test.

### Diverifikasi

- `:core:testDebugUnitTest`: 211 test lulus, 0 gagal.
- Tidak ada pengujian pada ECU fisik dalam verifikasi ini.

## Pasca 0.3.1-dev — pengembangan berjalan di repository privat

Sejak 2026-11-20 pekerjaan berlanjut pada repository pengembangan yang bersifat privat: modul aplikasi Android, utilitas desktop, perkakas pustaka peta, dan aset kerja. Entri perubahannya tidak dirinci di situs ini karena berada di luar cakupan publikasi.

Yang berlaku untuk materi di situs ini:

- Cakupan publik tidak berubah. Dokumentasi, laporan audit, contoh sintetis, dan demo browser yang disajikan di sini tetap mengikuti rilis `0.3.x` dan batas yang dijelaskan di [Batas publikasi](/boundary/).
- Status verifikasi pada dokumen audit tertanggal 2026-11-17 dan merupakan hasil pengukuran terhadap salinan rilis, bukan terhadap tree kerja yang lebih baru.
- Tidak ada klaim pengujian pada ECU fisik pada entri mana pun, termasuk entri `0.3.1-dev` di atas.

### 2026-12-20 — dokumen publik diselaraskan dengan pustaka

- [Panduan uji](/docs/testing-guide/) memuat peta test `:core` yang dihitung ulang: 36 berkas dan 285 method `@Test`. Sebelumnya peta berhenti pada 19 berkas dan 153 method.
- [Analisis ROM](/docs/rom-analysis/) tidak lagi menyebut pustaka bebas dari perbaikan checksum. Perbaikan satu field checksum pada image di memori memang ada di tree kerja, bekerja tanpa menyentuh perangkat, dan berada di luar arsip `0.3.0`; batasnya dirinci per kelas.
- Dokumen batas, skema database ECM, format MAP, identifikasi ECU, panduan adapter USB, dan panduan kontribusi diperbaiki pada klaim yang terbalik antara "arsip publikasi" dan "tree kerja".
- Penjaga `tools/check_repo_claims.py` ditambahkan: ia menghitung ulang angka dokumen dari source dan `git ls-files`, lalu menolak run bila muncul paket build, bentuk kredensial, artefak biner tanpa pengakuan, atau path pengguna pada berkas baru. Angka pada dokumen publik kini punya pemeriksaan, bukan hanya catatan tangan. Guard ini dijalankan otomatis pada setiap push di repository pengembangan; hijau di sana berarti dokumen cocok dengan source, bukan berarti test perangkat lulus.
- Tidak ada perubahan perilaku pustaka `:core`, dan tidak ada entri yang mengklaim uji perangkat keras.

### 2026-12-20 — pemeriksaan hak cipta pada halaman publik

- Byte yang disajikan diperiksa, bukan hanya klaim dokumen: nol nama perkakas komersial, nol berkas peta/biner, dan katalog profil pada demo memang kosong.
- Empat repository publik yang dikutip halaman demo kini tercatat dengan commit terpinned dan status lisensinya di [Notices pihak ketiga](/legal/third-party-notices/) §6 — dua GPL-3.0, dua tanpa berkas lisensi. Karena tidak ada yang memberi hak pakai, konstantanya tidak pernah masuk pustaka `:core`, arsip rilis, atau katalog profil situs.
- [Dekoding sensor](/docs/sensor-decoding/) §11 mendefinisikan kelas bukti `CAPTURE_VERIFIED`, `OWNER_CONFIRMED`, dan `RAW_ONLY`, supaya angka kandidat tidak terbaca sebagai verifikasi lintas model.
- Teks demo tidak lagi menyebut konstanta konversi dari sumber tanpa lisensi; hanya tautan provenance yang tersisa. Validator situs kini menuntut setiap repo yang dikutip halaman publik tercatat di notices.

### 2026-12-20 — penyempurnaan halaman publik

- Bilangan pada beranda tidak lagi diketik ulang. [facts.json](/facts.json) menyimpan nilai, tanggal, perintah, dan cakupannya; generator menyisipkannya ke halaman, dan validator menghitung ulang jumlah baris Kotlin serta C# langsung dari repository sumber. Pemeriksaan mandiri desktop dijalankan ulang pada Windows: `PASS=236 FAIL=0`, sama dengan angka yang ditampilkan.
- Setiap halaman membawa metadata berbagi (pratinjau tautan), blok JSON-LD `TechArticle`/`CollectionPage`/`WebPage` dengan breadcrumb, `WebSite` + `SearchAction` pada beranda, dan `WebApplication` pada demo. Data terstruktur sengaja tidak menautkan repository pengembangan yang bersifat privat.
- Tema terang ditambahkan dan dapat dipilih dari bilah atas; pilihan tersimpan dan diterapkan sebelum CSS melukis sehingga tidak ada kedip gelap. Bingkai demo tetap gelap karena menggambarkan perangkat, bukan karena tema belum diterapkan.
- Hasil pencarian kini melompat ke bagian yang cocok (`url#anchor`), bukan hanya ke atas halaman; tombol `/` memusatkan kolom cari; pencarian kosong menawarkan istilah yang ada di indeks.
- Aksesibilitas dan rajalan: `th scope` pada seluruh tabel (termasuk tabel yang dibangun demo), `aria-current` pada navigasi aktif, tautan "Ke atas", `sizes` pada favicon `.ico`, `lastmod` pada sitemap.
- Workflow penerbitan menjalankan `node check.mjs` sebelum artefak diunggah. Halaman tidak lagi terbit bila validator gagal.

## Riwayat referensi internal (bukan changelog publikasi)

- Build `141126`, `151126`, dan `161126` adalah APK yang dianalisis. Build `161126` menjadi referensi utama perilaku.
- Perubahan penting pada build terbaru: penanganan AFR di Live Monitor menjadi jujur (`UNSUPPORTED`, tanpa derivasi host), dan penambahan modul storage aplikasi. UI/Application Layer storage tidak termasuk publikasi; utilitas storage tanpa UI disertakan pada 0.3.0.
