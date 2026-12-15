// Kemampuan tiap peran sistem.

export const ROLES = [
  {
    id: 'peran-siswa',
    icon: 'pi pi-user',
    title: 'Siswa',
    abilities: [
      'Mengerjakan ujian, dengan token bila diminta',
      'Presensi selfie setiap pagi',
      'Mengajukan izin atau sakit dengan bukti',
      'Melihat rekap presensi bulanan',
      'Melihat hasil ujian sesuai pengaturan',
    ],
  },
  {
    id: 'peran-guru',
    icon: 'pi pi-id-card',
    title: 'Guru',
    abilities: [
      'Menyusun bank soal dan paket ujian',
      'Menjadwalkan dan memantau ujian',
      'Menilai jawaban uraian',
      'Mengisi jurnal mengajar dan melihat kehadiran siswa dari jurnal',
      'Mengekspor laporan Excel dan membentuk jadwal mengajar',
      'Melihat tugas mengajar dan mengunggah perangkat pembelajaran',
      'Wali kelas melihat rekap presensi kelasnya',
    ],
  },
  {
    id: 'peran-admin-presensi',
    icon: 'pi pi-check-square',
    title: 'Admin Presensi',
    abilities: [
      'Menyetujui atau menolak izin',
      'Mengoreksi data presensi',
      'Melihat rekap presensi',
      'Mengelola hari libur',
    ],
  },
  {
    id: 'peran-admin-sekolah',
    icon: 'pi pi-building',
    title: 'Admin Sekolah',
    abilities: [
      'Mengelola pengguna, siswa, kelas, tahun pelajaran, semester, dan mata pelajaran',
      'Membuat event ujian dan memilih kelas sasarannya',
      'Membagi tugas mengajar, mengunduh SK, dan memverifikasi perangkat',
      'Mengatur peran kustom dan hak akses',
      'Mengatur presensi dan jurnal',
      'Melihat rekap jurnal dan jadwal guru',
      'Mengajukan langganan dan mengunduh invoice',
    ],
  },
  {
    id: 'peran-super-admin',
    icon: 'pi pi-shield',
    title: 'Super Admin',
    abilities: [
      'Mengelola sekolah, langganan, dan tagihan',
      'Mengelola menu',
      'Mengelola peran sistem lintas sekolah',
    ],
  },
]
