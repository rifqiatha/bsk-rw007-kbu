# Integrasi WhatsApp BSK

Dokumen ini adalah prosedur aman untuk menghubungkan WhatsApp Business Cloud API. Jangan pernah mengirim token, App Secret, atau QRIS ke grup WhatsApp atau GitHub.

## Batasan penting

WhatsApp **tidak dapat membuktikan** bahwa transfer QRIS/bank benar-benar berhasil. Pesan warga hanya boleh menjadi *pengajuan setoran* (`Sedang Direview`), lalu bendahara memverifikasi bukti dan mutasi rekening di panel Admin. Setelah diverifikasi, pemasukan iuran otomatis masuk ke Data Keuangan BSK. Pengeluaran dari admin dapat dicatat otomatis hanya dari nomor admin yang didaftarkan secara khusus.

## Template pesan

Warga mengirim dari nomor yang sama dengan nomor HP pada data warga iuran:

```text
IURAN#2026-12#5000#2026-12-08
```

Format: `IURAN#YYYY-MM#NOMINAL#YYYY-MM-DD`. Bot membalas bahwa setoran tercatat untuk ditinjau. Satu KK hanya boleh satu setoran per periode.

Admin terdaftar memakai:

```text
KELUAR#2026-12-08#200000#Pelayanan Kematian#Pembelian kain kafan
```

Format: `KELUAR#YYYY-MM-DD#NOMINAL#KATEGORI#CATATAN`. Kategori harus salah satu dari `Operasional`, `Pelayanan Kematian`, atau `Lainnya`.

Untuk donasi yang bukan iuran, gunakan catatan keuangan manual dari panel Admin. Jangan menyamakan donasi sukarela dengan iuran warga.

## Langkah Meta WhatsApp Cloud API

1. Buat aplikasi di [Meta for Developers](https://developers.facebook.com/) lalu tambahkan produk **WhatsApp**.
2. Gunakan nomor WhatsApp Business khusus bot, bukan nomor pribadi pengurus.
3. Catat `Phone number ID`, token akses permanen/System User token, dan App Secret. Batasi akses token hanya untuk aplikasi ini.
4. Siapkan URL HTTPS publik untuk webhook: `https://www.bsk-rw007-kbu.site/api/integrations/whatsapp/webhook` dan buat *verify token* acak minimal 32 karakter. Endpoint ini dipasang saat kredensial Meta tersedia; rilis ini mendokumentasikan kontrak dan aturan keamanannya agar token tidak pernah dimasukkan ke Git.
5. Di CasaOS, masukkan token sebagai environment variable/secret—bukan ke berkas Git:

```text
WHATSAPP_VERIFY_TOKEN=<token-acak>
WHATSAPP_APP_SECRET=<app-secret-meta>
WHATSAPP_ACCESS_TOKEN=<token-sistem-meta>
WHATSAPP_PHONE_NUMBER_ID=<id-nomor-meta>
WHATSAPP_ADMIN_PHONES=62812xxxxxxx,62813xxxxxxx
```

6. Daftarkan URL webhook dan `WHATSAPP_VERIFY_TOKEN` pada halaman Configuration WhatsApp Cloud API, lalu subscribe field `messages`.
7. Pastikan nomor HP warga di menu **Data Kartu Keluarga** memakai format internasional, misalnya `62812xxxxxxx`. Daftarkan nomor admin hanya pada `WHATSAPP_ADMIN_PHONES`.
8. Uji dahulu pada nomor test Meta. Coba template `IURAN`, pastikan hanya menjadi *Sedang Direview*, lalu verifikasi melalui menu iuran. Coba template `KELUAR` dari nomor admin dan periksa Data Keuangan BSK.

## Keamanan operasional

- Jangan membuat setoran menjadi terverifikasi hanya berdasarkan chat.
- Cocokkan mutasi rekening/QRIS dan bukti sebelum verifikasi.
- Ganti token segera bila pernah terkirim atau terlihat orang lain.
- Batasi nomor admin dan simpan log webhook untuk audit.
- Gunakan satu nomor bot khusus supaya perintah pengeluaran tidak bercampur dengan chat pribadi.

> Implementasi webhook memerlukan kredensial Meta di atas. Setelah nilai tersebut tersedia, konfigurasi dapat dipasang di CasaOS tanpa mengubah kode atau mengekspos rahasia ke GitHub.
