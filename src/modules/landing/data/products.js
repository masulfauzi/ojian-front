import { TRIAL_DAYS, TRIAL_EXAM_MAX_PARTICIPANTS } from '@/shared/constants/trial'

// Tiga produk yang diaktifkan sekolah. `product` dan `routePaths` diperiksa test terhadap rute
// aplikasi. Harga sengaja tidak ditampilkan.

export const PRODUCTS = [
  {
    id: 'produk-ujian',
    product: 'exam',
    icon: 'pi pi-file-edit',
    title: 'Ujian',
    unit: 'Per event ujian',
    summary:
      'Untuk PTS, PAS, ujian sekolah, atau try out. Sekolah membuat event, memilih kelas sasaran, lalu menjadwalkan ujian di dalamnya.',
    points: [
      'Satu event berlangsung maksimal 31 hari',
      'Tagihan dihitung per peserta di awal event',
      'Susulan dan remedial tidak menambah tagihan untuk peserta yang sama',
    ],
    routePaths: ['/exam-events', '/exam-schedules', '/exam-results'],
  },
  {
    id: 'produk-pembelajaran',
    product: 'learning',
    icon: 'pi pi-book',
    title: 'Pembelajaran',
    unit: 'Per semester',
    summary: 'Kegiatan harian sekolah: kehadiran siswa dan catatan mengajar guru.',
    points: [
      'Presensi selfie dan izin online',
      'Jurnal mengajar dengan laporan Excel',
      'Jadwal mengajar guru dan kelas',
    ],
    routePaths: ['/attendance', '/attendance/leaves', '/journals', '/schedules'],
  },
  {
    id: 'produk-administrasi',
    product: 'admin',
    icon: 'pi pi-briefcase',
    title: 'Administrasi',
    unit: 'Per semester',
    summary: 'Pekerjaan kurikulum di awal semester sampai perangkat pembelajaran terkumpul.',
    points: [
      'Pembagian tugas dan jam mengajar',
      'SK pembagian tugas dan rekap beban mengajar',
      'Pengumpulan dan verifikasi perangkat pembelajaran',
    ],
    routePaths: ['/teaching-assignments', '/workload-recap', '/my-learning-docs'],
  },
]

export const TRIAL_POINTS = [
  `Administrasi dan Pembelajaran aktif ${TRIAL_DAYS} hari sejak pendaftaran`,
  `Satu event ujian gratis untuk maksimal ${TRIAL_EXAM_MAX_PARTICIPANTS} peserta`,
  'Setelah masa coba berakhir, data tetap bisa dilihat',
]
