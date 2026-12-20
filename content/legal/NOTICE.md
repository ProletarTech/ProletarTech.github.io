# NOTICE

## 1. Kepemilikan dan izin

Materi orisinal yang dibuat untuk proyek ProletarTech—termasuk source, dokumentasi, nama, dan identitas produk—dimiliki oleh ProletarTech. Komponen, merek, referensi, dan kontribusi pihak lain tetap menjadi milik pemegang hak masing-masing; daftar lisensi dependency ada di `LICENSE-DEPENDENCIES.md` dan `THIRD_PARTY_NOTICES.md`.

Logo ProletarTech yang diberikan pemilik proyek disimpan di `branding/proletartech-logo.png` dan digunakan sebagai identitas visual pada aplikasi web dan desktop.

Izin penggunaan materi orisinal ProletarTech:

- melihat dan mempelajari source;
- menganalisis arsitektur dan implementasi;
- membantu menemukan dan memperbaiki bug;
- mengembangkan fitur sesuai persetujuan ProletarTech.

Ketentuan yang berlaku:

1. Jangan mengklaim kepemilikan atas materi pihak ketiga atau kontribusi yang bukan milik ProletarTech.
2. Penjualan atau distribusi komersial materi orisinal ProletarTech memerlukan izin tertulis ProletarTech.
3. Distribusi modifikasi materi orisinal ProletarTech memerlukan izin tertulis ProletarTech.
4. Penggunaan dan kontribusi harus mengikuti persetujuan ProletarTech.
5. Repository ini **bukan** proyek Open Source berlisensi OSI. Jangan memberi label "OSI approved", "open source", atau lisensi OSI pada repository ini.

File lisensi dependency mencatat lisensi pihak ketiga; ketentuan ProletarTech tidak menggantikan atau mengubah lisensi tersebut.

## 2. Materi yang tidak disertakan

Repository ini sengaja tidak menyertakan:

- database ECM lengkap;
- profil, MAP, atau firmware pihak ketiga dan materi sejenis;
- firmware ECU pihak ketiga;
- source Application Layer dan Security/Integrity;
- keystore, private key, sertifikat signing, token, atau kredensial;
- data pribadi pengguna atau data kendaraan yang dapat diidentifikasi.

`core/src/main/assets/ecm_database.json` hanya berisi tiga record sintetis untuk demonstrasi. Tidak ada identitas kendaraan nyata, offset ROM, atau batas RPM yang diklaim.

## 3. Status bukti

Source dan dokumentasi memakai label status:

- `ORIGINAL` — source orisinal ProletarTech, tidak diubah.
- `DECOMPILED` — hasil dekompilasi, bukan source asli.
- `RECONSTRUCTED` — ditulis ulang berdasarkan bukti bytecode, resource, perilaku, atau referensi.
- `REFERENCE` — dokumentasi/contoh penjelas.
- `UNVERIFIED` — belum dapat dipastikan.

Keberadaan sebuah kelas di APK dan pemetaan R8 membuktikan kelas itu ada pada build tersebut. Hal itu **tidak** membuktikan bahwa perilaku komunikasi telah diuji pada ECU fisik.

## 4. Merek dan referensi

Honda, PGM-FI, Keihin, Shindengen, Denso, FTDI, CH340, CP210x, Prolific, Android, Gradle, Kotlin, dan nama produk lain adalah merek atau nama dagang pemiliknya masing-masing. Penyebutan nama tersebut bersifat teknis dan tidak menyatakan afiliasi, dukungan, atau lisensi.

Sebagian konstanta hasil analisis pernah dibandingkan dengan referensi pihak ketiga. Konstanta Live Data yang hak penggunaannya belum jelas telah ditarik dari repository ini; katalog bawaan `:core` kosong. Tidak ada kode, firmware, atau data pihak ketiga yang disertakan selain dependency berlisensi yang dicantumkan. Bagian yang masih berasal dari referensi ditandai `RECONSTRUCTED` atau `REFERENCE`.

## 5. Keamanan

Jangan memasukkan keystore, password, token, API key, atau kredensial ke repository, issue, test, contoh, log, atau commit. Jangan mengunggah APK atau materi analisis ke layanan eksternal.

Jika menemukan materi yang berpotensi melanggar hak pihak ketiga atau membocorkan rahasia, laporkan kepada ProletarTech dan jangan mempublikasikannya.

## 6. Persetujuan

Publikasi repository, pembuatan ZIP final, dan unggahan ke GitHub mengikuti persetujuan ProletarTech. Dokumen ini tidak memberi lisensi tambahan atas materi ProletarTech maupun pihak ketiga.
