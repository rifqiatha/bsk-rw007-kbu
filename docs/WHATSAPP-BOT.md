# Integrasi WhatsApp BSK

Integrasi ini menerima perintah teks WhatsApp melalui Cloud API. Rahasia (`ACCESS_TOKEN`, App Secret, dan verify token) hanya boleh disimpan di `/opt/kifayah/.env`, tidak di GitHub atau chat.

## Alur yang aman

Pesan iuran warga hanya membuat setoran berstatus **Sedang Direview**. Bendahara tetap memeriksa bukti dan mutasi sebelum memverifikasi. Pengeluaran hanya dapat dibuat oleh nomor yang terdapat pada `WHATSAPP_ADMIN_PHONES`.

Setiap pesan teks yang diproses meninggalkan jejak aman pada tabel `whatsapp_webhook_events`: nama perintah, waktu, dan hasil `tercatat` atau `ditolak`. Isi chat, token, dan nomor telepon tidak dimasukkan ke log aplikasi.

## Pesan singkat untuk pengelola

Pengelola cukup mengirim chat pribadi ke bot dari nomor yang tercantum pada
`WHATSAPP_ADMIN_PHONES`. Bot mengambil tanggal dan bulan dari waktu server,
menentukan kategori pengeluaran secara wajar, lalu setiap catatan tetap dapat
**diedit atau dihapus** di **Data Keuangan BSK** bila ada salah ketik.

```text
Krisna Wibowo 5000
Krisna Wibowo 10000 untuk 2 bulan
200000 untuk pembelian kain kafan 1 roll
```

Pesan pertama membuat iuran untuk warga bernama tepat `Krisna Wibowo`, dengan
status **Sedang Direview**. Pesan kedua membagi Rp10.000 secara rata menjadi
dua setoran: **bulan server saat pesan diterima** dan **bulan berikutnya**,
dengan nominal masing-masing Rp5.000. Jika salah satu periode sudah tercatat,
bot **melewati periode tersebut** dan tetap membuat semua periode lain yang
masih kosong untuk verifikasi. Balasan bot menyebutkan periode yang dibuat dan
periode yang dilewati. Jika semua periodenya sudah ada, tidak ada catatan baru.
Bot tetap menolak nominal yang tidak habis dibagi jumlah bulan. Pesan ketiga membuat pengeluaran pada tanggal hari itu
dengan kategori **Pelayanan Kematian** karena terdapat kata `kafan`.

Untuk lebih dari dua periode, gunakan pola yang sama, misalnya `Krisna Wibowo
15000 untuk 3 bulan`. Batasnya 2–12 bulan. Jika maksudnya hanya satu bulan,
jangan menambahkan kata `untuk ... bulan`; misalnya `Krisna Wibowo 10000`
tetap berarti satu setoran Rp10.000 untuk bulan berjalan.
Pengeluaran selain kata kunci kematian, operasional, listrik, air, administrasi,
ATK, atau konsumsi diberi kategori **Lainnya** agar bendahara dapat memeriksanya.

Jika nama warga ganda atau tidak ditemukan, bot tidak mencatat apa pun dan
meminta pengelola memperbaiki nama atau memilih warga melalui panel Admin.

## Template lengkap (opsional)

Identitas warga diperoleh dari nomor WhatsApp pengirim yang harus sama dengan nomor HP di **Data Kartu Keluarga**. Dengan begitu, satu KK dan data warganya konsisten dengan tombol **Tambah Iuran** di panel.

```text
IURAN#2026-12#2026-12-08#5000#Transfer QRIS
```

Urutan mengikuti form: `IURAN#BULAN_IURAN#TANGGAL_PEMBAYARAN#NOMINAL#CATATAN`.

Contoh pengeluaran mengikuti form **Tambah Catatan** di Data Keuangan BSK:

```text
KELUAR#2026-12-08#200000#Pelayanan Kematian#Pembelian Kain Kafan#1 roll kain kafan
```

Urutan: `KELUAR#TANGGAL#NOMINAL#KATEGORI#JUDUL#CATATAN`. Kategori hanya `Operasional`, `Pelayanan Kematian`, atau `Lainnya`.

Format lengkap tetap didukung untuk kompatibilitas. Karakter `#` tidak boleh dipakai dalam judul maupun catatan.

### Mode satu nomor pengelola

Warga dapat menyampaikan permintaan kepada pengelola terlebih dahulu. Pengelola yang nomornya terdaftar pada `WHATSAPP_ADMIN_PHONES` kemudian meneruskan kalimat berikut ke chat pribadi nomor bot:

```text
Saya atas nama Krisna Wibowo ingin melakukan pembayaran kifayah sebesar Rp 5,000, tolong diproses
```

Bot mencari nama warga aktif secara tepat, mengambil bulan dan tanggal dari waktu server, serta menyimpan setoran sebagai **Sedang Direview**. Nomor HP seluruh warga tidak perlu diisi untuk mode ini. Jika terdapat dua warga dengan nama yang sama, bot menolak pencatatan agar pengelola memilih warga yang tepat melalui panel Admin.

## Pesan dalam grup WhatsApp: keputusan yang aman

Contoh bot grup yang sering beredar umumnya memakai otomasi **WhatsApp Web**
(misalnya Baileys atau whatsapp-web.js) dengan QR login. Itu memang dapat
membaca grup biasa, tetapi bukan Cloud API resmi. Jangan gunakan nomor BSK,
nomor ketua, atau nomor pribadi warga untuk cara tersebut: sesi dapat putus,
protokolnya berubah, dan nomor berisiko dibatasi. Cara itu tidak dipasang pada
CasaOS Kifayah dan tidak layak menjadi jalur pencatatan kas.

Jalur resmi yang dapat dipakai adalah **Meta Groups API**, dengan ketentuan
yang tidak dapat dilewati oleh kode aplikasi ini:

1. Akun bisnis harus memperoleh **Official Business Account (OBA)**.
2. Nomor bisnis harus sudah berada di **Cloud API**, bukan nomor yang aktif di
   aplikasi WhatsApp Business, dan bukan nomor test Meta.
3. Buat grup melalui Groups API; grup lama yang dibuat dari aplikasi WhatsApp
   tidak otomatis dapat dipasang sebagai grup bot. Bagikan tautan undangan
   resmi kepada peserta.
4. Daftarkan webhook `messages`, `group_lifecycle_update`,
   `group_participants_update`, `group_settings_update`, dan
   `group_status_update`, lalu sambungkan aplikasi ke Messaging Account.
5. Setelah Meta mengirim `group_id`, konfigurasi bot dapat ditambahkan dan
   diuji terlebih dahulu pada satu grup kecil.

Groups API resmi dibatasi maksimal **8 peserta** dan memakai harga per pesan.
Karena itu ia tidak memenuhi kebutuhan “gratis tanpa biaya tambahan” untuk
grup RT/RW yang besar. Nomor lokal Indonesia dapat digunakan sebagai nomor
bisnis Cloud API setelah onboarding Meta, tetapi tetap memerlukan SIM/layanan
operator dan persetujuan Meta; tidak ada cara yang aman untuk menjamin bebas
biaya atau bebas masa uji selamanya.

Untuk kondisi BSK saat ini, gunakan chat pribadi nomor bot dan minta pengelola
bernomor resmi meneruskan pencatatan. Integrasi grup sengaja belum diaktifkan
sampai OBA dan nomor Cloud API produksi tersedia, supaya pesan grup tidak
diam-diam gagal atau mencatat keuangan tanpa jejak yang dapat diverifikasi.

## Konfigurasi Meta dan CasaOS

1. Buat aplikasi Meta, tambahkan produk **WhatsApp**, dan gunakan nomor Business khusus bot.
2. Atur callback: `https://www.bsk-rw007-kbu.site/api/integrations/whatsapp/webhook`.
3. Masukkan verify token yang sama dengan `WHATSAPP_VERIFY_TOKEN`, lalu subscribe hanya field `messages`.
4. Isi `/opt/kifayah/.env`:

```text
WHATSAPP_VERIFY_TOKEN=<token-acak-minimal-32-karakter>
WHATSAPP_APP_SECRET=<app-secret-meta>
WHATSAPP_ACCESS_TOKEN=<token-sistem-meta>
WHATSAPP_PHONE_NUMBER_ID=<id-nomor-meta>
WHATSAPP_ADMIN_PHONES=62812xxxxxxx,62813xxxxxxx
WHATSAPP_GRAPH_API_VERSION=v27.0
```

5. Setelah rilis baru, perbarui container:

```bash
cd /opt/kifayah
git pull origin main
KIFAYAH_DIR=/opt/kifayah docker compose -f deploy/docker-compose.yml --env-file .env up -d --force-recreate
```

6. Pantau hasil pemrosesan dengan:

```bash
docker compose -f deploy/docker-compose.yml --env-file .env logs -f --tail=100
```

Contoh log yang berhasil: `WhatsApp KELUAR tercatat (...)`. Bila tertulis `ditolak`, perbaiki format pesan, nomor HP warga, atau daftar `WHATSAPP_ADMIN_PHONES` sesuai pesan balasan bot.
