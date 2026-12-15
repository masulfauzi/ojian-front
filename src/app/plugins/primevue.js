import PrimeVue from 'primevue/config'
import ToastService from 'primevue/toastservice'
import ConfirmationService from 'primevue/confirmationservice'
import Tooltip from 'primevue/tooltip'
import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'
import 'primeicons/primeicons.css'

// Locale bahasa Indonesia untuk teks bawaan komponen PrimeVue.
export const localeId = {
  startsWith: 'Diawali',
  contains: 'Mengandung',
  notContains: 'Tidak mengandung',
  endsWith: 'Diakhiri',
  equals: 'Sama dengan',
  notEquals: 'Tidak sama dengan',
  noFilter: 'Tanpa filter',
  lt: 'Kurang dari',
  lte: 'Kurang dari atau sama dengan',
  gt: 'Lebih dari',
  gte: 'Lebih dari atau sama dengan',
  dateIs: 'Tanggal adalah',
  dateIsNot: 'Tanggal bukan',
  dateBefore: 'Tanggal sebelum',
  dateAfter: 'Tanggal sesudah',
  clear: 'Bersihkan',
  apply: 'Terapkan',
  matchAll: 'Cocok semua',
  matchAny: 'Cocok salah satu',
  addRule: 'Tambah aturan',
  removeRule: 'Hapus aturan',
  accept: 'Ya',
  reject: 'Tidak',
  choose: 'Pilih',
  upload: 'Unggah',
  cancel: 'Batal',
  completed: 'Selesai',
  pending: 'Menunggu',
  fileSizeTypes: ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'],
  dayNames: ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
  dayNamesShort: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'],
  dayNamesMin: ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'],
  monthNames: [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ],
  monthNamesShort: [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ],
  chooseYear: 'Pilih tahun',
  chooseMonth: 'Pilih bulan',
  chooseDate: 'Pilih tanggal',
  prevDecade: 'Dekade sebelumnya',
  nextDecade: 'Dekade berikutnya',
  prevYear: 'Tahun sebelumnya',
  nextYear: 'Tahun berikutnya',
  prevMonth: 'Bulan sebelumnya',
  nextMonth: 'Bulan berikutnya',
  prevHour: 'Jam sebelumnya',
  nextHour: 'Jam berikutnya',
  prevMinute: 'Menit sebelumnya',
  nextMinute: 'Menit berikutnya',
  prevSecond: 'Detik sebelumnya',
  nextSecond: 'Detik berikutnya',
  am: 'AM',
  pm: 'PM',
  today: 'Hari ini',
  weekHeader: 'Mg',
  firstDayOfWeek: 1,
  showMonthAfterYear: false,
  dateFormat: 'dd/mm/yy',
  weak: 'Lemah',
  medium: 'Sedang',
  strong: 'Kuat',
  passwordPrompt: 'Masukkan password',
  emptyFilterMessage: 'Tidak ada hasil',
  searchMessage: '{0} hasil tersedia',
  selectionMessage: '{0} item dipilih',
  emptySelectionMessage: 'Tidak ada item dipilih',
  emptySearchMessage: 'Tidak ada hasil',
  fileChosenMessage: '{0} berkas',
  noFileChosenMessage: 'Tidak ada berkas dipilih',
  emptyMessage: 'Tidak ada data',
  aria: {
    trueLabel: 'Ya',
    falseLabel: 'Tidak',
    nullLabel: 'Tidak dipilih',
    star: '1 bintang',
    stars: '{star} bintang',
    selectAll: 'Semua item dipilih',
    unselectAll: 'Semua item batal dipilih',
    close: 'Tutup',
    previous: 'Sebelumnya',
    next: 'Berikutnya',
    navigation: 'Navigasi',
    scrollTop: 'Gulir ke atas',
    moveTop: 'Pindah ke atas',
    moveUp: 'Pindah naik',
    moveDown: 'Pindah turun',
    moveBottom: 'Pindah ke bawah',
    moveToTarget: 'Pindah ke tujuan',
    moveToSource: 'Pindah ke sumber',
    moveAllToTarget: 'Pindahkan semua ke tujuan',
    moveAllToSource: 'Pindahkan semua ke sumber',
    pageLabel: 'Halaman {page}',
    firstPageLabel: 'Halaman pertama',
    lastPageLabel: 'Halaman terakhir',
    nextPageLabel: 'Halaman berikutnya',
    prevPageLabel: 'Halaman sebelumnya',
    rowsPerPageLabel: 'Baris per halaman',
    jumpToPageDropdownLabel: 'Lompat ke halaman',
    jumpToPageInputLabel: 'Lompat ke halaman',
    selectRow: 'Baris dipilih',
    unselectRow: 'Baris batal dipilih',
    expandRow: 'Baris dibuka',
    collapseRow: 'Baris ditutup',
    showFilterMenu: 'Tampilkan menu filter',
    hideFilterMenu: 'Sembunyikan menu filter',
    filterOperator: 'Operator filter',
    filterConstraint: 'Batasan filter',
    editRow: 'Ubah baris',
    saveEdit: 'Simpan',
    cancelEdit: 'Batal',
    listView: 'Tampilan daftar',
    gridView: 'Tampilan kisi',
    slide: 'Slide',
    slideNumber: '{slideNumber}',
    zoomImage: 'Perbesar gambar',
    zoomIn: 'Perbesar',
    zoomOut: 'Perkecil',
    rotateRight: 'Putar kanan',
    rotateLeft: 'Putar kiri',
    listLabel: 'Daftar pilihan',
  },
}

const solid = (color) => ({
  background: `{${color}.700}`,
  hoverBackground: `{${color}.800}`,
  activeBackground: `{${color}.900}`,
  borderColor: `{${color}.700}`,
  hoverBorderColor: `{${color}.800}`,
  activeBorderColor: `{${color}.900}`,
})
const each = (names, make) => Object.fromEntries(names.map((name) => [name, make(name)]))
const textColor = (names) => each(Object.keys(names), (name) => ({ color: `{${names[name]}.700}` }))
const BUTTON_COLORS = { success: 'green', info: 'sky', warn: 'orange', danger: 'red' }
const MESSAGE_COLORS = { info: 'blue', success: 'green', warn: 'yellow', error: 'red' }

/**
 * Tema Aura dengan warna teks dan tombol satu-dua tingkat lebih gelap: bawaannya (500/600) di bawah
 * kontras 4,5:1 (WCAG AA) pada latar putih.
 */
export const theme = definePreset(Aura, {
  semantic: {
    colorScheme: {
      light: {
        primary: {
          color: '{primary.700}',
          hoverColor: '{primary.800}',
          activeColor: '{primary.900}',
        },
        text: { mutedColor: '{surface.600}' },
      },
    },
  },
  components: {
    button: {
      colorScheme: {
        light: {
          root: each(Object.keys(BUTTON_COLORS), (name) => solid(BUTTON_COLORS[name])),
          outlined: { ...textColor(BUTTON_COLORS), secondary: { color: '{surface.600}' } },
          text: { ...textColor(BUTTON_COLORS), secondary: { color: '{surface.600}' } },
        },
      },
    },
    message: { colorScheme: { light: textColor(MESSAGE_COLORS) } },
    toast: { colorScheme: { light: textColor(MESSAGE_COLORS) } },
    togglebutton: { colorScheme: { light: { root: { color: '{surface.600}' } } } },
  },
})

/**
 * Perbaikan atribut ARIA bawaan PrimeVue: peran tablist Stepper ada di daftar langkahnya (bukan
 * pembungkus yang juga memuat panel), dan input password bukan combobox.
 */
export const passThrough = {
  stepper: { root: { role: null } },
  steplist: { root: { role: 'tablist' } },
  step: { root: { 'aria-current': null } },
  password: { pcInputText: { root: { 'aria-expanded': null, 'aria-haspopup': null } } },
}

export function installPrimeVue(app) {
  app.use(PrimeVue, {
    theme: {
      preset: theme,
      options: {
        // Mode gelap dinonaktifkan agar tampilan konsisten.
        darkModeSelector: false,
      },
    },
    locale: localeId,
    pt: passThrough,
    ripple: false,
  })
  app.use(ToastService)
  app.use(ConfirmationService)
  app.directive('tooltip', Tooltip)
}
