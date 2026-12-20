# ARCHITECTURE

Dokumen ini menjelaskan arsitektur modul publik ProletarTech, hubungan antar-modul, dan batas yang sengaja tidak dipublikasikan.

## 1. Prinsip arsitektur

1. **Pemisahan transport dan protokol.** Driver USB hanya memindahkan byte. Framing, echo, timeout, checksum, dan interpretasi berada di layer di atasnya. Kontrak `WireLink` memisahkan link komunikasi (K-Line, nanti CAN) dari `EcuProtocol`, yang memisahkan operasi diagnostik dari merek ECU.
2. **Satu transaksi pada satu waktu.** `EcuSessionManager` memegang mutex tunggal. Identifikasi, Live Data, DTC, dan recovery tidak boleh mengirim frame bersamaan.
3. **Tidak ada keberhasilan tanpa bukti.** Respons harus checksum-valid dan panjangnya cocok. Nilai sensor di luar rentang dibuang, bukan diubah menjadi nol. DTC yang gagal dibaca bukan "tidak ada DTC".
4. **Keluarga ECU dipisahkan.** Header respons hanya memilih profil routing, bukan mengklaim model kendaraan. Profil yang belum terbukti dibiarkan kosong.
5. **Label bukti melekat pada data.** `EvidenceStatus` membedakan bukti binary, xref, rekonstruksi, hipotesis, dan unresolved.

## 2. Diagram layer

```text
┌──────────────────────────────────────────────────────────────┐
│ Aplikasi pemanggil (tidak dipublikasikan)                    │
│ - izin USB, lifecycle, UI, kebijakan integritas               │
└───────────────────────────────┬──────────────────────────────┘
                                │ memanggil API publik
┌───────────────────────────────▼──────────────────────────────┐
│ HondaProtocolEngine (protocol/)                              │
│ - connect / identify / live / DTC / clear / disconnect        │
│ - StateFlow status, log, telemetry                            │
│ - diadaptasi oleh HondaEcuProtocol : EcuProtocol              │
├───────────────────────────────────────────────────────────────┤
│ Kwp2000Protocol : EcuProtocol (protocol/)                    │
│ - fast init, StartCommunication, TesterPresent                │
│ - ReadEcuIdentification / DTC read+clear / local identifier   │
└───────────────┬───────────────────────────────┬──────────────┘
                │                               │
┌───────────────▼──────────────┐  ┌─────────────▼──────────────┐
│ EcuSessionManager (comm/)    │  │ Model & katalog (data/ecu) │
│ - lifecycle, mutex, family   │  │ - EcmModel, EcuIdentity    │
└───────────────┬──────────────┘  │ - EcmDatabase, canonicalizer│
                │                 └────────────────────────────┘
┌───────────────▼──────────────┐
│ K-Line wire engines (comm/)  │
│ - KlineWireEngine: Honda    │
│ - KwpKlineLink/KwpFrameCodec │
│   (ISO 14230-2)              │
│ - echo, timeout, retry       │
└───────┬──────────────────────┘
        │ UsbTransport
┌───────▼──────────────────────────────────────────────────────┐
│ USB layer                                                    │
│ - UsbSerialLibraryTransport: FTDI/CH340/CP210x/Prolific/CDC  │
│ - FtdiSerialDriver: kontrol SIO FTDI langsung                │
└──────────────────────────────────────────────────────────────┘
```

## 3. Tanggung jawab per package

| Package | Tanggung jawab | Tidak bertanggung jawab atas |
|---|---|---|
| `core.usb` | Membuka device, permission check, memilih driver, 8N1, DTR/RTS, purge, read/write | Framing, checksum, arti byte |
| `core.ftdi` | Kontrol FTDI native: reset SIO, latency, baud divisor, break, bulk endpoint | Deteksi ECU, protokol Honda |
| `core.comm` | Framing, checksum, echo, scan frame, wake pulse, `WireLink`/`WireConfig`, lifecycle sesi generik (keluarga ECU di-inject), profil Live Data, codec/link KWP2000 | UI, penyimpanan, dataset kendaraan |
| `core.protocol` | Kontrak `EcuProtocol` (identify, DTC, live data, capabilities) dengan hasil netral-protokol (`EcuDtc`, `DtcQueryResult`, `LiveSnapshot`), alur Honda PGM-FI, KWP2000, identifikasi, telemetry, log | Membuka USB, memilih device |
| `core.protocol.legacy` | Salinan engine lama sebagai referensi rollback | Jalur utama |
| `core.report` | Laporan scan (teks + JSON), penyimpanan riwayat berbasis `File` | API Android, UI |
| `data.ecu` | Model ECM, identitas, kanonikalisasi, pencocokan database | Komunikasi wire |

## 4. Alur data

### 4.1 Transaksi wire

```text
request ByteArray
  → KlineWireEngine.transceive
      → purge RX/TX
      → drain byte lama
      → register TX (untuk deteksi echo)
      → write (satu frame atau paced)
      → read sampai timeout
      → strip echo di awal
      → scan kandidat frame
          - header dikenal?
          - declared length cocok?
          - bukan echo TX sendiri?
          - checksum valid?
      → CommandOutcome.Frame / Failure
  → EcuSessionManager
      → markAlive / markFailure
      → resolusi keluarga lewat resolver yang di-inject (Honda: header respons)
```

### 4.2 Identifikasi

```text
identifyEcu()
  → wake pulse 70/130 ms @10400
  → tester present
  → query ID 00/F0, 72/00, 71/00, probe live
  → jika tidak ada frame valid: ulang @9600
  → jika masih tidak ada: wake ulang + @10400
  → jika masih tidak ada: query 0x1A, lalu probe presence
  → canonicalisasi payload
  → EcmDatabase.resolveIdentity
      EXACT / PARTIAL_MATCH / AMBIGUOUS / NOT_FOUND
  → publish model hanya untuk EXACT
```

### 4.3 Live Data

```text
queryLiveData()
  → jika katalog tabel profil kosong → langsung fallback PID baseline
  → tabel cache dan tabel profil (jika pemilik data mendaftarkan tabel)
  → fallback PID 0x21 (cooldown 10 s setelah gagal)
  → parse payload sesuai profil
  → buang field di luar rentang
  → tandai sensor engine-running-only sebagai NOT_AVAILABLE_IN_KOEO
  → AFR selalu UNSUPPORTED
  → LiveTelemetry
```

### 4.4 DTC

```text
readDtcs()
  → katalog DTC profil aktif
      keluarga tanpa frame terbukti → katalog baseline netral-keluarga
  → 74/01 → 71/20 → 00/00
  → frame valid? service 0x7F?
  → parse ketat: count-prefixed pair/status/blink, pasangan, kode OBD ASCII
  → payload tidak dikenali → Unrecognized + hex mentah (bukan OK_EMPTY)
  → HondaDtc / kode mentah
  → OK_CODES / OK_EMPTY / UNRECOGNIZED / NO_RESPONSE

clearDtcs()
  → 60/01 → 74/02 → 04
  → ACK header valid?
  → tunggu 250 ms
  → baca ulang
  → SUCCESS_VERIFIED hanya jika kosong
```

### 4.5 KWP2000 (ISO 14230)

```text
Kwp2000Protocol.connect()
  → KwpKlineLink.prepareSession: 10400 baud, 25 ms low / 25 ms high
  → StartCommunication 0x81
  → positif jika SID respons 0xC1

request(data)
  → KwpFrameCodec.build: [FMT|len] [TGT] [SRC] [data...] [CS]
      FMT 0x80|len; >63 byte memakai byte panjang terpisah
      CS = jumlah semua byte sebelumnya modulo 256
  → tulis (opsional paced), baca sampai timeout
  → buang echo TX, scan frame dengan checksum + alamat valid
  → CommandOutcome.Frame (frame mentah tervalidasi)

readDtcs()      → 0x18 00 FF → positif 0x58, [count, DTC hi/lo, status]*
clearDtcs()     → 0x14 FF FF FF → positif 0x54
testerPresent() → 0x3E → positif 0x7E
identify()      → 0x1A 87 lalu 0x1A 80 → teks ASCII
liveData        → belum diklaim: butuh profil local identifier per merek
```

### 4.6 Panduan MIL, laporan scan, riwayat sensor, ekspor hex

```text
HondaMilBlinkGuide.interpret(code)
  → HondaDtcDatabase.findKnown(code, 0) ?: (code, 1)
  → MilInspectionGuide(judul, gejala, langkah pemeriksaan)
  → kode tak dikenal: dtc = null, isKnown = false (tidak dikarang)

ScanReportCapture.from(engine, vehicle, note)
  → ecuIdentity + connectedModel + dtcReadState + activeDtcs + liveTelemetry
  → ScanReport.toPlainText()           (siap dibagikan)
  → ScanReport.toJson() / fromJson()   (format file riwayat)
  → ScanReportStore(directory)         (satu JSON per laporan, terbaru dulu)

TelemetryHistory.record(LiveTelemetry)
  → hanya sensor VALID yang masuk TelemetryPoint
  → series(sensor) / stats(sensor) / toCsv() untuk dashboard

SnifferExport.hexdump(events)
  → header ringkasan + dump 16 byte/baris (offset, hex, ASCII)
  → SnifferExport.rawHex(events) untuk laporan cepat
```

`core.report` bergantung pada `core.protocol` untuk membaca state engine; penyimpanan menerima `File` dari luar sehingga package ini tidak memakai API Android dan tetap bisa diuji di JVM.

## 5. State dan lifecycle

`CommLifecycle`:

```text
DISCONNECTED
  → ADAPTER_OPEN
  → LINE_READY
  → INITIALIZING
  → IDENTIFYING
  → ECU_READY
  → MONITORING
  → SUSPECTED_LOSS
  → RECOVERY_PROBE
  → DISCONNECTING
```

Catatan:

- `ECU_READY` berarti ada frame valid, belum tentu identitas cocok database.
- `MONITORING` dimulai setelah Live Data berhasil diparse.
- Kegagalan berulang memindahkan sesi ke `SUSPECTED_LOSS`; kegagalan baca tidak boleh disimpulkan sebagai kontak OFF.
- `disconnect()` menaikkan `connectionGeneration`, sehingga koroutine identifikasi lama tidak dapat mempublikasikan hasil.

## 6. Model status yang terlihat pemanggil

| StateFlow | Arti |
|---|---|
| `connectionStep` | Tahap pipeline koneksi (`ConnectionPipelineStep`) |
| `isAdapterOpen` | Port USB terbuka |
| `isConnected` | Sesi adapter aktif |
| `isKlineInitialized` | Ada bukti frame valid |
| `isEcuIdentified` | ID cocok **persis** database |
| `isEcuAlive` | Respons valid terakhir |
| `ignitionState` | `UNKNOWN`, `CHECKING`, `ON_DETECTED`, `LINK_LOST` |
| `connectedModel` | Model atau placeholder belum terverifikasi |
| `ecuIdentity` | Identitas mentah + kanonik + payload |
| `identityResolution` | Hasil pencocokan dan kandidat |
| `identificationError` | Kesalahan decode yang spesifik |
| `liveTelemetry` | Nilai dan status per sensor |
| `liveDataState` | `UNAVAILABLE`, `WAITING_RESPONSE`, `ACTIVE`, `STALE`, `INVALID_PAYLOAD`, `UNSUPPORTED_PROFILE` |
| `activeDtcs` | Daftar DTC hasil bacaan terakhir |
| `dtcReadState` | `NOT_PERFORMED`, `OK_CODES`, `OK_EMPTY`, `NO_RESPONSE`, `UNRECOGNIZED` |
| `commLogs` | Log TX/RX/SYS/ERR maksimum 500 entri |

## 7. Keputusan struktur repository

Base work order menyarankan folder konseptual `core/usb`, `core/kline`, `core/protocol`, dan seterusnya. Repository ini **mempertahankan package asli** `com.proletartech.android.core.comm`, `core.protocol`, `core.ftdi`, dan `core.usb` karena:

1. Pemetaan R8 dan bukti APK memakai nama package tersebut.
2. Memindahkan file berisiko memutus import dan membuat build tidak lagi mencerminkan APK.
3. Base work order mengizinkan mempertahankan struktur asli jika pemindahan berisiko merusak build.

Pemetaan konsep ke package:

| Konsep base | Package aktual |
|---|---|
| `core/usb` | `com.proletartech.android.core.usb` |
| `core/ftdi` | `com.proletartech.android.core.ftdi` |
| `core/serial` | `core.usb` + `core.ftdi` |
| `core/kline` | `core.comm` (wire, frame, echo) + `core.protocol` (packet) |
| `core/protocol` | `com.proletartech.android.core.protocol` |
| `core/ecu` | `com.proletartech.android.data.ecu` |
| `core/diagnostics` | `HondaProtocolEngine` + `core.protocol` |
| `core/dtc` | `HondaDtcDatabase`, `HondaDtc`, `DtcReadResult` |
| `core/live_data` | `LiveDataProfile`, `LiveTelemetry`, `LivePollPolicy` |
| `core/communication` | `core.comm` |

## 8. Batas publikasi

Tidak ada dependensi dari `:core` ke package Application Layer atau Security/Integrity. `EcmDatabase` di repository ini membaca aset langsung tanpa trust gate. Aplikasi yang mengintegrasikan pustaka bertanggung jawab menentukan kebijakan integritasnya sendiri.

Untuk penjelasan pengecualian, lihat [SECURITY_AND_INTEGRITY.md](SECURITY_AND_INTEGRITY.md).

## 9. Keterbatasan arsitektur

- `WireLink`/`EcuProtocol` sudah menjadi seam multi-protokol; Honda PGM-FI dan KWP2000/ISO 14230 sudah diimplementasikan. CAN/ISO-TP/UDS belum ada.
- KWP2000 belum mengklaim Live Data: decoding memerlukan local identifier per merek, diekspos lewat `readDataByLocalIdentifier`.
- Katalog tabel Live Data Honda dan database part number/model Honda bersifat milik pemilik data; bawaan repository hanya baseline/sampel. DTC dan sensor tetap dapat dibaca tanpa identitas model.
- Tidak ada operasi flash/remap.
- Profil family-specific belum lengkap.
- `LegacyHondaProtocolEngine` disertakan sebagai referensi, bukan jalur aktif.
- Semua pengujian berjalan di JVM; perilaku USB nyata bergantung pada driver dan perangkat.
