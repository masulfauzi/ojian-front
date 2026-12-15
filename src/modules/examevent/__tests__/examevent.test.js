import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { http } from '@/shared/api/http'
import * as billing from '@/modules/billing'
import routes from '../routes'
import {
  createEvent,
  listEvents,
  requestParticipants,
  submitEvent,
  toEvent,
} from '../api/examevent.api'
import EventSummary from '../components/EventSummary.vue'
import SubmitEventDialog from '../components/SubmitEventDialog.vue'
import { EVENT_STATUSES, eventCategoryLabel, eventStatusOf } from '../constants'
import { eventSchema, lastAllowedDay } from '../schemas/examevent.schema'
import { submitBill } from '../utils/bill'
import { submitBlockers } from '../utils/submit'

vi.mock('@/modules/billing', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchExamTrial: vi.fn(),
}))

const SEMESTER = { startDate: '2026-07-13', endDate: '2026-12-19' }
const values = (extra = {}) => ({
  name: 'PAS Ganjil',
  category: 'final',
  semesterId: 'sem1',
  startsOn: '2026-11-01',
  endsOn: '2026-11-14',
  classIds: ['c1'],
  ...extra,
})

const RESPONSE = {
  id: 'ev1',
  school_id: 's1',
  academic_year_id: 'y1',
  academic_year_name: '2026/2027',
  semester_id: 'sem1',
  semester_term: 1,
  name: 'PAS Ganjil',
  category: 'final',
  starts_on: '2026-11-01',
  ends_on: '2026-11-14',
  days: 14,
  timezone: 'Asia/Jakarta',
  status: 'draft',
  price_per_participant: null,
  paid_participants: 0,
  cancel_reason: null,
  classes: [{ id: 'c1', name: 'X-1', grade_level: 10 }],
  summary: {
    target_classes: 1,
    active_students: 40,
    registered_participants: 0,
    paid_participants: 0,
    unregistered_students: 40,
    schedules: 0,
    price_per_participant: 2000,
    estimated_amount: 80000,
  },
}
const reply = (data) => ({ data: { data } })

describe('skema event', () => {
  const schema = eventSchema((id) => (id === 'sem1' ? SEMESTER : null))
  const issue = (extra) => schema.safeParse(values(extra)).error?.issues[0]

  it('31 hari inklusif diterima, 32 hari ditolak', () => {
    expect(lastAllowedDay('2026-10-01')).toBe('2026-10-31')
    expect(issue({ startsOn: '2026-10-01', endsOn: '2026-10-31' })).toBeUndefined()
    expect(issue({ startsOn: '2026-10-01', endsOn: '2026-11-01' })).toMatchObject({
      path: ['endsOn'],
      message: 'rentang event maksimal 31 hari',
    })
  })

  it('satu hari diterima; selesai sebelum mulai ditolak', () => {
    expect(issue({ endsOn: '2026-11-01' })).toBeUndefined()
    expect(issue({ endsOn: '2026-10-31' })).toMatchObject({ path: ['endsOn'] })
  })

  it('harus di dalam semester, batas semester diterima', () => {
    expect(issue({ startsOn: '2026-07-13', endsOn: '2026-07-20' })).toBeUndefined()
    expect(issue({ startsOn: '2026-12-01', endsOn: '2026-12-19' })).toBeUndefined()
    expect(issue({ startsOn: '2026-07-12', endsOn: '2026-07-20' }).path).toEqual(['startsOn'])
    const late = issue({ startsOn: '2026-12-01', endsOn: '2026-12-20' })
    expect(late.path).toEqual(['endsOn'])
    expect(late.message).toContain('harus di dalam semester')
  })

  it('tanggal yang tidak diubah pada event terkunci tidak divalidasi ulang', () => {
    const long = { startsOn: '2026-07-13', endsOn: '2026-12-31' }
    const locked = eventSchema(() => SEMESTER, { original: () => long })
    expect(locked.safeParse(values(long)).success).toBe(true)
    expect(locked.safeParse(values({ ...long, endsOn: '2026-12-30' })).success).toBe(false)
  })
})

describe('label event', () => {
  it('status dan jenis ujian', () => {
    expect(EVENT_STATUSES.map((s) => s.label)).toEqual([
      'Draf',
      'Menunggu Pembayaran',
      'Aktif',
      'Selesai',
      'Dibatalkan',
    ])
    expect(eventStatusOf('closed').label).toBe('Selesai')
    expect(eventCategoryLabel('tryout')).toBe('Try out')
  })

  it('route daftar sama dengan path menu backend', () => {
    expect(routes[0]).toMatchObject({ path: '/exam-events', meta: { menuCode: 'exam_events' } })
  })
})

describe('examevent.api', () => {
  afterEach(() => vi.restoreAllMocks())

  it('create mengirim EventRequest', async () => {
    const post = vi.spyOn(http, 'post').mockResolvedValue(reply(RESPONSE))
    await createEvent(values())
    expect(post).toHaveBeenCalledWith('/exam-events', {
      name: 'PAS Ganjil',
      category: 'final',
      semester_id: 'sem1',
      starts_on: '2026-11-01',
      ends_on: '2026-11-14',
      class_ids: ['c1'],
    })
  })

  it('filter daftar dan school_id hanya bila terisi', async () => {
    const get = vi.spyOn(http, 'get').mockResolvedValue({ data: { data: [RESPONSE] } })
    const { items } = await listEvents({ status: 'active', semesterId: 'sem1', schoolId: 's1' })
    expect(get).toHaveBeenCalledWith('/exam-events', {
      params: { page: 1, limit: 10, status: 'active', semester_id: 'sem1', school_id: 's1' },
    })
    expect(items[0].name).toBe('PAS Ganjil')
  })

  it('submit tanpa body; peserta tambahan mengirim student_ids', async () => {
    const post = vi.spyOn(http, 'post').mockResolvedValue(reply(RESPONSE))
    await submitEvent('ev1')
    expect(post).toHaveBeenCalledWith('/exam-events/ev1/submit', null, { params: {} })

    post.mockResolvedValue(
      reply({
        invoice_id: 'i1',
        invoice_number: 'INV/2026/12/0007',
        participants: 2,
        price_per_participant: 2000,
        amount: 4000,
      }),
    )
    const addon = await requestParticipants('ev1', ['a', 'b'])
    expect(post).toHaveBeenLastCalledWith(
      '/exam-events/ev1/participants',
      { student_ids: ['a', 'b'] },
      { params: {} },
    )
    expect(addon).toMatchObject({ invoiceNumber: 'INV/2026/12/0007', amount: 4000 })
  })
})

describe('rincian tagihan', () => {
  const summary = { activeStudents: 40, pricePerParticipant: 2000 }

  it('tanpa trial: peserta × harga', () => {
    expect(submitBill(summary)).toMatchObject({ total: 80000, isTrial: false })
  })

  it('trial: Rp0 sampai batas peserta, penuh bila melebihi', () => {
    const trial = { maxParticipants: 50 }
    expect(submitBill(summary, trial)).toMatchObject({ total: 0, subtotal: 80000, isTrial: true })
    expect(submitBill({ ...summary, activeStudents: 50 }, trial).total).toBe(0)
    expect(submitBill({ ...summary, activeStudents: 51 }, trial)).toMatchObject({
      total: 102000,
      isTrial: false,
      trialExceeded: true,
    })
  })

  it('submitBlockers: tanggal lewat, tanpa kelas, tanpa siswa', () => {
    const event = toEvent(RESPONSE)
    const before = Date.parse('2026-10-20T00:00:00Z')
    expect(submitBlockers(event, before)).toEqual([])
    expect(submitBlockers(event, Date.parse('2026-11-01T10:00:00Z'))).toEqual([])
    // 1 Nov 18.00 UTC sudah 2 Nov di WIB.
    expect(submitBlockers(event, Date.parse('2026-11-01T18:00:00Z'))).toHaveLength(1)
    expect(submitBlockers({ ...event, classes: [] }, before)[0]).toContain('kelas sasaran')
    expect(submitBlockers({ ...event, summary: null }, before)[0]).toContain('siswa aktif')
  })
})

describe('komponen event', () => {
  const global = {
    stubs: {
      Dialog: { template: '<div><slot /><slot name="footer" /></div>' },
      Message: { template: '<div><slot /></div>' },
      Button: {
        props: ['label', 'disabled'],
        template: '<button :disabled="disabled">{{ label }}</button>',
      },
    },
  }
  const text = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`).text()
  const open = async () => {
    const wrapper = mount(SubmitEventDialog, {
      props: { visible: true, event: toEvent(RESPONSE) },
      global,
    })
    await flushPromises()
    return wrapper
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-20T00:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('dialog ajukan: rincian tagihan berbayar', async () => {
    billing.fetchExamTrial.mockResolvedValue(null)
    const wrapper = await open()
    expect(text(wrapper, 'bill-participants')).toBe('40 peserta')
    expect(text(wrapper, 'bill-price')).toBe('Rp2.000')
    expect(text(wrapper, 'bill-total')).toBe('Rp80.000')
    expect(wrapper.find('[data-testid="submit-invoice"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="submit-trial"]').exists()).toBe(false)
  })

  it('dialog ajukan: trial Rp0 dan langsung aktif', async () => {
    billing.fetchExamTrial.mockResolvedValue({ maxParticipants: 50 })
    const post = vi.spyOn(http, 'post').mockResolvedValue(reply({ ...RESPONSE, status: 'active' }))
    const wrapper = await open()
    expect(text(wrapper, 'bill-total')).toBe('Rp0')
    expect(text(wrapper, 'submit-trial')).toContain('langsung aktif')

    await wrapper.find('[data-testid="submit-confirm"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('submitted')[0][0].status).toBe('active')
  })

  it('ringkasan draf: perkiraan tagihan tanpa "belum terdaftar"', () => {
    const draft = mount(EventSummary, { props: { event: toEvent(RESPONSE) } })
    expect(text(draft, 'summary-amount')).toContain('Rp80.000')
    expect(draft.find('[data-testid="summary-unregistered"]').exists()).toBe(false)

    const active = mount(EventSummary, {
      props: { event: toEvent({ ...RESPONSE, status: 'active' }) },
    })
    expect(text(active, 'summary-unregistered')).toContain('40')
  })
})
