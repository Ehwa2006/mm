#!/usr/bin/env python3
"""Membungkus isi halaman di src/pages dengan tata letak bersama dan menulis situs statis ke docs/.

Untuk menambah halaman: buat src/pages/<slug>.html, tambahkan satu baris di PAGES,
dan (jika ada) sumber resminya di SOURCES.
"""
import html
import json
import os
import re
import hashlib
import shutil
import subprocess
from datetime import date

ROOT = os.path.dirname(os.path.abspath(__file__))
# site.json: domain, ID penayang AdSense (ca-pub-...), kode verifikasi Search Console.
with open(os.path.join(ROOT, "site.json"), encoding="utf-8") as _f:
    CONFIG = json.load(_f)
SITE_URL = (f"https://{CONFIG['custom_domain']}/" if CONFIG.get("custom_domain")
            else CONFIG["site_url"])
SITE_NAME = "Hitung Gaji Korea"
ADSENSE_CLIENT = CONFIG.get("adsense_client", "")
REPO_URL = "https://github.com/Ehwa2006/mm"

# Kelompok halaman: dipakai untuk breadcrumb, footer, dan "halaman terkait".
GROUPS = {"kalkulator": "Kalkulator", "panduan": "Panduan", "situs": "Situs"}

# (slug, kelompok, nama menu, <title>, meta description)
PAGES = [
    ("", "situs", "Beranda", f"{SITE_NAME} - Kalkulator Gaji TKI/EPS di Korea 2027",
     "Kalkulator gratis untuk pekerja Indonesia di Korea Selatan: gaji bersih dengan lembur, pesangon (퇴직금), dan pengembalian pensiun (반환일시금). Standar 2027."),
    ("kalkulator-gaji", "kalkulator", "Gaji Bersih", "Kalkulator Gaji Korea 2027 - Gaji Bersih + Lembur untuk TKI EPS",
     "Hitung gaji bersih di Korea 2027 dari upah per jam, lembur, jam malam, dan kerja hari libur. Potongan pensiun, asuransi, pajak, dan asrama. Konversi ke Rupiah."),
    ("pesangon", "kalkulator", "Pesangon", "Kalkulator Pesangon Korea (퇴직금) & Asuransi Kepulangan TKI",
     "Hitung perkiraan pesangon (퇴직금) di Korea dan berapa yang dibayar asuransi kepulangan (출국만기보험) serta selisih dari majikan."),
    ("pengembalian-pensiun", "kalkulator", "Pengembalian Pensiun", "Kalkulator Pengembalian Pensiun Korea (반환일시금) untuk TKI",
     "Perkirakan uang pensiun nasional Korea (국민연금) yang bisa diklaim kembali saat pulang ke Indonesia, termasuk iuran majikan dan bunga."),
    ("gaji-2027", "kalkulator", "Gaji 2027", "Gaji Pekerja EPS 2027: Berapa Kenaikan Gaji Bersih Dibanding 2026? (Upah Minimum ₩10.700)",
     "Bandingkan gaji kotor dan bersih 2026 dengan 2027: upah minimum ₩10.700, pensiun 5%, perawatan 13,90%. Kenaikan per bulan dalam Won dan Rupiah."),
    ("cek-slip-gaji", "kalkulator", "Cek Slip Gaji", "Cek Slip Gaji Korea: Apakah Lembur, Kerja Malam, dan Hari Libur Sudah Dibayar Benar?",
     "Masukkan angka dari slip gaji (임금명세서). Alat ini menghitung upah lembur, malam, dan hari libur yang seharusnya, lalu menunjukkan kekurangannya."),
    ("catatan-jam-kerja", "kalkulator", "Catatan Jam Kerja", "Catatan Jam Kerja Harian: Hitung Lembur, Kerja Malam, Hari Libur",
     "Catat jam masuk dan pulang setiap hari. Lembur, kerja malam, dan kerja hari libur dihitung otomatis per bulan untuk dicocokkan dengan slip gaji."),
    ("kirim-uang", "kalkulator", "Kirim Uang", "Kalkulator Kirim Uang dari Korea ke Indonesia: Bandingkan Kurs dan Biaya",
     "Bandingkan kurs dan biaya beberapa aplikasi kiriman uang atau bank. Lihat Rupiah yang benar-benar diterima keluarga dan biaya tersembunyi di kurs."),
    ("kirim-barang", "kalkulator", "Kirim Barang", "Kirim Barang dari Korea ke Indonesia: Batas Bebas Bea untuk PMI (USD 500, 3 Kali Setahun)",
     "Cek apakah kiriman barang ke Indonesia masih bebas bea: batas FOB USD 500 per kiriman, 3 kali setahun untuk PMI terdaftar, dan bea atas kelebihannya."),
    ("tanggal-penting", "kalkulator", "Tanggal Penting", "Kalkulator Tanggal Penting Pekerja EPS: ARC, Asuransi, Perpanjangan, Pensiun",
     "Hitung semua batas waktu pekerja E-9 dari tanggal tiba dan kontrak: ARC 90 hari, asuransi, perpanjangan kerja, 4 tahun 10 bulan, klaim pensiun. Simpan ke kalender."),
    ("biaya-hidup", "kalkulator", "Biaya Hidup", "Biaya Hidup di Korea untuk Pekerja EPS 2027: Kalkulator Anggaran Bulanan",
     "Kalkulator biaya hidup pekerja EPS di Korea: makan, pulsa, transportasi, dan kiriman uang. Bandingkan dengan rata-rata pekerja E-9 yang mengirim 56,5% penghasilan."),
    ("kalkulator-tabungan", "kalkulator", "Tabungan", "Kalkulator Tabungan Kerja di Korea: Berapa Uang yang Dibawa Pulang?",
     "Hitung perkiraan tabungan selama kerja di Korea 1 tahun, 3 tahun, atau 4 tahun 10 bulan, termasuk pesangon dan pengembalian pensiun, dalam Won dan Rupiah."),
    ("kalkulator-shift", "kalkulator", "Kerja Shift", "Kalkulator Gaji Kerja Shift Korea (2 Shift / 3 Shift): Lembur dan Jam Malam",
     "Hitung jam lembur, jam malam (22.00–06.00), dan gaji kotor per bulan untuk kerja shift siang-malam di pabrik Korea. Contoh shift 20.00–08.00."),
    ("upah-normal", "kalkulator", "Upah Normal & Bonus", "Kalkulator Upah Normal Korea (통상임금): Bonus Rutin dan Upah Lembur Sejak Putusan 2024",
     "Sejak putusan Mahkamah Agung Korea Desember 2024, bonus rutin termasuk upah normal sehingga upah lembur naik. Hitung upah normal per jam dan selisih lembur Anda."),
    ("uang-libur-mingguan", "kalkulator", "Uang Libur Mingguan", "Kalkulator Uang Libur Mingguan Korea (주휴수당) 2027",
     "Hitung uang libur mingguan (주휴수당) di Korea: syarat 15 jam per minggu, rumus, dan contoh dengan upah minimum 2027."),
    ("cuti-tahunan", "kalkulator", "Cuti Tahunan", "Kalkulator Cuti Tahunan Korea (연차) dan Uang Pengganti Cuti",
     "Hitung jumlah hari cuti tahunan berbayar di Korea (maksimal 25 hari) dan uang pengganti cuti yang tidak terpakai (연차수당)."),
    ("libur-nasional", "kalkulator", "Libur Nasional", "Libur Nasional Korea 2027 dan Kalkulator Upah Kerja di Hari Libur (Seollal, Chuseok)",
     "Kalender 24 hari libur nasional Korea 2027 (termasuk libur pengganti) yang bisa disimpan ke ponsel, dan hitung upah jika tetap bekerja di hari libur."),
    ("ramadan-di-korea", "kalkulator", "Ramadan & Lebaran", "Ramadan dan Lebaran 2027 di Korea: Jadwal Imsak dan Buka Puasa, Hak Cuti, Masjid",
     "Jadwal imsak dan buka puasa Ramadan 2027 untuk 30 kota di Korea (kriteria Kemenag), cara meminta cuti Lebaran, tips kerja sambil puasa, dan cek makanan halal."),
    ("tunjangan-pengangguran", "kalkulator", "Tunjangan Pengangguran", "Kalkulator Tunjangan Pengangguran Korea (실업급여) untuk Pekerja E-9 2027",
     "Hitung tunjangan pengangguran (구직급여) di Korea: maksimal ₩68.100 per hari, 120–270 hari. Syarat khusus pekerja E-9 dan cara mendaftar."),
    ("potongan-asrama", "kalkulator", "Potongan Asrama", "Batas Potongan Asrama dan Makan Pekerja Asing di Korea (숙식비 공제) - Kalkulator",
     "Majikan hanya boleh memotong biaya asrama dan makan 8–20% dari upah normal. Cek apakah potongan di slip gaji Anda melebihi batas."),
    ("asrama-pekerja", "panduan", "Asrama Pekerja", "Asrama Pekerja EPS di Korea: Standar Minimal, Hak, dan Cara Melapor Asrama Tidak Layak",
     "Standar asrama majikan menurut hukum Korea: 2,5 m² per orang, pemanas, toilet, alat kebakaran, larangan asrama di rumah kaca, dan cara melapor."),
    ("kontrak-kerja", "panduan", "Kontrak Kerja", "Cara Membaca Kontrak Kerja Standar EPS (표준근로계약서): Poin yang Wajib Dicek",
     "Arti setiap bagian kontrak kerja EPS: masa kontrak, masa percobaan dan upah 90%, jam kerja, hari libur, asrama, dan langkah jika kenyataan berbeda."),
    ("dokumen-kerja", "panduan", "Dokumen Kerja", "Dokumen Kerja yang Wajib Disimpan Pekerja EPS: Surat Keterangan Kerja, Bukti Penghasilan, Slip Gaji",
     "Surat keterangan kerja (사용증명서) bisa diminta sampai 3 tahun setelah berhenti. Daftar dokumen untuk visa E-7-4, kembali ke Korea, dan klaim hak, plus cara mendapatkannya."),
    ("slip-gaji", "panduan", "Membaca Slip Gaji", "Cara Membaca Slip Gaji Korea (임금명세서) untuk Pekerja Indonesia",
     "Arti setiap baris di slip gaji Korea: gaji pokok, lembur, uang libur, potongan asuransi dan pajak. Daftar hal yang harus dicek setiap bulan."),
    ("batas-jam-kerja", "panduan", "Batas Jam Kerja", "Batas Jam Kerja Korea 52 Jam per Minggu (주 52시간): Aturan dan Cek Jam Anda",
     "Jam kerja di Korea maksimal 40 jam + 12 jam lembur per minggu untuk tempat kerja 5 pekerja atau lebih, berlaku penuh sejak 2025. Cek jam kerja Anda."),
    ("pajak-akhir-tahun", "kalkulator", "Pajak Akhir Tahun", "Penyesuaian Pajak Akhir Tahun Korea (연말정산) untuk Pekerja Indonesia: Hemat dengan Tanggungan Keluarga",
     "Jadwal 연말정산, dokumen tanggungan keluarga di Indonesia (Kartu Keluarga), dan kalkulator berapa pajak yang dihemat jika menambah tanggungan."),
    ("pajak-berhenti-kerja", "panduan", "Pajak Saat Berhenti", "Pajak Saat Berhenti Kerja atau Pulang dari Korea: Pengembalian Pajak (중도퇴사 연말정산)",
     "Cara perhitungan ulang pajak saat berhenti kerja di tengah tahun, pengembalian pajak bersama gaji terakhir, tanggungan keluarga di Indonesia, dan batas 5 tahun."),
    ("kerja-pertanian", "panduan", "Pertanian & Peternakan", "Kerja di Pertanian, Peternakan, Perikanan Korea: Jam Kerja dan Lembur (근로기준법 63조)",
     "Aturan khusus pasal 63 untuk pekerja E-9 di pertanian, peternakan, dan perikanan Korea: lembur dan hari libur tergantung kontrak, upah minimum tetap wajib."),
    ("kerja-musim-panas", "panduan", "Musim Panas", "Bekerja di Musim Panas Korea: Istirahat Wajib 20 Menit Saat 33°C (폭염)",
     "Aturan istirahat wajib saat panas ekstrem di Korea sejak Juli 2025 (20 menit setiap 2 jam pada suhu terasa 33°C), gejala penyakit panas, dan hak pekerja asing."),
    ("hentikan-kerja-bahaya", "panduan", "Hak Hentikan Kerja", "Hak Menghentikan Pekerjaan Saat Bahaya (작업중지권): Banjir, Topan, dan Kecelakaan",
     "Pekerja E-9 boleh menghentikan kerja dan menyingkir saat ada bahaya mendesak. Aturan baru April 2027, langkah yang harus diambil, dan tunjangan 70% upah."),
    ("kerja-musim-dingin", "panduan", "Musim Dingin", "Bekerja di Musim Dingin Korea: Keselamatan, Penyakit Akibat Dingin, dan Hak Pekerja (한파)",
     "5 aturan dasar keselamatan musim dingin di Korea, gejala hipotermia dan radang dingin, bahaya pemanas di asrama kontainer, dan hak pekerja asing jika sakit karena dingin."),
    ("sakit", "panduan", "Sakit & Cuti Sakit", "Sakit Saat Bekerja di Korea: Cuti Sakit dan Tunjangan Sakit (상병수당) untuk Pekerja Asing",
     "Apa yang bisa dilakukan pekerja asing di Korea saat sakit bukan karena kerja: cuti tahunan, aturan perusahaan, dan tunjangan sakit percontohan ₩49.540 per hari."),
    ("hamil-melahirkan", "panduan", "Hamil & Melahirkan", "Cuti Melahirkan di Korea untuk Pekerja Asing: 90 Hari, Cuti Suami 20 Hari (출산휴가)",
     "Hak pekerja E-9 saat hamil dan melahirkan di Korea: cuti 90 hari, 60 hari wajib dibayar, larangan PHK, dan cuti 20 hari untuk suami. Kalkulator tanggal cuti."),
    ("perubahan-2027", "panduan", "Perubahan 2027", "Perubahan Aturan Kerja di Korea 2027 untuk Pekerja EPS: Upah, Iuran, Tunjangan, Libur",
     "Perubahan 2027 untuk pekerja E-9 di Korea: upah minimum ₩10.700, iuran pensiun 5%, tunjangan pengangguran, cuti setengah hari, pindah kerja, dan rancangan yang belum berlaku."),
    ("gaji-kerja-korea", "panduan", "Gaji Kerja di Korea", "Gaji Kerja di Korea 2027 untuk Pekerja EPS: Rincian Gaji Bersih per Skenario",
     "Berapa gaji bersih TKI di Korea 2027? Tujuh skenario: tanpa lembur, lembur 40–60 jam, shift malam, pertanian, dan usaha kecil, dalam Won dan Rupiah."),
    ("upah-minimum", "panduan", "Upah Minimum", "Upah Minimum Korea 2026 (₩10.320) dan 2027 (₩10.700): Tabel 2020–2027",
     "Upah minimum Korea 2026 adalah ₩10.320 per jam (₩2.156.880 per bulan) dan naik menjadi ₩10.700 mulai 2027. Tabel 2020–2027 dan konversi ke Rupiah."),
    ("pindah-kerja", "panduan", "Pindah Kerja", "Aturan Pindah Tempat Kerja E-9 di Korea (사업장 변경) 2026",
     "Batas 3 kali pindah kerja, alasan yang diizinkan, batas wilayah, dan batas waktu 1 dan 3 bulan untuk pekerja EPS/E-9 di Korea."),
    ("kekerasan-pelecehan", "panduan", "Kekerasan & Pelecehan", "Kekerasan dan Pelecehan di Tempat Kerja Korea: Cara Melapor dan Pindah Kerja Tanpa Persetujuan",
     "Pekerja E-9 yang mengalami kekerasan, kata kasar berulang, atau pelecehan seksual boleh pindah kerja tanpa izin majikan. Cara melapor dan nomor bantuan bahasa Indonesia."),
    ("penipuan", "panduan", "Penipuan", "Penipuan yang Mengincar Pekerja Asing di Korea: Pinjam Rekening, Nomor Ponsel, Voice Phishing",
     "Jangan pinjamkan rekening atau nomor ponsel: hukumannya sampai 5 tahun penjara. Cek tanda penipuan, cara melapor ke 112, dan cara membekukan transfer di bank."),
    ("paspor-ditahan", "panduan", "Paspor Ditahan", "Paspor, ARC, atau Buku Tabungan Ditahan Majikan? Hak dan Langkah Pekerja EPS",
     "Majikan menahan paspor, ARC, atau kartu ATM Anda? Aturan Korea melarangnya sebagai jaminan. Cara meminta kembali, bukti, dan nomor bantuan."),
    ("gaji-tidak-dibayar", "panduan", "Gaji Tidak Dibayar", "Gaji Tidak Dibayar di Korea (임금체불): Cara Melapor untuk Pekerja Asing",
     "Langkah melapor gaji, lembur, atau pesangon yang tidak dibayar di Korea, bunga 20%, dan bantuan pemerintah sampai ₩10 juta (간이대지급금)."),
    ("kecelakaan-kerja", "panduan", "Kecelakaan Kerja", "Kecelakaan Kerja di Korea (산재): Hak Pekerja Asing dan Cara Klaim",
     "Semua pekerja asing di Korea dilindungi asuransi kecelakaan kerja (산재보험): biaya pengobatan, 70% upah selama tidak bisa kerja, dan cara klaim sendiri."),
    ("asuransi-kesehatan", "panduan", "Asuransi Kesehatan", "Asuransi Kesehatan Korea (건강보험) untuk Pekerja E-9 2026",
     "Potongan asuransi kesehatan Korea 2026 (3,595%), manfaat, dan pengembalian premi saat pindah kerja atau pulang ke Indonesia."),
    ("kesehatan-gratis", "panduan", "Kesehatan Gratis", "Pemeriksaan Kesehatan Gratis dan Bantuan Biaya Berobat untuk Pekerja EPS di Korea",
     "Pemeriksaan kesehatan tahunan gratis dari NHIS, pemeriksaan khusus kerja malam, bantuan biaya rawat inap bagi yang tanpa asuransi, dan klinik gratis."),
    ("asuransi-khusus-eps", "panduan", "4 Asuransi EPS", "4 Asuransi Khusus Pekerja EPS di Korea (외국인 전용보험)",
     "Asuransi kepulangan, jaminan upah, biaya pulang, dan kecelakaan untuk pekerja E-9: siapa yang bayar, batas waktu daftar, dan cara klaim saat pulang."),
    ("bpjs-pmi", "panduan", "BPJS untuk PMI", "BPJS Ketenagakerjaan untuk Pekerja Migran di Korea: Iuran, Manfaat, dan Cara Klaim",
     "BPJS Ketenagakerjaan untuk PMI di Korea: iuran JKK dan JKM Rp370.000 per 24 bulan, manfaat aturan 2023, hubungan dengan asuransi Korea, dan cara klaim."),
    ("pulang-sementara", "panduan", "Pulang Sementara", "Pulang Sementara ke Indonesia Saat Kontrak EPS: Cuti, Izin Masuk Kembali, HP dan Bea Cukai",
     "Pulang kampung saat masih kontrak di Korea: hitung hari cuti, batas kembali tanpa re-entry permit, aturan HP dan uang tunai, dan cara agar tidak dianggap kabur."),
    ("persiapan-pulang", "panduan", "Checklist Pulang", "Checklist Sebelum Pulang dari Korea: Pesangon, Pensiun, Asuransi, Pajak, ARC",
     "Checklist interaktif untuk pekerja EPS sebelum pulang ke Indonesia: pesangon, pengembalian pensiun, asuransi kepulangan, pajak, rekening, ponsel, dan ARC."),
    ("pekerja-setia", "panduan", "Pekerja Setia", "Program Pekerja Setia E-9: Kembali ke Korea Setelah 1 Bulan (성실근로자 재입국)",
     "Syarat dan langkah program pekerja setia (성실근로자) untuk kembali bekerja di Korea tanpa EPS-TOPIK, total sampai 9 tahun 8 bulan."),
    ("kembali-ke-korea", "panduan", "Kembali ke Korea", "Kembali Bekerja di Korea Setelah Pulang: Pekerja Setia, Ujian Khusus, atau EPS-TOPIK",
     "Kapan paling cepat bisa bekerja lagi di Korea setelah pulang? Hitung tanggalnya: 1 bulan lewat pekerja setia, 6 bulan lewat ujian khusus atau EPS-TOPIK."),
    ("alur-eps", "panduan", "Alur EPS", "Alur Kerja ke Korea Lewat EPS: EPS-TOPIK Sampai Mulai Bekerja",
     "Tahapan program EPS G to G ke Korea: ujian EPS-TOPIK, tes keterampilan, job roster, kontrak, visa, pendidikan, dan hal yang perlu diurus setelah tiba."),
    ("kartu-arc", "panduan", "Kartu ARC", "Kartu Registrasi Orang Asing Korea (ARC): Registrasi, Pindah Alamat, Kartu Hilang",
     "Batas waktu registrasi orang asing di Korea (90 hari), lapor pindah alamat (15 hari), dan ganti kartu ARC hilang (14 hari, ₩35.000)."),
    ("perpanjangan-kerja", "panduan", "Perpanjangan Kerja", "Perpanjangan Masa Kerja E-9 di Korea: 3 Tahun Menjadi 4 Tahun 10 Bulan (재고용)",
     "Cara memperpanjang masa kerja pekerja E-9 sampai 1 tahun 10 bulan: pengajuan majikan 60–7 hari sebelum habis dan perpanjangan izin tinggal."),
    ("visa-e-7-4", "panduan", "Visa E-7-4", "Visa E-7-4 untuk Pekerja EPS: Syarat 2026 Pindah dari E-9 ke Pekerja Terampil",
     "Syarat pindah dari E-9 ke visa E-7-4 tahun 2026: 4 tahun tinggal, rekomendasi majikan, gaji ₩26 juta, skor 200 poin, dan undangan keluarga."),
    ("rekening-bank", "panduan", "Rekening Bank", "Cara Buka Rekening Bank di Korea untuk Pekerja Asing: Dokumen dan Batas Transfer",
     "Dokumen untuk membuka rekening bank di Korea (ARC, paspor, bukti kerja), batas transaksi rekening baru (한도제한계좌), cara menaikkannya, dan bahaya meminjamkan rekening."),
    ("sim-korea", "panduan", "SIM Korea", "Menukar SIM Indonesia ke SIM Korea: Dokumen, Biaya, dan Tes (외국면허 교환)",
     "Cara menukar SIM Indonesia menjadi SIM Korea: apostille, dokumen, biaya, tes kesehatan dan tes tertulis (tidak ada bahasa Indonesia), dan kelas SIM yang didapat."),
    ("ponsel-korea", "panduan", "Nomor Ponsel", "Membuat Nomor Ponsel di Korea untuk Pekerja Asing: Prabayar, 알뜰폰, dan Dokumen",
     "Cara membuat nomor ponsel Korea untuk pekerja E-9: prabayar dengan paspor, paket hemat 알뜰폰, dokumen ARC dan rekening, serta bahaya meminjamkan nama."),
    ("belanja-online", "panduan", "Belanja Online", "Belanja Online dan Paket di Korea untuk Pekerja Asing: Toko Online, AliExpress, Kode Bea Cukai 2026",
     "Cara belanja online di Korea dengan nomor sendiri, kirim paket murah lewat minimarket, batas bebas bea USD 150, dan kode bea cukai pribadi yang wajib diperpanjang mulai 2026."),
    ("aplikasi-penting", "panduan", "Aplikasi Penting", "Aplikasi Penting untuk Pekerja Indonesia di Korea: Chat, Penerjemah, Peta, Taksi",
     "Aplikasi yang wajib dipunya pekerja asing di Korea: KakaoTalk, Papago, Naver Map, Kakao T, HiKorea, dan tips menghindari penipuan."),
    ("kamus-istilah", "panduan", "Kamus Istilah", "Kamus Istilah Gaji dan Kerja di Korea: 62 Kata Penting di Slip Gaji, Kontrak, dan Dokumen",
     "Arti 62 istilah Korea di slip gaji, kontrak, asuransi, pajak, dan visa: 통상임금, 주휴수당, 퇴직금, 연말정산, dan lainnya, dengan cara baca dan suara."),
    ("bahasa-korea-kerja", "panduan", "Bahasa Korea Kerja", "Bahasa Korea untuk Kerja di Pabrik dan Pertanian: 92 Frasa Penting dengan Suara",
     "92 frasa bahasa Korea untuk kerja EPS: salam, perintah kerja, keselamatan, lembur dan gaji, sakit. Lengkap dengan cara baca, arti, suara, dan latihan."),
    ("nomor-penting", "panduan", "Nomor Penting", "Nomor Telepon Penting untuk Pekerja Indonesia di Korea (Bahasa Indonesia)",
     "Nomor darurat dan layanan bantuan di Korea yang melayani bahasa Indonesia: 1577-0071, 1345, serta 1350, 1355, dan nomor kecelakaan kerja."),
    ("tentang", "situs", "Tentang", f"Tentang {SITE_NAME}",
     f"Tentang {SITE_NAME}: kalkulator gratis dalam bahasa Indonesia untuk pekerja di Korea Selatan, sumber data, dan cara kami memperbarui informasi."),
    ("kontak", "situs", "Kontak", f"Kontak - {SITE_NAME}",
     f"Cara menghubungi {SITE_NAME} untuk melaporkan kesalahan data atau mengusulkan kalkulator baru."),
    ("syarat-ketentuan", "situs", "Syarat & Disclaimer", f"Syarat Penggunaan dan Disclaimer - {SITE_NAME}",
     f"Syarat penggunaan dan batasan tanggung jawab {SITE_NAME}. Hasil kalkulator adalah perkiraan, bukan nasihat hukum atau pajak."),
    ("kebijakan-privasi", "situs", "Kebijakan Privasi", f"Kebijakan Privasi - {SITE_NAME}",
     f"Kebijakan privasi {SITE_NAME}: data yang tidak kami kumpulkan, cookie, iklan Google AdSense, dan pilihan persetujuan Anda."),
]

# Sumber resmi per halaman: (nama, URL). Ditampilkan di bawah konten.
SOURCES = {
    "kalkulator-gaji": [
        ("Komisi Upah Minimum Korea (최저임금위원회)", "https://www.minimumwage.go.kr/"),
        ("National Health Insurance Service (국민건강보험공단)", "https://www.nhis.or.kr/"),
        ("National Pension Service: batas dasar iuran 2026", "https://www.nps.or.kr/pnsgdnc/newgdnc/getOHAE0001M1.do?menuId=MN24000897&pstId=NE202500000000030479"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법)", "https://www.law.go.kr/법령/근로기준법"),
    ],
    "pesangon": [
        ("Undang-Undang Jaminan Pesangon (근로자퇴직급여 보장법)", "https://www.law.go.kr/법령/근로자퇴직급여보장법"),
        ("Asuransi khusus pekerja asing (찾기쉬운 생활법령정보)", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=3&cciNo=1&cnpClsNo=3"),
        ("찾기쉬운 생활법령정보: masa yang dikecualikan dari upah rata-rata (근로기준법 시행령 2조)", "https://www.easylaw.go.kr/CSA/template/hwp/csm/1694/1-2-1-1/parsed/content.view.html"),
        ("Mahkamah Konstitusi Korea 2014헌마367: asuransi kepulangan dibayar setelah keluar Korea", "https://www.law.go.kr/detcInfoP.do?mode=0&detcSeq=49463"),
    ],
    "pengembalian-pensiun": [
        ("National Pension Service: panduan untuk orang asing (PDF)", "https://www.nps.or.kr/html/download/guide_for_foreigners_3.pdf"),
        ("National Pension Service: pengembalian sekaligus (반환일시금)", "https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0079M0.do"),
        ("National Pension Service: Informasi Pensiun Nasional untuk Orang Asing (bahasa Indonesia, PDF)", "https://www.nps.or.kr/html/download/nps_2018guide_indonesia.pdf"),
        ("National Pension Service: panduan pensiun untuk orang asing (bahasa Indonesia)", "https://fund.nps.or.kr:443/html/download/nps_guide_indonesia.pdf"),
    ],
    "tanggal-penting": [
        ("찾기쉬운 생활법령정보: asuransi khusus pekerja asing", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=3&cciNo=1&cnpClsNo=3"),
        ("찾기쉬운 생활법령정보: perpanjangan masa kerja (재고용)", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=3&cciNo=2&cnpClsNo=2"),
        ("찾기쉬운 생활법령정보: registrasi orang asing", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=4&cciNo=1&cnpClsNo=1"),
    ],
    "kalkulator-tabungan": [
        ("National Pension Service: panduan untuk orang asing (PDF)", "https://www.nps.or.kr/html/download/guide_for_foreigners_3.pdf"),
    ],
    "kalkulator-shift": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 50, 53, 56", "https://www.law.go.kr/법령/근로기준법"),
        ("Kementerian Ketenagakerjaan (Kantor Bucheon): panduan pemeriksaan kesehatan khusus kerja malam", "https://www.moel.go.kr/local/bucheon/info/dataroom/view.do?bbs_seq=20230600946"),
    ],
    "upah-normal": [
        ("Shin & Kim: putusan Mahkamah Agung tentang upah normal (Des 2024)", "https://www.shinkim.com/kor/media/newsletter/2648"),
        ("Bae, Kim & Lee: legal update 20 Desember 2024", "https://www.bkl.co.kr/newsLetter/itemUrl.do?itemNo=5872"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 56", "https://www.law.go.kr/법령/근로기준법"),
    ],
    "uang-libur-mingguan": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 55", "https://www.law.go.kr/법령/근로기준법"),
    ],
    "cuti-tahunan": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 60–61", "https://www.law.go.kr/법령/근로기준법"),
        ("Putusan Mahkamah Agung 2021다227100 (14 Okt 2021): hak cuti muncul sehari setelah 1 tahun kerja", "https://www.law.go.kr/판례/(2021다227100)"),
        ("Law Times: cuti setengah hari masuk undang-undang, berlaku 10 Juni 2027", "https://www.lawtimes.co.kr/news/articleView.html?idxno=228955"),
    ],
    "libur-nasional": [
        ("Kementerian Ketenagakerjaan: perluasan libur berbayar hari libur nasional", "https://www.moel.go.kr/policy/policydata/view.do?bbs_seq=20211200972"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 55 dan 56", "https://www.law.go.kr/법령/근로기준법"),
    ],
    "tunjangan-pengangguran": [
        ("Kementerian Ketenagakerjaan: asuransi ketenagakerjaan untuk pekerja E-9/H-2", "https://www.moel.go.kr/local/tongyeong/news/notice/noticeView.do?bbs_seq=20201200983"),
        ("Work24 (고용24)", "https://www.work24.go.kr/"),
        ("Korea.kr: batas atas tunjangan pengangguran 2026 (₩68.100)", "https://www.korea.kr/news/policyNewsView.do?newsId=148956574"),
        ("NewsnNet: upah minimum 2027 ₩10.700, batas bawah tunjangan ikut naik", "https://www.newsnnet.com/news/articleView.html?idxno=31361"),
        ("Asiatop: rancangan pemerintah iuran asuransi ketenagakerjaan 2,0% untuk 2027", "https://asiatop.co.kr/insurance-labor/employment-insurance-rate-2027-increase-plan/"),
    ],
    "potongan-asrama": [
        ("Kementerian Ketenagakerjaan: pedoman potongan asrama dan makan", "https://www.moel.go.kr/info/etc/dataroom/view.do?bbs_seq=20200200797"),
        ("HRD Korea: panduan potongan biaya asrama", "https://hrdc.hrdkorea.or.kr/hrdc/185230"),
    ],
    "gaji-kerja-korea": [
        ("Komisi Upah Minimum Korea (최저임금위원회)", "https://www.minimumwage.go.kr/"),
        ("National Pension Service (국민연금공단)", "https://www.nps.or.kr/"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 6 dan 56", "https://www.law.go.kr/법령/근로기준법"),
    ],
    "catatan-jam-kerja": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 50, 53, 54, 56", "https://www.law.go.kr/법령/근로기준법"),
        ("Peraturan Pelaksanaan 근로기준법 Pasal 27-2 (isi wajib slip gaji) dan Lampiran 1 (tempat kerja <5 pekerja)", "https://www.law.go.kr/법령/근로기준법시행령"),
    ],
    "slip-gaji": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 48", "https://www.law.go.kr/법령/근로기준법"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 48: slip gaji", "https://www.law.go.kr/법령/근로기준법"),
    ],
    "batas-jam-kerja": [
        ("Kementerian Ketenagakerjaan: berakhirnya masa transisi untuk tempat kerja di bawah 30 pekerja", "https://www.moel.go.kr/policy/policydata/view.do?bbs_seq=20241201955"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 50, 53, 54", "https://www.law.go.kr/법령/근로기준법"),
    ],
    "pajak-akhir-tahun": [
        ("Hometax (국세청 홈택스)", "https://www.hometax.go.kr/"),
        ("세정일보: FAQ penyesuaian pajak untuk pekerja asing", "https://www.sejungilbo.com/news/articleView.html?idxno=51407"),
        ("UU Pembatasan Keringanan Pajak (조세특례제한법) Pasal 18-2: tarif tunggal pekerja asing", "https://www.law.go.kr/법령/조세특례제한법"),
        ("UU Dasar Perpajakan (국세기본법) Pasal 45-2: permohonan koreksi (경정청구) 5 tahun", "https://www.law.go.kr/법령/국세기본법"),
    ],
    "pajak-berhenti-kerja": [
        ("Korea Tax: perhitungan pajak untuk pekerja yang berhenti", "https://www.koreatax.org/tax/taxpayers/work/retiree_info_1.html"),
        ("Hometax (국세청 홈택스)", "https://www.hometax.go.kr/"),
    ],
    "kerja-pertanian": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 63", "https://www.law.go.kr/법령/근로기준법"),
        ("Workon: jam kerja pekerja asing di pertanian dan manufaktur", "https://workon.net/guide/docs/%EC%99%B8%EA%B5%AD%EC%9D%B8-%EA%B7%BC%EB%A1%9C%EC%9E%90%EC%9D%98-%EA%B7%BC%EB%A1%9C%EC%8B%9C%EA%B0%84-%EB%B0%8F-%ED%9C%B4%EA%B2%8C-%EB%86%8D%EC%B6%95%EC%82%B0%EC%97%85-%ED%8A%B9%EB%A1%80%EC%99%80/"),
    ],
    "kerja-musim-panas": [
        ("Korea.kr: istirahat wajib 20 menit setiap 2 jam saat panas ekstrem", "https://www.korea.kr/news/policyNewsView.do?newsId=148946031"),
        ("Korea.kr: perlindungan pekerja saat panas", "https://www.korea.kr/news/policyNewsView.do?newsId=148946238"),
    ],
    "kerja-musim-dingin": [
        ("Kementerian Ketenagakerjaan: 5 aturan dasar keselamatan musim dingin", "https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=18592"),
        ("Korea.kr: penyesuaian jam kerja saat peringatan cuaca dingin", "https://www.korea.kr/news/policyNewsView.do?newsId=148954812"),
        ("Korea.kr: cek pencegahan penyakit akibat dingin", "https://www.korea.kr/news/policyNewsView.do?newsId=148954862"),
        ("Badan Meteorologi Korea (기상청): kriteria peringatan cuaca dingin", "https://www.weather.go.kr/w/hazard/coldwave/safety-guide.do"),
    ],
    "sakit": [
        ("Kementerian Kesehatan: program percontohan tunjangan sakit", "https://www.mohw.go.kr/menu.es?mid=a10705020300"),
        ("Kementerian Kesehatan: 4 wilayah percontohan ditambahkan", "https://www.mohw.go.kr/board.es?mid=a10503000000&bid=0027&list_no=1482132&act=view"),
        ("National Health Insurance Service: biaya yang ditanggung pasien (본인부담)", "https://www.nhis.or.kr/static/html/wbma/c/wbmac0103.html"),
        ("BBB Korea: layanan penerjemah telepon gratis 1588-5644", "https://www.bbbkorea.org/"),
    ],
    "hamil-melahirkan": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 23, 70, 74", "https://www.law.go.kr/법령/근로기준법"),
        ("Undang-Undang Kesetaraan Gender dalam Pekerjaan (남녀고용평등법) Pasal 18-2", "https://www.law.go.kr/법령/남녀고용평등과일ㆍ가정양립지원에관한법률"),
        ("Work24 (고용24): permohonan tunjangan", "https://www.work24.go.kr/"),
        ("Kementerian Ketenagakerjaan: batas atas tunjangan cuti melahirkan 2026", "https://www.moel.go.kr/info/lawinfo/instruction/view.do?bbs_seq=20260900589"),
    ],
    "upah-minimum": [
        ("Komisi Upah Minimum Korea (최저임금위원회)", "https://www.minimumwage.go.kr/"),
    ],
    "pindah-kerja": [
        ("Korea.kr: pembatasan wilayah dan sektor untuk pindah kerja", "https://www.korea.kr/news/policyNewsView.do?newsId=148917291"),
        ("찾기쉬운 생활법령정보: perubahan tempat kerja", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=3&cciNo=2&cnpClsNo=1"),
        ("Newsis: rencana memperpendek masa pembatasan pindah kerja menjadi 1,5 tahun (29 Juli 2026)", "https://www.newsis.com/view/NISX20260729_0003728864"),
        ("Kementerian Ketenagakerjaan Korea: kebijakan pekerja asing (EPS)", "https://www.moel.go.kr/policyitrd/policyItrdList.do?searchMclsCdList=E"),
    ],
    "kekerasan-pelecehan": [
        ("Korea.kr: pekerja asing boleh pindah kerja tanpa persetujuan jika diperlakukan tidak adil", "https://www.korea.kr/news/policyNewsView.do?newsId=148891980"),
        ("Korea.kr: pindah kerja tanpa batas jumlah untuk perlakuan tidak adil", "https://www.korea.kr/news/policyNewsView.do?newsId=148893266"),
        ("Danuri Call Center 1577-1366", "https://www.liveinkorea.kr/web/lay1/S1T40C44/contents.do"),
        ("찾기쉬운 생활법령정보: cara menangani perundungan di tempat kerja (근로기준법 76조의3)", "https://www.easylaw.go.kr/CSA/template/hwp/csm/1658/3-3-1-8/parsed/content.view.html"),
    ],
    "gaji-tidak-dibayar": [
        ("Kementerian Ketenagakerjaan: cara menyelesaikan gaji tertunggak", "https://labor.moel.go.kr/minwonSysInfo/wagesolway.do"),
        ("찾기쉬운 생활법령정보: 대지급금", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=1694&ccfNo=3&cciNo=3&cnpClsNo=1"),
        ("Kementerian Ketenagakerjaan Korea: undang-undang pemberantasan tunggakan gaji berulang berlaku 23 Okt 2025", "https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=18467"),
        ("SBS Biz: mulai hari ini tunggakan gaji bisa dituntut ganti rugi 3 kali", "https://biz.sbs.co.kr/amp/article/20000267031"),
        ("Sidae: 도산대지급금 diperluas menjadi 6 bulan dan maks ₩31,5 juta (20 Agustus 2026)", "https://www.sidae.com/article/2026081916342866161"),
    ],
    "kecelakaan-kerja": [
        ("Korea Workers' Compensation & Welfare Service (근로복지공단)", "https://www.comwel.or.kr/"),
        ("Undang-Undang Asuransi Kecelakaan Kerja (산업재해보상보험법) Pasal 112: batas waktu klaim", "https://www.law.go.kr/법령/산업재해보상보험법"),
    ],
    "asuransi-kesehatan": [
        ("National Health Insurance Service (국민건강보험공단)", "https://www.nhis.or.kr/"),
        ("Peraturan Pelaksanaan UU Asuransi Kesehatan Nasional (국민건강보험법 시행령) Lampiran 2: bagian biaya pasien", "https://www.law.go.kr/법령/국민건강보험법시행령"),
    ],
    "asuransi-khusus-eps": [
        ("찾기쉬운 생활법령정보: asuransi khusus pekerja asing", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=3&cciNo=1&cnpClsNo=3"),
        ("EPS: asuransi dan manfaat", "https://www.eps.go.kr/eo/EmployPerSystem.eo?tabGb=06"),
        ("Kementerian Ketenagakerjaan (Kantor Iksan): asuransi biaya pulang dibayar otomatis, asuransi kecelakaan diperpanjang otomatis (Des 2024)", "https://www.moel.go.kr/local/iksan/news/notice/noticeView.do?bbs_seq=20241200896"),
        ("Newspim: ₩30 miliar uang asuransi pekerja asing belum diklaim (Okt 2024)", "https://newspim.com/news/view/20241017000179"),
        ("Mahkamah Konstitusi Korea 2014헌마367: pembayaran asuransi kepulangan setelah keluar Korea (berlaku sejak 29 Juli 2014)", "https://www.law.go.kr/detcInfoP.do?mode=0&detcSeq=49463"),
    ],
    "persiapan-pulang": [
        ("Undang-Undang Imigrasi (출입국관리법) Pasal 37: penyerahan ARC", "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=245973"),
        ("National Pension Service: pengembalian sekaligus", "https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0079M0.do"),
        ("찾기쉬운 생활법령정보: asuransi khusus pekerja asing", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=3&cciNo=1&cnpClsNo=3"),
    ],
    "pekerja-setia": [
        ("Kementerian Ketenagakerjaan: pemendekan masa tunggu masuk kembali", "https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=12802"),
        ("Kementerian Ketenagakerjaan: waktu tunggu masuk kembali dipersingkat menjadi 1 bulan (14 Okt 2020)", "https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=12802"),
    ],
    "alur-eps": [
        ("Employment Permit System (EPS)", "https://www.eps.go.kr/"),
        ("HRD Korea: EPS-TOPIK", "https://epstopik.hrdkorea.or.kr/"),
        ("CNA Indonesia: lowongan G to G Korea, kuota dan syarat (penempatan 2026)", "https://www.cna.id/indonesia/lowongan-kerja-loker-perikanan-manufaktur-korsel-korea-g-g-kuota-syarat-43761"),
    ],
    "kartu-arc": [
        ("찾기쉬운 생활법령정보: registrasi dan laporan perubahan pekerja asing", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=4&cciNo=1&cnpClsNo=1"),
        ("Gov24: laporan pindah alamat orang asing", "https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=12700000026"),
        ("Kementerian Kehakiman Korea: penerbitan ARC versi ponsel (모바일 외국인등록증)", "https://www.moj.go.kr/bbs/immigration/220/591020/artclView.do"),
        ("Situs resmi kartu identitas ponsel Korea", "https://www.mobileid.go.kr/"),
    ],
    "bahasa-korea-kerja": [
        ("EPS-TOPIK (HRD Korea)", "https://eps.hrdkorea.or.kr/"),
        ("Program Integrasi Sosial KIIP (사회통합정보망)", "https://www.socinet.go.kr/"),
        ("Aturan romanisasi bahasa Korea (국립국어원)", "https://www.korean.go.kr/"),
    ],
    "rekening-bank": [
        ("Financial Supervisory Service (금융감독원): informasi konsumen keuangan", "https://www.fss.or.kr/"),
        ("Undang-Undang Transaksi Keuangan Elektronik (전자금융거래법): larangan meminjamkan atau menjual sarana akses rekening", "https://www.law.go.kr/법령/전자금융거래법"),
        ("Komisi Jasa Keuangan Korea (금융위원회): perbaikan rekening dengan batas transaksi, berlaku 2 Mei 2024", "https://www.fsc.go.kr/no010101/82205"),
    ],
    "ponsel-korea": [
        ("Undang-Undang Bisnis Telekomunikasi (전기통신사업법): larangan meminjamkan nama untuk ponsel", "https://www.law.go.kr/법령/전기통신사업법"),
        ("Kementerian Sains dan TIK (과학기술정보통신부)", "https://www.msit.go.kr/"),
    ],
    "aplikasi-penting": [
        ("HiKorea (하이코리아)", "https://www.hikorea.go.kr/"),
        ("EPS (고용허가제)", "https://www.eps.go.kr/"),
        ("Korea Internet & Security Agency (KISA): laporan pesan penipuan 118", "https://www.kisa.or.kr/"),
    ],
    "kesehatan-gratis": [
        ("National Health Insurance Service (국민건강보험공단): pemeriksaan kesehatan", "https://www.nhis.or.kr/"),
        ("Undang-Undang Keselamatan dan Kesehatan Kerja (산업안전보건법) Pasal 130", "https://www.law.go.kr/법령/산업안전보건법"),
        ("Pemerintah Kota Seoul: bantuan biaya berobat pekerja asing (외국인근로자 등 의료지원사업)", "https://news.seoul.go.kr/welfare/archives/255894"),
    ],
    "hentikan-kerja-bahaya": [
        ("Undang-Undang Keselamatan dan Kesehatan Kerja (산업안전보건법) Pasal 52", "https://www.law.go.kr/법령/산업안전보건법"),
        ("Perubahan 산업안전보건법 (diumumkan 27 Okt 2026, berlaku 28 Apr 2027)", "https://www.law.go.kr/LSW/lsRvsDocInfoR.do?lsiSeq=291447"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 46: tunjangan istirahat paksa", "https://www.law.go.kr/법령/근로기준법"),
        ("Kementerian Ketenagakerjaan: pedoman keselamatan hujan lebat dan topan 2026", "https://www.moel.go.kr/local/gyeonggi/news/notice/noticeView.do?bbs_seq=20260700823"),
    ],
    "bpjs-pmi": [
        ("BPJS Ketenagakerjaan: Pekerja Migran Indonesia", "https://www.bpjsketenagakerjaan.go.id/pekerja-migran-indonesia.html"),
        ("BPJS Ketenagakerjaan: bayar tetap sama, manfaat PMI bertambah (Permenaker 4/2023)", "https://www.bpjsketenagakerjaan.go.id/artikel/17569/artikel-bayar-tetap-sama,-pekerja-migran-dapat-manfaat-lebih-banyak.bpjs"),
        ("Buku Saku PMI BPJS Ketenagakerjaan", "https://www.bpjsketenagakerjaan.go.id/assets/uploads/upload_file/Buku_Saku_PMI_20250812_fix.pdf"),
        ("Peraturan Menteri Ketenagakerjaan Nomor 4 Tahun 2023", "https://peraturan.go.id/files/Permenaker+-no-4-tahun-2023.pdf"),
    ],
    "perubahan-2027": [
        ("Komisi Upah Minimum Korea (최저임금위원회)", "https://www.minimumwage.go.kr/"),
        ("Law Times: cuti setengah hari masuk undang-undang, berlaku 10 Juni 2027", "https://www.lawtimes.co.kr/news/articleView.html?idxno=228955"),
        ("Newsis: rencana pelonggaran pindah kerja pekerja asing (29 Juli 2026)", "https://www.newsis.com/view/NISX20260729_0003728864"),
        ("Asiatop: rancangan iuran asuransi ketenagakerjaan 2,0% untuk 2027", "https://asiatop.co.kr/insurance-labor/employment-insurance-rate-2027-increase-plan/"),
        ("NewsnNet: upah minimum 2027 ₩10.700, batas bawah tunjangan pengangguran naik", "https://www.newsnnet.com/news/articleView.html?idxno=31361"),
    ],
    "dokumen-kerja": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 17, 39, 48, 49", "https://www.law.go.kr/법령/근로기준법"),
        ("Peraturan Pelaksanaan 근로기준법 Pasal 19: syarat meminta 사용증명서", "https://www.law.go.kr/법령/근로기준법시행령"),
        ("Gov24 (정부24): bukti penghasilan (소득금액증명)", "https://www.gov.kr/"),
        ("Hometax (홈택스): layanan pajak online", "https://www.hometax.go.kr/"),
        ("4대사회보험 정보연계센터: riwayat kepesertaan asuransi", "https://www.4insure.or.kr/"),
    ],
    "belanja-online": [
        ("Law Times: Bea Cukai Korea umumkan perubahan 2026 (kode bea cukai pribadi berlaku 1 tahun)", "https://www.lawtimes.co.kr/news/articleView.html?idxno=216478"),
        ("iNews24: masa berlaku dan verifikasi kode bea cukai pribadi", "https://www.inews24.com/view/1855696"),
        ("UNI-PASS Bea Cukai Korea: kode bea cukai pribadi", "https://unipass.customs.go.kr/"),
        ("Undang-Undang Perlindungan Konsumen E-Commerce (전자상거래법) Pasal 17", "https://www.law.go.kr/법령/전자상거래등에서의소비자보호에관한법률"),
        ("SBS Biz: persaingan tarif paket minimarket (2026)", "https://biz.sbs.co.kr/amp/article/20000351288"),
    ],
    "penipuan": [
        ("Undang-Undang Transaksi Keuangan Elektronik (전자금융거래법) Pasal 6 dan 49", "https://www.law.go.kr/법령/전자금융거래법"),
        ("찾기쉬운 생활법령정보: penyalahgunaan nama untuk ponsel (전기통신사업법)", "https://www.easylaw.go.kr/CSA/template/hwp/csm/1650/2-2-1-13/parsed/content.view.html"),
        ("Korea.kr: laporan penipuan telepon disatukan ke 112 (2023)", "https://www.korea.kr/news/policyNewsView.do?newsId=148917729"),
        ("Financial Services Commission: sistem tanggap penipuan keuangan", "https://www.fsc.go.kr/no010101/80830"),
    ],
    "pulang-sementara": [
        ("Imigrasi Korea: pembebasan izin masuk kembali diberlakukan lagi mulai 1 April 2022", "https://www.immigration.go.kr/bbs/immigration/47/557557/artclView.do"),
        ("Korea.kr: tidak masuk 5 hari tanpa izin dianggap meninggalkan tempat kerja (이탈)", "https://m.korea.kr/news/actuallyView.do?newsId=148909858"),
        ("Peraturan Menteri Keuangan Nomor 141 Tahun 2023: barang PMI (JDIH Kemenkeu)", "https://jdih.kemenkeu.go.id/download/2ad57359-063b-4014-b932-e94a29d39486/2023pmkeuangan141.pdf"),
        ("Bea Cukai: formulir e-CD (Electronic Customs Declaration)", "https://ecd.beacukai.go.id/"),
        ("Sekretariat Kabinet: bawa uang Rp100 juta masuk/keluar wajib lapor Bea Cukai", "https://setkab.go.id/bawa-uangcek-rp100-juta-masukkeluar-pelabuhanbandara-wajib-lapor-bea-dan-cukai"),
        ("PP Nomor 99 Tahun 2016 tentang pembawaan uang tunai", "https://peraturan.go.id/files/pp99-2016bt.pdf"),
        ("Bea Cukai Korea (관세청): lapor uang lebih dari USD 10.000", "https://www.customs.go.kr/kcs/cm/cntnts/cntntsView.do?cntntsId=829&mi=2842"),
    ],
    "ramadan-di-korea": [
        ("Pojoksatu: PP Muhammadiyah tetapkan 1 Ramadan 1448 H 8 Februari, Lebaran 9 Maret 2027", "https://pojoksatu.id/nasional/pp-muhammadiyah-tetapkan-bulan-ramadan-1448-hijriah-tanggal-8-februari-sementara-lebaran-9-maret-2027"),
        ("Kementerian Sekretariat Negara: SKB 3 Menteri libur nasional dan cuti bersama 2027", "https://setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027"),
        ("NU Online: Kemenag, kriteria waktu Subuh −20 derajat", "https://www.nu.or.id/nasional/kemenag-kriteria-waktu-subuh-20-derajat-benar-secara-fiqih-dan-sains-fDnQZ"),
        ("PrayTimes.org: rumus perhitungan waktu sholat", "http://praytimes.org/wiki/Prayer_Times_Calculation"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 54 dan 60", "https://www.law.go.kr/법령/근로기준법"),
        ("Interpretasi 법제처: majikan hanya boleh menggeser cuti jika ada gangguan sangat besar (Pasal 60 ayat 5)", "https://opinion.lawmaking.go.kr/nl4li/lsItptEmp/445047"),
        ("Wikipedia: Seoul Central Mosque", "https://en.wikipedia.org/wiki/Seoul_Central_Mosque"),
    ],
    "biaya-hidup": [
        ("Kementerian Kehakiman Korea (법무부): hasil Survei Imigran 2025, porsi kiriman uang pekerja E-9 56,5%", "https://www.moj.go.kr/bbs/moj/182/491762/download.do"),
        ("Statistics Korea: 2025 Survey on Immigrants' Living Conditions and Labour Force (PDF)", "https://kostat.go.kr/ansk/file/2025_Survey_Immigrants.pdf"),
        ("NewDaily: Survei Imigran 2026, sebaran gaji pekerja asing (21 Des 2026)", "https://biz.newdaily.co.kr/site/data/html/2026/12/21/2026122150256.html"),
        ("Newsis: harga makan di luar Seoul November 2026 (21 Des 2026)", "https://www.newsis.com/view/NISX20261221_0003917401"),
        ("Pemerintah Kota Seoul: tarif transportasi umum", "https://news.seoul.go.kr/traffic/traffic_price"),
        ("Daum/News: '모두의 카드' mulai 1 Januari 2026 (새해 달라지는 것)", "https://v.daum.net/v/20251231090351403"),
        ("Newsis: batas pengembalian 모두의 카드 diturunkan 50% (16 Apr 2026)", "https://mobile.newsis.com/view/NISX20260416_0003594819"),
    ],
    "kirim-barang": [
        ("Peraturan Menteri Keuangan Nomor 141 Tahun 2023 (JDIH Kemenkeu)", "https://jdih.kemenkeu.go.id/download/2ad57359-063b-4014-b932-e94a29d39486/2023pmkeuangan141.pdf"),
        ("Pajak.go.id: kemudahan impor barang milik PMI", "https://www.pajak.go.id/id/artikel/kemudahan-impor-barang-milik-pmi-wujud-apresiasi-pemerintah"),
        ("Korea Post (우체국): pengiriman internasional", "https://www.epost.go.kr/"),
    ],
    "kembali-ke-korea": [
        ("Undang-Undang Ketenagakerjaan Asing (외국인고용법) Pasal 18-3 dan 18-4", "https://www.law.go.kr/법령/외국인근로자의고용등에관한법률"),
        ("찾기쉬운 생활법령정보: pembatasan kerja kembali 6 bulan", "https://www.easylaw.go.kr/CSA/template/hwp/csm/2042/3-2-3-3/parsed/content.view.html"),
        ("HRD Korea: EPS-TOPIK", "https://epstopik.hrdkorea.or.kr/"),
    ],
    "asrama-pekerja": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 98–100: asrama", "https://www.law.go.kr/법령/근로기준법"),
        ("Peraturan Pelaksanaan 근로기준법: standar asrama", "https://www.law.go.kr/법령/근로기준법시행령"),
        ("Undang-Undang Ketenagakerjaan Asing (외국인고용법) Pasal 22-2: penyediaan asrama", "https://www.law.go.kr/법령/외국인근로자의고용등에관한법률"),
    ],
    "kamus-istilah": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법)", "https://www.law.go.kr/법령/근로기준법"),
        ("Peraturan Pelaksanaan 근로기준법 Pasal 27-2: isi wajib slip gaji", "https://www.law.go.kr/법령/근로기준법시행령"),
        ("Aturan romanisasi bahasa Korea (국립국어원)", "https://www.korean.go.kr/"),
    ],
    "gaji-2027": [
        ("Komisi Upah Minimum Korea (최저임금위원회)", "https://www.minimumwage.go.kr/"),
        ("Taxnet: upah minimum 2027 ₩10.700 per jam, ₩2.236.300 per bulan", "https://www.taxnet.co.kr/contents/taxnetpost/post-detail?id=4905"),
        ("National Pension Service (국민연금공단): iuran 10% mulai 2027", "https://www.nps.or.kr/"),
        ("Kormedi: tarif perawatan jangka panjang 2027 disetujui kabinet (22 Des 2026)", "https://kormedi.com/2929361/"),
    ],
    "cek-slip-gaji": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 48, 49, 56", "https://www.law.go.kr/법령/근로기준법"),
        ("Peraturan Pelaksanaan 근로기준법 Pasal 27-2: isi wajib slip gaji", "https://www.law.go.kr/법령/근로기준법시행령"),
    ],
    "kontrak-kerja": [
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 17, 19, 54", "https://www.law.go.kr/법령/근로기준법"),
        ("Undang-Undang Upah Minimum (최저임금법) Pasal 5", "https://www.law.go.kr/법령/최저임금법"),
        ("Peraturan pelaksanaan UU Ketenagakerjaan Asing: formulir kontrak standar (별지 제6호서식)", "https://www.law.go.kr/법령/외국인근로자의고용등에관한법률시행규칙"),
    ],
    "kirim-uang": [
        ("Bank of Korea: kurs referensi (ECOS)", "https://ecos.bok.or.kr/"),
        ("Financial Supervisory Service: informasi konsumen keuangan (FINE)", "https://fine.fss.or.kr/"),
    ],
    "paspor-ditahan": [
        ("Undang-Undang Imigrasi Korea (출입국관리법) Pasal 33-3", "https://www.law.go.kr/법령/출입국관리법"),
        ("Immigration Act, terjemahan bahasa Inggris (Korea Legislation Research Institute)", "https://elaw.klri.re.kr/eng_service/lawViewContent.do?hseq=73502"),
        ("Undang-Undang Standar Ketenagakerjaan (근로기준법) Pasal 7 dan 43", "https://www.law.go.kr/법령/근로기준법"),
    ],
    "visa-e-7-4": [
        ("HiKorea (하이코리아): pendaftaran dan pengumuman E-7-4", "https://www.hikorea.go.kr/"),
        ("Kementerian Kehakiman: siaran pers undangan keluarga pekerja E-7-4 (30 Okt 2026)", "https://www.immigration.go.kr/bbs/immigration/215/501241/download.do"),
        ("Kementerian Pertanian: rekomendasi E-7-4 bidang pertanian dan peternakan 2026", "https://www.mafra.go.kr/bbs/home/791/595416/download.do"),
    ],
    "perpanjangan-kerja": [
        ("찾기쉬운 생활법령정보: perpanjangan masa kerja (재고용)", "https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=2042&ccfNo=3&cciNo=2&cnpClsNo=2"),
        ("Kementerian Ketenagakerjaan: perpanjangan 1 tahun 10 bulan", "https://www.moel.go.kr/local/uijeongbu/info/dataroom/view.do?bbs_seq=20220700794"),
    ],
    "sim-korea": [
        ("Korea Road Traffic Authority: menukar SIM luar negeri", "https://www.safedriving.or.kr/guide/larGuide031.do?menuCode=MN-PO-1213"),
        ("Kementerian Luar Negeri Korea: panduan penukaran SIM asing", "https://overseas.mofa.go.kr/do-ko/brd/m_5869/view.do?seq=991987"),
        ("찾기쉬운 생활법령정보: menukar SIM asing ke SIM Korea (syarat 90 hari)", "https://www.easylaw.go.kr/CSA/template/hwp/csm/47/3-1-3-17/parsed/content.view.html"),
        ("Kementerian Luar Negeri Korea: daftar negara pengakuan SIM", "https://www.0404.go.kr/"),
    ],
    "nomor-penting": [
        ("Imigrasi Korea: Pusat Informasi Orang Asing 1345", "https://www.immigration.go.kr/immigration/1530/subview.do"),
        ("HRD Korea: Pusat Konsultasi Pekerja Asing", "https://www.hrdkorea.or.kr/1/3/3/4"),
    ],
}

SRC = os.path.join(ROOT, "src")
OUT = os.path.join(ROOT, "docs")

# Ikon per halaman untuk kartu di beranda dan "halaman terkait".
ICONS = {
    "kalkulator-gaji": "💰", "catatan-jam-kerja": "⏱️", "gaji-kerja-korea": "💵", "visa-e-7-4": "🎓", "paspor-ditahan": "🛂", "kirim-uang": "💸", "kontrak-kerja": "📝", "cek-slip-gaji": "🔍", "gaji-2027": "📈", "kamus-istilah": "📖", "asrama-pekerja": "🏠", "kembali-ke-korea": "✈️", "kirim-barang": "📦", "bpjs-pmi": "🛡️", "hentikan-kerja-bahaya": "⛔", "kesehatan-gratis": "🩺", "bahasa-korea-kerja": "🗣️", "tanggal-penting": "🗓️", "pesangon": "🎁", "pengembalian-pensiun": "🏦", "kalkulator-tabungan": "🐷", "biaya-hidup": "🛒", "ramadan-di-korea": "🕌", "pulang-sementara": "🛫", "penipuan": "🚨", "belanja-online": "🛍️", "dokumen-kerja": "📂", "perubahan-2027": "🆕",
    "kalkulator-shift": "🌙", "upah-normal": "📈", "uang-libur-mingguan": "📅", "cuti-tahunan": "🏖️",
    "libur-nasional": "🎉", "pajak-akhir-tahun": "🧾", "tunjangan-pengangguran": "🤝", "potongan-asrama": "🏠",
    "slip-gaji": "📄", "batas-jam-kerja": "⏱️", "pajak-berhenti-kerja": "✈️", "kerja-musim-dingin": "❄️",
    "kerja-musim-panas": "☀️", "kerja-pertanian": "🌾", "ponsel-korea": "📶",
    "sakit": "🤒", "hamil-melahirkan": "👶", "upah-minimum": "⚖️", "pindah-kerja": "🔁",
    "gaji-tidak-dibayar": "🚨", "kekerasan-pelecehan": "🆘", "kecelakaan-kerja": "🩹", "asuransi-kesehatan": "🏥", "asuransi-khusus-eps": "🛡️",
    "pekerja-setia": "⭐", "persiapan-pulang": "🧳", "perpanjangan-kerja": "⏳", "alur-eps": "🗺️", "kartu-arc": "🪪",
    "rekening-bank": "💳", "sim-korea": "🚗", "aplikasi-penting": "📱", "nomor-penting": "☎️",
}

# Halaman yang tampil di menu atas. Halaman lain ditautkan dari beranda dan footer.
NAV = ("kalkulator-gaji", "pesangon", "pengembalian-pensiun", "kalkulator-tabungan")

MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
             "Agustus", "September", "Oktober", "November", "Desember"]


def fmt_date(d):
    return f"{d.day} {MONTHS_ID[d.month - 1]} {d.year}"


def last_updated(path):
    """Tanggal commit terakhir file sumber; hari ini jika belum di-commit atau git tidak ada."""
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", path], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout.strip()
        dirty = subprocess.run(["git", "status", "--porcelain", "--", path], cwd=ROOT,
                               capture_output=True, text=True, check=True).stdout.strip()
        if out and not dirty:
            return date.fromisoformat(out)
    except (OSError, subprocess.CalledProcessError, ValueError):
        pass
    return date.today()


def created_date(path):
    """Waktu (unix) file sumber pertama kali di-commit; None jika riwayat git tidak lengkap atau tidak ada."""
    try:
        shallow = subprocess.run(["git", "rev-parse", "--is-shallow-repository"], cwd=ROOT,
                                 capture_output=True, text=True, check=True).stdout.strip()
        if shallow == "true":
            return None
        out = subprocess.run(["git", "log", "--diff-filter=A", "--format=%ct", "--", path], cwd=ROOT,
                             capture_output=True, text=True, check=True).stdout.split()
        return int(out[-1]) if out else 2 ** 40   # belum di-commit = paling baru
    except (OSError, subprocess.CalledProcessError, ValueError):
        return None


def new_pages_block(home_body, count=4):
    """Kartu "Baru ditambahkan" di beranda: halaman konten terbaru, memakai kartu yang sama dengan daftar."""
    items = []
    for slug, group, *_ in PAGES:
        if not slug or group == "situs":
            continue
        made = created_date(os.path.join(SRC, "pages", slug + ".html"))
        if made is None:
            return ""
        card = re.search(r'<a class="card" href="' + re.escape(slug) + r'/">.*?</a>', home_body, re.S)
        if card:
            items.append((made, slug, card.group(0)))
    items.sort(key=lambda x: x[0], reverse=True)
    if not items:
        return ""
    cards = "\n  ".join(c for _, _, c in items[:count])
    return f'<h2>Baru ditambahkan</h2>\n<div class="tools">\n  {cards}\n</div>\n'


def page_url(slug):
    return SITE_URL + (slug + "/" if slug else "")


def nav(current, prefix):
    links = []
    for slug, _, name, *_ in PAGES:
        if slug not in NAV:
            continue
        cur = ' aria-current="page"' if slug == current else ""
        links.append(f'<a href="{prefix}{slug}/"{cur}>{name}</a>')
    links.append(f'<a href="{prefix}">Semua</a>')
    return "\n    ".join(links)


def footer_links(prefix):
    cols = []
    for key in ("kalkulator", "panduan", "situs"):
        items = [f'<li><a href="{prefix}{slug + "/" if slug else ""}">{name}</a></li>'
                 for slug, group, name, *_ in PAGES if group == key and slug]
        cols.append(f'<div><h3>{GROUPS[key]}</h3><ul>{"".join(items)}</ul></div>')
    return "\n    ".join(cols)


def related(slug, group, prefix):
    """Maksimal 4 halaman lain dari kelompok yang sama, dimulai setelah halaman ini."""
    same = [p for p in PAGES if p[1] == group and p[0] and p[0] != slug]
    if group == "situs" or not same:
        return ""
    idx = [p[0] for p in PAGES].index(slug)
    ordered = [p for p in same if [q[0] for q in PAGES].index(p[0]) > idx] + \
              [p for p in same if [q[0] for q in PAGES].index(p[0]) < idx]
    items = "".join(f'<a class="card" href="{prefix}{p[0]}/"><strong>{p[2]}</strong><br>{html.escape(p[4][:100])}…</a>'
                    for p in ordered[:4])
    return f'<h2>Halaman terkait</h2>\n<div class="tools">{items}</div>'


def sources_block(slug):
    src = SOURCES.get(slug)
    if not src:
        return ""
    items = "".join(f'<li><a href="{html.escape(u)}" rel="nofollow noopener" target="_blank">{html.escape(n)}</a></li>'
                    for n, u in src)
    return f'<div class="sources"><h2>Sumber resmi</h2><ul>{items}</ul></div>'


def slugify(text):
    text = re.sub(r"<[^>]+>", "", text).lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:60] or "bagian"


def add_heading_ids(body):
    """Beri id pada setiap <h2> supaya bisa ditautkan dari daftar isi."""
    used = set()

    def repl(m):
        base = slugify(m.group(1))
        sid, n = base, 2
        while sid in used:
            sid, n = f"{base}-{n}", n + 1
        used.add(sid)
        return f'<h2 id="{sid}">{m.group(1)}</h2>'
    return re.sub(r"<h2>(.*?)</h2>", repl, body)


def table_of_contents(body):
    heads = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body)
    if len(heads) < 5:
        return ""
    items = "".join(f'<li><a href="#{i}">{strip_tags(t)}</a></li>' for i, t in heads)
    return f'<details class="toc"><summary>Daftar isi ({len(heads)} bagian)</summary><ol>{items}</ol></details>\n'


def decorate_cards(body):
    """Tambahkan ikon dan kata kunci pencarian pada kartu tautan ke halaman lain."""
    titles = {p[0]: p[3] for p in PAGES}

    def repl(m):
        href, slug, inner = m.group(1), m.group(2), m.group(3)
        inner = inner.replace("<br>", " ", 1)
        icon = ICONS.get(slug, "📌")
        q = html.escape(strip_tags(titles.get(slug, "")).lower())
        return (f'<a class="card" href="{href}" data-q="{q}"><span class="ico" aria-hidden="true">{icon}</span>'
                f'<span>{inner}</span></a>')
    return re.sub(r'<a class="card" href="((?:\.\./|/)?([a-z0-9-]+)/)">(.*?)</a>', repl, body, flags=re.S)


SHARE_ICON = ('<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Z"/></svg>')


def share_block(slug, group):
    if not slug or group == "situs":
        return ""
    return ('<div class="share"><p>Bermanfaat? Bagikan ke teman kerja dan keluarga</p><div class="row">'
            f'<a class="btn btn-wa share-wa" target="_blank" rel="noopener" href="https://wa.me/">{SHARE_ICON}Bagikan ke WhatsApp</a>'
            '<button type="button" class="btn share-copy">🔗 Salin tautan</button></div></div>')


def strip_tags(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", s)).strip()


def faq_schema(body):
    """Ambil pasangan tanya-jawab dari bagian 'Pertanyaan umum' (<p><strong>Q</strong><br>A</p>)."""
    m = re.search(r"<h2[^>]*>Pertanyaan umum</h2>(.*?)(?=<h2|<script|$)", body, re.S)
    if not m:
        return None
    pairs = re.findall(r"<p><strong>(.*?)</strong><br>(.*?)</p>", m.group(1), re.S)
    if not pairs:
        return None
    return {
        "@context": "https://schema.org", "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": strip_tags(q),
                        "acceptedAnswer": {"@type": "Answer", "text": strip_tags(a)}} for q, a in pairs],
    }


def json_ld(slug, group, name, title, desc, body, updated):
    blocks = []
    if not slug:
        blocks.append({"@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME,
                       "url": SITE_URL, "inLanguage": "id-ID", "description": desc})
    else:
        blocks.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": SITE_NAME, "item": SITE_URL},
            {"@type": "ListItem", "position": 2, "name": name, "item": page_url(slug)}]})
        blocks.append({"@context": "https://schema.org", "@type": "WebPage", "name": title,
                       "description": desc, "url": page_url(slug), "inLanguage": "id-ID",
                       "dateModified": updated.isoformat(),
                       "isPartOf": {"@type": "WebSite", "name": SITE_NAME, "url": SITE_URL}})
    faq = faq_schema(body)
    if faq:
        blocks.append(faq)
    return "\n".join(f'<script type="application/ld+json">{json.dumps(b, ensure_ascii=False)}</script>'
                     for b in blocks)


def asset_version(name):
    """Hash pendek isi file aset, dipakai sebagai ?v= agar browser & service worker mengambil versi baru."""
    with open(os.path.join(SRC, "assets", name), "rb") as f:
        return hashlib.md5(f.read()).hexdigest()[:8]


def og_image(slug):
    name = (slug or "index") + ".jpg"
    if os.path.exists(os.path.join(SRC, "assets", "og", name)):
        return f"{SITE_URL}assets/og/{name}"
    return f"{SITE_URL}assets/og.png"


def render(slug, group, name, title, desc, body, updated, prefix=None):
    if prefix is None:
        prefix = "../" if slug else ""
    url = page_url(slug)
    head_extra = ""
    if CONFIG.get("google_site_verification"):
        head_extra += (f'<meta name="google-site-verification" '
                       f'content="{html.escape(CONFIG["google_site_verification"])}">\n')
    if ADSENSE_CLIENT:
        head_extra += (f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'
                       f'?client={ADSENSE_CLIENT}" crossorigin="anonymous"></script>\n')
    crumb = ""
    meta_line = ""
    if slug:
        crumb = (f'<nav class="crumb" aria-label="breadcrumb"><a href="{prefix}">Beranda</a> › '
                 f'<span>{GROUPS[group]}</span> › <span>{html.escape(name)}</span></nav>\n')
        meta_line = f'<p class="updated">Terakhir diperbarui: <time datetime="{updated.isoformat()}">{fmt_date(updated)}</time></p>\n'
    body = body.replace("{{prefix}}", prefix)
    # Tanggal diperbarui diletakkan tepat setelah <h1>.
    body = re.sub(r"(</h1>\n)", r"\1" + meta_line.replace("\\", "\\\\"), body, count=1)
    body = add_heading_ids(body)
    toc = table_of_contents(body) if slug else ""
    if toc:
        body = re.sub(r'(<p class="lead">.*?</p>\n)', lambda m: m.group(1) + toc, body, count=1, flags=re.S)
    return f"""<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{url}">
<link rel="icon" href="{prefix}assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="{prefix}assets/apple-touch-icon.png">
<link rel="manifest" href="{prefix}manifest.webmanifest">
<meta name="theme-color" content="#0b7a5b">
<meta property="og:type" content="website">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:locale" content="id_ID">
<meta property="og:image" content="{og_image(slug)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="{prefix}assets/style.css?v={asset_version('style.css')}">
{json_ld(slug, group, name, title, desc, body, updated)}
{head_extra}</head>
<body>
<header>
 <div class="header-inner">
  <a class="logo" href="{prefix}"><img src="{prefix}assets/favicon.svg" alt="" width="26" height="26">{SITE_NAME}</a>
  <nav aria-label="Menu utama">
    {nav(slug, prefix)}
  </nav>
 </div>
</header>
<main>
{decorate_cards(crumb + body)}
{share_block(slug, group)}
{sources_block(slug)}
{decorate_cards(related(slug, group, prefix))}
</main>
<footer>
  <div class="footer-cols">
    {footer_links(prefix)}
  </div>
  <p>Hasil perhitungan adalah perkiraan dan bisa berbeda dari slip gaji atau pembayaran resmi. Situs ini bukan situs resmi pemerintah Korea atau Indonesia. Berdasarkan aturan Korea tahun 2026.</p>
  <p>&copy; {date.today().year} {SITE_NAME}</p>
</footer>
<script src="{prefix}assets/calc.js?v={asset_version('calc.js')}"></script>
<script src="{prefix}assets/ui.js?v={asset_version('ui.js')}"></script>
</body>
</html>
"""


def render_404():
    body = """<h1>Halaman tidak ditemukan</h1>
<p class="lead">Maaf, halaman yang Anda cari tidak ada atau sudah dipindahkan.</p>
<p><a href="/">Kembali ke beranda</a> untuk melihat semua kalkulator dan panduan.</p>"""
    # Halaman 404 dilayani dari path apa pun, jadi pakai path absolut dan jangan diindeks.
    page = render("", "situs", "404", f"Halaman tidak ditemukan - {SITE_NAME}",
                  "Halaman tidak ditemukan.", body, date.today(), prefix="/")
    page = page.replace('content="index, follow, max-image-preview:large"', 'content="noindex"')
    page = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', "", page)
    page = re.sub(r'<link rel="canonical"[^>]*>\n', "", page)
    return page


def render_offline():
    body = """<h1>Anda sedang offline</h1>
<p class="lead">Tidak ada koneksi internet. Halaman yang pernah Anda buka di perangkat ini tetap bisa dipakai, termasuk kalkulator dan catatan jam kerja.</p>
<ul>
  <li><a href="/">Beranda</a></li>
  <li><a href="/kalkulator-gaji/">Kalkulator gaji bersih</a></li>
  <li><a href="/catatan-jam-kerja/">Catatan jam kerja harian</a></li>
</ul>
<p>Coba muat ulang halaman setelah koneksi kembali.</p>"""
    page = render("", "situs", "Offline", f"Offline - {SITE_NAME}", "Anda sedang offline.", body, date.today(), prefix="/")
    page = page.replace('content="index, follow, max-image-preview:large"', 'content="noindex"')
    page = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', "", page)
    page = re.sub(r'<link rel="canonical"[^>]*>\n', "", page)
    return page


def manifest():
    return json.dumps({
        "name": SITE_NAME,
        "short_name": "Hitung Gaji",
        "description": "Kalkulator gaji, lembur, pesangon, dan panduan kerja di Korea dalam bahasa Indonesia.",
        "lang": "id",
        "start_url": "/?utm_source=pwa",
        "scope": "/",
        "display": "standalone",
        "background_color": "#f5f7f6",
        "theme_color": "#0b7a5b",
        "icons": [
            {"src": "/assets/icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "/assets/icon-512.png", "sizes": "512x512", "type": "image/png"},
            {"src": "/assets/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
        "shortcuts": [
            {"name": "Kalkulator gaji", "url": "/kalkulator-gaji/"},
            {"name": "Catatan jam kerja", "url": "/catatan-jam-kerja/"},
            {"name": "Kirim uang", "url": "/kirim-uang/"},
        ],
    }, ensure_ascii=False, indent=1)


def service_worker():
    v = {n: asset_version(n) for n in ("style.css", "calc.js", "ui.js")}
    version = hashlib.md5("|".join(f"{k}={v[k]}" for k in sorted(v)).encode()).hexdigest()[:10]
    core = ["/", "/offline.html", f"/assets/style.css?v={v['style.css']}", f"/assets/calc.js?v={v['calc.js']}",
            f"/assets/ui.js?v={v['ui.js']}", "/assets/favicon.svg", "/kalkulator-gaji/", "/catatan-jam-kerja/"]
    return f"""/* Service worker Hitung Gaji Korea (dibuat oleh build.py).
   Halaman: jaringan dulu, salinan tersimpan saat offline. Aset: dari cache, diperbarui di belakang layar. */
const CACHE = 'hgk-{version}';
const CORE = {json.dumps(core)};
self.addEventListener('install', e => {{
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
}});
self.addEventListener('activate', e => {{
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('hgk-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
}});
self.addEventListener('fetch', e => {{
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {{
    const key = url.origin + url.pathname;
    e.respondWith(fetch(req).then(res => {{
      if (res.ok) {{ const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }}
      return res;
    }}).catch(() => caches.match(key).then(r => r || caches.match('/offline.html'))));
    return;
  }}
  if (/\.(css|js|svg|png|jpg|webmanifest)$/.test(url.pathname)) {{
    e.respondWith(caches.match(req).then(cached => {{
      const net = fetch(req).then(res => {{
        if (res.ok) {{ const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }}
        return res;
      }}).catch(() => cached);
      return cached || net;
    }}));
  }}
}});
"""


def main():
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    shutil.copytree(os.path.join(SRC, "assets"), os.path.join(OUT, "assets"))
    lastmods = {}
    for slug, group, name, title, desc in PAGES:
        src = os.path.join(SRC, "pages", (slug or "index") + ".html")
        with open(src, encoding="utf-8") as f:
            body = f.read()
        if not slug:
            body = body.replace("<!--NEW_PAGES-->", new_pages_block(body))
        updated = last_updated(src)
        lastmods[slug] = updated
        target = os.path.join(OUT, slug) if slug else OUT
        os.makedirs(target, exist_ok=True)
        with open(os.path.join(target, "index.html"), "w", encoding="utf-8") as f:
            f.write(render(slug, group, name, title, desc, body, updated))
    with open(os.path.join(OUT, "404.html"), "w", encoding="utf-8") as f:
        f.write(render_404())
    with open(os.path.join(OUT, "offline.html"), "w", encoding="utf-8") as f:
        f.write(render_offline())
    with open(os.path.join(OUT, "manifest.webmanifest"), "w", encoding="utf-8") as f:
        f.write(manifest())
    with open(os.path.join(OUT, "sw.js"), "w", encoding="utf-8") as f:
        f.write(service_worker())

    urls = "\n".join(
        f"  <url><loc>{page_url(slug)}</loc><lastmod>{lastmods[slug].isoformat()}</lastmod></url>"
        for slug, *_ in PAGES)
    with open(os.path.join(OUT, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                f"{urls}\n</urlset>\n")
    with open(os.path.join(OUT, "robots.txt"), "w", encoding="utf-8") as f:
        f.write(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}sitemap.xml\n")
    if ADSENSE_CLIENT:
        pub = ADSENSE_CLIENT.replace("ca-", "")
        with open(os.path.join(OUT, "ads.txt"), "w", encoding="utf-8") as f:
            f.write(f"google.com, {pub}, DIRECT, f08c47fec0942fa0\n")
    if CONFIG.get("custom_domain"):
        with open(os.path.join(OUT, "CNAME"), "w", encoding="utf-8") as f:
            f.write(CONFIG["custom_domain"] + "\n")
    open(os.path.join(OUT, ".nojekyll"), "w").close()
    print(f"built {len(PAGES)} pages + 404 -> {OUT}")


if __name__ == "__main__":
    main()
