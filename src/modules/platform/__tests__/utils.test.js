import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toDashboard, toExamCalendar, toSchoolDetail } from '../api/console.api'
import { toGrantBody, toMarkPaidBody, toPlanBody } from '../api/finance.api'
import { entitlementStatusOf } from '../constants'
import {
  grantSchema,
  impersonateSchema,
  markPaidSchema,
  paymentSettingsSchema,
  planSchema,
} from '../schemas/platform.schema'
import { calendarCells, eventsOn, loadGrid, loadLevel, monthRange } from '../utils/calendar'
import { dateIn } from '../utils/dates'
import { paidEffect, voidEffect, zoneOf } from '../utils/invoices'
import { placeholderFields } from '../utils/payment'
import { activationNotice, billExamples, describeRule } from '../utils/plans'

const issues = (schema, value) => {
  const result = schema.safeParse(value)
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-15T03:00:00Z'))
})
afterEach(() => vi.useRealTimers())

describe('pemetaan konsol', () => {
  it('dasbor: semua angka terpetakan; produk tanpa pendapatan bernilai 0', () => {
    const d = toDashboard({
      generated_at: '2026-12-15T03:00:00Z',
      schools: { total: 25, active: 24, inactive: 1, trial: 6 },
      paying: { admin: 10, learning: 8, exam: 12 },
      revenue: {
        month: 2500000,
        semester: 18000000,
        month_by_product: { learning: 2500000 },
        semester_by_product: { admin: 8000000, learning: 10000000 },
      },
      unpaid: { count: 4, total: 1600000, overdue_count: 1, overdue_total: 400000 },
      exams: { active_now: 3, upcoming: 5, participants_next: 4200 },
      expiring: [{ id: 'e1', school_id: 's1', school_name: 'SMA 1', product: 'admin' }],
    })
    expect(d.schools).toEqual({ total: 25, active: 24, inactive: 1, trial: 6 })
    expect(d.paying).toEqual({ admin: 10, learning: 8, exam: 12 })
    expect(d.revenue.monthByProduct).toEqual({ admin: 0, learning: 2500000, exam: 0 })
    expect(d.unpaid).toEqual({ count: 4, total: 1600000, overdueCount: 1, overdueTotal: 400000 })
    expect(d.exams).toEqual({ activeNow: 3, upcoming: 5, participantsNext: 4200 })
    expect(d.expiring[0]).toMatchObject({ schoolName: 'SMA 1', validUntil: null })
  })

  it('detail sekolah tanpa langganan, invoice, atau event', () => {
    const s = toSchoolDetail({ id: 's1', name: 'SMA 1', is_active: true })
    expect(s).toMatchObject({ entitlements: [], invoices: [], timezone: 'Asia/Jakarta' })
    expect(s.trial.status).toBe('none')
    expect(s.events).toEqual({ byStatus: {}, recent: [] })
  })

  it('tanggal WIB dikonversi ke zona sekolah (semester WIT tidak mundur sehari)', () => {
    expect(dateIn('2026-07-12T22:00:00+07:00', 'Asia/Jayapura')).toBe('2026-07-13')
    expect(dateIn('2026-12-19T22:00:00+07:00', 'Asia/Jayapura', -1)).toBe('2026-12-19')
    expect(dateIn(null, 'Asia/Jakarta')).toBeNull()
  })

  it('langganan aktif yang belum mulai tampil sebagai Terjadwal', () => {
    const at = (validFrom) => entitlementStatusOf({ status: 'active', validFrom }).label
    expect(at('2027-01-04T00:00:00+07:00')).toBe('Terjadwal')
    expect(at('2026-07-13T00:00:00+07:00')).toBe('Aktif')
  })
})

describe('kalender ujian', () => {
  const event = (id, startsOn, endsOn) => ({ id, startsOn, endsOn })
  const events = [event('a', '2026-11-30', '2026-12-02'), event('b', '2026-12-02', '2026-12-02')]
  const calendar = toExamCalendar({
    from: '2026-12-01',
    to: '2026-12-31',
    timezone: 'Asia/Jakarta',
    days: [
      { date: '2026-12-01', schedules: 0, peak_concurrent: 0, hours: [] },
      {
        date: '2026-12-02',
        schedules: 2,
        peak_concurrent: 620,
        hours: [
          { hour: '2026-12-02T07:00:00+07:00', schedules: 2, participants: 620 },
          { hour: '2026-12-02T09:00:00+07:00', schedules: 1, participants: 100 },
        ],
      },
      {
        date: '2026-12-03',
        schedules: 1,
        peak_concurrent: 50,
        hours: [{ hour: '2026-12-03T10:00:00+07:00', schedules: 1, participants: 50 }],
      },
    ],
  })

  it('rentang bulan inklusif, termasuk Februari kabisat', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(monthRange('2028-02').to).toBe('2028-02-29')
  })

  it('event muncul di setiap harinya, hari mulai dan selesai termasuk', () => {
    const ids = (date) => eventsOn(events, date).map((e) => e.id)
    expect(ids('2026-11-30')).toEqual(['a'])
    expect(ids('2026-12-02')).toEqual(['a', 'b'])
    expect(ids('2026-12-03')).toEqual([])
  })

  it('sel bulan mulai Senin, genap per pekan, dengan beban harinya', () => {
    const cells = calendarCells('2026-12', events, calendar.days)
    // 1 Desember 2026 = Selasa.
    expect(cells[0]).toBeNull()
    expect(cells[1]).toMatchObject({ date: '2026-12-01', day: 1 })
    expect(cells[2].load.peakConcurrent).toBe(620)
    expect(cells.length % 7).toBe(0)
    expect(cells.filter(Boolean)).toHaveLength(31)
  })

  it('beban per jam: hanya hari berjadwal, jam kosong di antaranya 0', () => {
    const grid = loadGrid(calendar.days, 'Asia/Jakarta')
    expect(grid.hours).toEqual([7, 8, 9, 10])
    expect(grid.max).toBe(620)
    expect(grid.rows).toEqual([
      { date: '2026-12-02', peak: 620, cells: [620, 0, 100, 0] },
      { date: '2026-12-03', peak: 50, cells: [0, 0, 0, 50] },
    ])
    expect(loadGrid([], 'Asia/Jakarta').rows).toEqual([])
    expect([0, 1, 310, 620].map((v) => loadLevel(v, 620))).toEqual([0, 1, 2, 4])
  })
})

describe('paket', () => {
  const values = {
    product: 'learning',
    code: 'Learning-Semester',
    name: 'Pembelajaran',
    description: ' ',
    price: 4000,
    quantity: 'active_students',
    minQuantity: 100,
    isActive: true,
  }

  it('body: kode huruf kecil; minimum hanya untuk aturan siswa aktif', () => {
    expect(toPlanBody(planSchema.parse(values))).toEqual({
      product: 'learning',
      code: 'learning-semester',
      name: 'Pembelajaran',
      description: null,
      price: 4000,
      limits: { quantity: 'active_students', min_quantity: 100 },
      is_active: true,
    })
    expect(toPlanBody(planSchema.parse({ ...values, quantity: 'flat' })).limits).toEqual({
      quantity: 'flat',
    })
  })

  it('aturan harus cocok dengan produk; kode dan harga divalidasi', () => {
    expect(issues(planSchema, { ...values, product: 'exam' })).toEqual(['quantity'])
    expect(issues(planSchema, { ...values, quantity: 'participants' })).toEqual(['quantity'])
    expect(issues(planSchema, { ...values, code: '1x', price: null })).toEqual(['code', 'price'])
  })

  it('penjelasan dan contoh tagihan memperlihatkan akibat minimum', () => {
    expect(describeRule({ quantity: 'active_students', min_quantity: 100 })).toEqual({
      label: 'Per siswa aktif, minimal 100',
      effect: expect.stringContaining('kurang dari 100 siswa tetap ditagih untuk 100 siswa'),
    })
    expect(billExamples(values)).toEqual([
      'Sekolah dengan 50 siswa aktif: 100 × Rp4.000 = Rp400.000',
      'Sekolah dengan 200 siswa aktif: 200 × Rp4.000 = Rp800.000',
    ])
    expect(billExamples({ price: 750000, quantity: 'flat' })).toEqual([
      'Semua sekolah: 1 × Rp750.000 = Rp750.000',
    ])
    expect(billExamples({ price: null, quantity: 'flat' })).toEqual([])
  })

  it('peringatan paket aktif ganda dan produk tanpa paket aktif', () => {
    const plans = [
      { id: 'p1', product: 'admin', name: 'Lama', isActive: true },
      { id: 'p3', product: 'exam', name: 'Ujian', isActive: true },
    ]
    expect(activationNotice(plans, { product: 'admin', isActive: true })).toContain('Lama')
    expect(activationNotice(plans, { id: 'p1', product: 'admin', isActive: true })).toBeNull()
    expect(activationNotice(plans, { id: 'p1', product: 'admin', isActive: false })).toContain(
      'tidak bisa mengajukan langganan',
    )
    expect(activationNotice(plans, { id: 'p3', product: 'exam', isActive: false })).toContain('Rp0')
  })
})

describe('invoice', () => {
  const invoice = (kind) => ({
    kind,
    number: 'INV/1',
    schoolName: 'SMA 1',
    quantity: 1200,
    items: [{ description: 'PAS Ganjil' }],
  })
  const entitlement = (validFrom, validUntil) => ({ product: 'learning', validFrom, validUntil })

  it('akibat pelunasan menyebut yang akan aktif', () => {
    const sub = invoice('subscription')
    expect(
      paidEffect(sub, entitlement('2026-07-13T00:00:00+07:00', '2026-12-20T00:00:00+07:00')),
    ).toBe(
      'Produk Pembelajaran langsung aktif untuk SMA 1, berlaku 13 Juli 2026 sampai 19 Desember 2026.',
    )
    expect(
      paidEffect(sub, entitlement('2027-01-04T00:00:00+07:00', '2027-06-20T00:00:00+07:00')),
    ).toContain('akan aktif mulai 4 Januari 2027')
    expect(
      paidEffect(sub, entitlement('2026-01-04T00:00:00+07:00', '2026-06-20T00:00:00+07:00')),
    ).toContain('tidak menjadi aktif')
    expect(paidEffect(sub)).toContain('PAS Ganjil')
    expect(paidEffect(invoice('exam_event'))).toContain('aktif dengan 1.200 peserta')
    expect(paidEffect(invoice('exam_event_addon'))).toContain('1.200 siswa ditambahkan')
  })

  it('akibat pembatalan per jenis invoice', () => {
    expect(voidEffect(invoice('subscription'))).toContain('Pengajuan langganan ikut dibatalkan')
    expect(voidEffect(invoice('exam_event'))).toContain('Event ujian')
    expect(voidEffect(invoice('exam_event_addon'))).toContain('Event ujiannya tetap berjalan')
  })

  it('body tandai lunas: isian kosong tidak dikirim, penyedia tidak pernah dikirim', () => {
    const paidAt = '2026-12-03T10:00:00+07:00'
    expect(toMarkPaidBody(markPaidSchema.parse({ paidAt, providerRef: ' ', notes: '' }))).toEqual({
      paid_at: paidAt,
    })
    expect(
      toMarkPaidBody(markPaidSchema.parse({ paidAt, providerRef: ' TRF-1 ', notes: 'BRI' })),
    ).toEqual({ paid_at: paidAt, provider_ref: 'TRF-1', notes: 'BRI' })
    expect(issues(markPaidSchema, { paidAt: '2026-12-16T10:00:00+07:00' })).toEqual(['paidAt'])
    expect(issues(markPaidSchema, { paidAt: '' })).toContain('paidAt')
  })

  it('zona sekolah dibaca dari waktu invoice', () => {
    expect(zoneOf('2026-12-01T08:00:00+09:00')).toBe('Asia/Jayapura')
    expect(zoneOf('2026-12-01T08:00:00+07:00')).toBe('Asia/Jakarta')
    expect(zoneOf(null)).toBe('Asia/Jakarta')
  })
})

describe('langganan manual dan impersonasi', () => {
  const base = { schoolId: 's1', product: 'admin', notes: '' }

  it('semester atau rentang tanggal, tidak keduanya', () => {
    const semester = { ...base, mode: 'semester', semesterId: 'sem1', validFrom: '2026-01-01' }
    expect(toGrantBody(grantSchema.parse(semester))).toEqual({
      school_id: 's1',
      product: 'admin',
      semester_id: 'sem1',
    })
    const range = { ...base, mode: 'range', validFrom: '2026-12-01', validUntil: '2026-12-31' }
    expect(toGrantBody(grantSchema.parse({ ...range, notes: 'Pilot' }))).toEqual({
      school_id: 's1',
      product: 'admin',
      valid_from: '2026-12-01',
      valid_until: '2026-12-31',
      notes: 'Pilot',
    })
    expect(issues(grantSchema, { ...base, mode: 'semester' })).toEqual(['semesterId'])
    expect(issues(grantSchema, { ...base, mode: 'range' })).toEqual(['validFrom', 'validUntil'])
    expect(issues(grantSchema, { ...range, validUntil: '2026-11-30' })).toEqual(['validUntil'])
  })

  it('alasan impersonasi minimal 5 karakter setelah dirapikan', () => {
    expect(issues(impersonateSchema, { userId: 'u1', reason: ' abc  ' })).toEqual(['reason'])
    expect(issues(impersonateSchema, { userId: null, reason: 'tiket #12' })).toEqual(['userId'])
  })
})

describe('instruksi pembayaran', () => {
  // Nilai awal migrasi backend 000053.
  const seeded = {
    bankName: 'BANK CONTOH',
    accountNumber: '0000000000',
    accountHolder: 'NAMA PEMILIK REKENING',
    confirmationContact: '08xx-xxxx-xxxx',
    confirmationEmail: null,
    notes: 'Placeholder — ubah di Konsol Platform',
  }
  const real = {
    bankName: 'BANK UJI',
    accountNumber: '0123-01-000123-30-1',
    accountHolder: 'Yayasan Uji',
    confirmationContact: '+62 812-3456-7890',
    confirmationEmail: 'Bayar@Uji.test',
    notes: '',
  }

  it('mengenali nilai contoh, sebagian maupun seluruhnya', () => {
    expect(placeholderFields(seeded)).toEqual([
      'Nama bank',
      'Nomor rekening',
      'Atas nama',
      'Kontak konfirmasi',
      'Catatan',
    ])
    expect(placeholderFields({ ...real, accountNumber: '000-000-0000' })).toEqual([
      'Nomor rekening',
    ])
    expect(placeholderFields(real)).toEqual([])
  })

  it('menolak nilai contoh dan format yang ditolak backend', () => {
    expect(issues(paymentSettingsSchema, seeded)).toEqual([
      'bankName',
      'accountNumber',
      'accountHolder',
      'confirmationContact',
      'notes',
    ])
    expect(issues(paymentSettingsSchema, { ...real, accountNumber: '12-34' })).toEqual([
      'accountNumber',
    ])
    expect(issues(paymentSettingsSchema, { ...real, confirmationContact: '0812' })).toEqual([
      'confirmationContact',
    ])
    expect(issues(paymentSettingsSchema, { ...real, confirmationEmail: 'x' })).toEqual([
      'confirmationEmail',
    ])
    expect(paymentSettingsSchema.parse(real)).toMatchObject({
      confirmationEmail: 'bayar@uji.test',
      notes: null,
    })
  })
})
