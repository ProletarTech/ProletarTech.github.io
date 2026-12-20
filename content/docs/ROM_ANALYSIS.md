# ANALISIS ROM READ-ONLY

Dokumen ini menjelaskan `com.proletartech.android.data.rom.RomImage`, utilitas untuk membaca
dan membandingkan image ROM/ECU yang Anda miliki. `RomImage` sendiri **read-only**: ia hanya
akses byte/word, checksum, dan diff — tidak ada fungsi tulis ke perangkat, flashing, atau remap.

Paket `data.rom` dan `data.prt` sudah bertambah sejak rilis `0.3.0`. Inventaris saat ini
(terukur 2026-12-20) ada di §7, dan mencakup perbaikan field checksum pada **buffer image di
memori**. Perbedaan itu penting: tidak satu pun kelas di bawah mengirim frame atau menyentuh
ECU.

## 1. Ruang lingkup

`RomImage` menyediakan:

- akses byte dan word 16-bit big/little-endian;
- checksum aditif 16-bit;
- CRC-16 gaya Modbus;
- diff blok terhadap image lain.

`RomImage` tidak mengetahui model ECU, offset peta, atau arti kalibrasi. Offset dan
rentang checksum selalu diberikan pemanggil. Repository tidak menyertakan image ROM nyata.

## 2. API

```kotlin
val stock = RomImage(bytes = stockBytes, name = "stock.bin")
val tuned = RomImage(bytes = tunedBytes, name = "tuned.bin")

val word = stock.word16(offset = 0x100, bigEndian = true)
val sum = stock.additiveChecksum16()
val crc = stock.crc16()
val diff = stock.diff(tuned)
```

| Method | Hasil |
|---|---|
| `byteAt(offset)` | `Int` 0..255 atau `null` bila di luar batas |
| `word16(offset, bigEndian)` | `Int` 0..65535 atau `null` |
| `additiveChecksum16(start, endExclusive)` | Jumlah 8-bit modulo 65536 atau `null` |
| `crc16(start, endExclusive)` | CRC-16 atau `null` |
| `diff(other)` | `RomDiffResult` |

## 3. Diff

`diff` membandingkan byte yang sama-sama tersedia dan menggabungkan perubahan berurutan
menjadi satu `ModifiedBlock`. Bila ukuran image berbeda:

- `sizeMismatch = true`;
- byte tambahan pada salah satu image dilaporkan sebagai satu blok tambahan;
- `totalBytesDifferent` hanya menghitung byte pada panjang yang dibandingkan.

Blok menyimpan byte asli dan byte modifikasi, sehingga analisis dapat menampilkan isi
perubahan tanpa menulis ulang image.

## 4. Checksum

Checksum dihitung dari rentang yang diminta. `RomImage` tidak menebak lokasi checksum dan
tidak memperbaiki checksum. Jika checksum suatu ECU memakai algoritma lain, implementasikan
fungsi terpisah dan dokumentasikan referensinya. Jangan memberi label `VERIFIED` tanpa
pengujian pada image yang diketahui.

`K25GChecksum` adalah fungsi terpisah semacam itu, khusus keluarga K25G: jumlahan word 32-bit
atas image berukuran tetap, disimpan pada satu field tetap. Konstanta ukuran dan offsetnya ada
di `core/src/main/java/com/proletartech/android/data/rom/K25GChecksum.kt` dan tidak diulang di
sini. `inspect()` hanya membandingkan; `repair()` menulis ulang field checksum itu **pada array
yang diberikan pemanggil** dan mengembalikan status. Ia tidak membuka perangkat, tidak mengirim
frame, tidak menulis ke ECU, dan tidak mengubah berkas di disk.

## 5. Batas bukti

Semua analisis ROM bersifat `UNVERIFIED` sampai dibandingkan dengan dump yang sah dan
diuji pada perangkat. Diff yang rapi bukan bukti bahwa perubahan aman atau dapat ditulis
ke ECU. Perbaikan checksum yang membuat image menjadi konsisten secara internal **tidak**
membuktikan image itu dapat diterima ECU.

Yang tidak disediakan paket ini:

- jalur flashing atau penulisan ke perangkat;
- definisi peta proprietary (ada di modul aplikasi/desktop, bukan di `:core`);
- image ROM, BIN, atau firmware pihak ketiga.

Yang **ada** dan harus dibaca sebelum dianggap aman: perbaikan field checksum pada image di
memori (`K25GChecksum.repair`) dan penyusunan paket berkas hasil ekspor (`PrtPackageCodec`).
Keduanya operasi berkas/buffer, bukan operasi perangkat.

## 6. Contoh

```kotlin
val result = RomImage(stock).diff(RomImage(candidate))
println("${result.totalBytesDifferent} byte berbeda dalam ${result.modifiedBlocks.size} blok")
result.modifiedBlocks.forEach { block ->
    println("${block.label}: ${block.length} byte @ ${block.offset}")
}
```

## 7. Inventaris paket saat ini (berubah setelah `0.3.0`)

Arsip `0.3.0` hanya memuat `RomImage`, `CalibrationMap`, dan `ModifiedBlock`. Paket di
repository pengembangan sekarang lebih luas:

| Kelas | Isi | Menyentuh perangkat? | Status |
|---|---|---|---|
| `data.rom.RomImage` | akses byte/word, checksum aditif, CRC-16, diff blok | Tidak | Publik sejak `0.3.0` |
| `data.rom.CalibrationMap`, `data.rom.ModifiedBlock` | model blok kalibrasi dan hasil diff | Tidak | Publik sejak `0.3.0` |
| `data.rom.K25GChecksum` | `inspect()` dan `repair()` atas satu field checksum pada image berukuran tetap | Tidak | Ditambahkan setelah `0.3.0`; konstanta ukuran/offset hanya ada di source, dan kelas ini perlu keputusan cakupan sebelum arsip berikutnya |
| `data.prt.PrtPackage` + `PrtPackageCodec` | kontainer ZIP `proletar-research-technology` v1: `image.bin`, `manifest.json` (ecuId, imageSize, sha256, sum32, source, aiGenerated, calibration), `changes.tsv`; batas uncompressed 4 MB | Tidak | Ditambahkan setelah `0.3.0`; format tukar-menukar berkas, bukan format ECU |

Test yang menutup keduanya: `data/rom/K25GChecksumTest.kt` (4) dan `data/prt/PrtPackageCodecTest.kt` (4).

Karena `K25GChecksum` menyimpan offset dan algoritma yang terbukti pada image K25G nyata,
materi ini berada di luar arsip publik `0.3.0`. Bila arsip publikasi disusun ulang, kelas ini
harus diputuskan secara eksplisit: ikut sebagai analisis berkas, atau tetap di tree privat.
