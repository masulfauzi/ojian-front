import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { http } from '@/shared/api/http'
import { ApiError } from '@/shared/api/errors'
import { useAuthStore } from '@/modules/auth'
import {
  listSchedules,
  syncParticipants,
  toParticipant,
  toSchedule,
  toScheduleBody,
} from '../api/schedule.api'
import AddParticipantDialog from '../components/AddParticipantDialog.vue'
import UnregisteredHint from '../components/UnregisteredHint.vue'
import { CATEGORY_OPTIONS, categoryLabel } from '../constants'
import { eventBounds, suggestWindow, withinEvent } from '../utils/eventWindow'
import {
  emptySchedule,
  remedialSchema,
  scheduleSchema,
  windowMinutes,
} from '../schemas/schedule.schema'

const valid = () => ({
  ...emptySchedule(),
  examId: 'e1',
  examEventId: 'ev1',
  title: 'PTS Sesi 1',
  startsAt: '2026-10-05T07:00:00+07:00',
  endsAt: '2026-10-05T09:00:00+07:00',
})

const EVENT = {
  id: 'ev1',
  startsOn: '2026-10-05',
  endsOn: '2026-10-10',
  timezone: 'Asia/Jakarta',
}

describe('schedule schema', () => {
  it('menerima nilai bawaan yang lengkap', () => {
    expect(scheduleSchema().safeParse(valid()).success).toBe(true)
  })

  it('waktu tutup harus setelah waktu buka', () => {
    const result = scheduleSchema().safeParse({ ...valid(), endsAt: '2026-10-05T06:00:00+07:00' })
    expect(result.success).toBe(false)
    expect(result.error.issues[0].path).toEqual(['endsAt'])
  })

  it('rotasi token kosong = token tetap', () => {
    const parsed = scheduleSchema().parse({ ...valid(), tokenRotateMinutes: null })
    expect(parsed.tokenRotateMinutes).toBeNull()
    expect(toScheduleBody(parsed)).not.toHaveProperty('token_rotate_minutes')
  })

  it('remedial: batas nilai opsional', () => {
    const result = remedialSchema().parse({
      title: 'Remedial PTS',
      startsAt: '2026-10-05T07:00:00+07:00',
      endsAt: '2026-10-05T08:00:00+07:00',
      threshold: null,
    })
    expect(result.threshold).toBeNull()
    expect(windowMinutes(result.startsAt, result.endsAt)).toBe(60)
  })
})

describe('schedule.api', () => {
  it('body: token hanya bila aktif, KKM dikirim bila terisi', () => {
    const body = toScheduleBody({ ...valid(), tokenEnabled: false, passingScore: 0 })
    expect(body).toMatchObject({
      exam_id: 'e1',
      exam_event_id: 'ev1',
      category: 'main',
      starts_at: '2026-10-05T07:00:00+07:00',
      token_enabled: false,
      passing_score: 0,
    })
    expect(body).not.toHaveProperty('semester_id')
    expect(body).not.toHaveProperty('token_length')
    expect(toScheduleBody({ ...valid(), passingScore: null })).not.toHaveProperty('passing_score')
  })

  it('memetakan respons jadwal dan peserta', () => {
    const s = toSchedule({
      id: 'x',
      title: 'T',
      status: 'published',
      time_state: 'open',
      timezone: '',
      has_attempts: true,
      classes: [{ id: 'c', name: 'X-1', grade_level: 10 }],
    })
    expect(s).toMatchObject({ timezone: 'Asia/Jakarta', timeState: 'open', hasAttempts: true })
    expect(s.classes[0]).toEqual({ id: 'c', name: 'X-1', gradeLevel: 10 })
    expect(
      toParticipant({ student_id: 's', name: 'Siti', preview: true, note: null }),
    ).toMatchObject({
      studentId: 's',
      preview: true,
      note: '',
      status: 'eligible',
    })
  })
})

describe('jadwal di dalam event', () => {
  const schema = scheduleSchema((id) => (id === 'ev1' ? EVENT : null))
  const at = (startsAt, endsAt) => schema.safeParse({ ...valid(), startsAt, endsAt })

  it('event wajib dipilih', () => {
    const result = schema.safeParse({ ...valid(), examEventId: null })
    expect(result.success).toBe(false)
    expect(result.error.issues[0]).toMatchObject({
      path: ['examEventId'],
      message: 'wajib diisi',
    })
  })

  it('waktu harus di dalam rentang event (zona sekolah), batas akhir hari terakhir diterima', () => {
    expect(at('2026-10-05T00:00:00+07:00', '2026-10-05T02:00:00+07:00').success).toBe(true)
    expect(at('2026-10-10T22:00:00+07:00', '2026-10-11T00:00:00+07:00').success).toBe(true)

    const early = at('2026-10-04T23:30:00+07:00', '2026-10-05T02:00:00+07:00')
    expect(early.error.issues[0].path).toEqual(['startsAt'])
    const late = at('2026-10-10T22:00:00+07:00', '2026-10-11T00:01:00+07:00')
    expect(late.error.issues[0].path).toEqual(['endsAt'])
    expect(late.error.issues[0].message).toContain('10 Oktober 2026')
  })

  it('memakai zona waktu event, bukan zona perangkat', () => {
    const jayapura = { ...EVENT, timezone: 'Asia/Jayapura' }
    expect(new Date(eventBounds(jayapura).from).toISOString()).toBe('2026-10-04T15:00:00.000Z')
    expect(withinEvent('2026-10-05T00:00:00+09:00', '2026-10-05T01:00:00+09:00', jayapura)).toBe(
      true,
    )
  })

  it('durasi melebihi jendela waktu ditolak hanya dengan batas keras', () => {
    const long = { ...valid(), durationMinutes: 121 }
    const result = schema.safeParse(long)
    expect(result.error.issues[0].path).toEqual(['durationMinutes'])
    expect(schema.safeParse({ ...long, hardDeadline: false }).success).toBe(true)
  })

  it('remedial juga dibatasi rentang event', () => {
    const result = remedialSchema(() => EVENT).safeParse({
      title: 'Remedial',
      startsAt: '2026-10-12T07:00:00+07:00',
      endsAt: '2026-10-12T09:00:00+07:00',
    })
    expect(result.error.issues[0].path).toEqual(['startsAt'])
  })

  it('usulan waktu digeser ke dalam rentang event', () => {
    const day = (now) => suggestWindow(EVENT, { now: Date.parse(now) })
    expect(day('2026-09-01T00:00:00Z')).toEqual({
      startsAt: '2026-10-05T07:00:00+07:00',
      endsAt: '2026-10-05T09:00:00+07:00',
    })
    expect(day('2026-10-06T00:00:00Z').startsAt).toBe('2026-10-07T07:00:00+07:00')
    expect(day('2026-10-10T05:00:00Z').startsAt).toBe('2026-10-10T07:00:00+07:00')
  })
})

describe('kategori jadwal', () => {
  it('hanya Utama, Susulan, Remedial', () => {
    expect(CATEGORY_OPTIONS.map((c) => [c.value, categoryLabel(c.value)])).toEqual([
      ['main', 'Utama'],
      ['makeup', 'Susulan'],
      ['remedial', 'Remedial'],
    ])
    expect(scheduleSchema().safeParse({ ...valid(), category: 'daily' }).success).toBe(false)
  })
})

describe('permintaan jadwal', () => {
  afterEach(() => vi.restoreAllMocks())

  it('filter event dikirim sebagai exam_event_id', async () => {
    const get = vi.spyOn(http, 'get').mockResolvedValue({ data: { data: [] } })
    await listSchedules({ eventId: 'ev1' })
    expect(get).toHaveBeenCalledWith('/exam-schedules', {
      params: { page: 1, limit: 10, exam_event_id: 'ev1' },
    })
  })

  it('sinkronisasi membaca jumlah unregistered', async () => {
    vi.spyOn(http, 'post').mockResolvedValue({ data: { data: { added: 3, unregistered: 2 } } })
    expect(await syncParticipants('s1')).toEqual({ added: 3, unregistered: 2 })
  })
})

vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))

describe('peserta belum terdaftar di event', () => {
  const global = {
    stubs: {
      Message: { template: '<div><slot /></div>' },
      RouterLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
      Dialog: { template: '<div><slot /><slot name="footer" /></div>' },
      AutoComplete: true,
      InputText: true,
      Button: {
        props: ['label', 'disabled'],
        template: '<button :disabled="disabled">{{ label }}</button>',
      },
    },
  }
  const login = (update) => {
    useAuthStore().permissions = { exam_events: { view: true, update } }
  }

  beforeEach(() => setActivePinia(createPinia()))

  it('admin: jumlah dan tautan ke event', () => {
    login(true)
    const wrapper = mount(UnregisteredHint, { props: { eventId: 'ev1', count: 2 }, global })
    expect(wrapper.text()).toContain('2 siswa kelas target dilewati')
    expect(JSON.parse(wrapper.find('a').attributes('data-to'))).toMatchObject({
      name: 'exam-event-detail',
      params: { id: 'ev1' },
    })
  })

  it('guru: tanpa tautan tambah peserta', () => {
    login(false)
    const wrapper = mount(UnregisteredHint, { props: { eventId: 'ev1' }, global })
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.text()).toContain('Minta admin sekolah')
  })

  it('PARTICIPANT_NOT_REGISTERED menampilkan petunjuk di dialog tambah peserta', async () => {
    login(true)
    const submit = vi
      .fn()
      .mockRejectedValue(
        new ApiError({ status: 422, message: 'x', code: 'PARTICIPANT_NOT_REGISTERED' }),
      )
    const wrapper = mount(AddParticipantDialog, {
      props: { visible: true, eventId: 'ev1', submit },
      global,
    })
    expect(wrapper.find('[data-testid="unregistered-hint"]').exists()).toBe(false)
    await wrapper
      .findComponent({ name: 'AutoComplete' })
      .vm.$emit('update:modelValue', { id: 'st1' })
    await wrapper.findAll('button').at(-1).trigger('click')
    await flushPromises()
    expect(submit).toHaveBeenCalledWith({ studentId: 'st1', note: '' })
    expect(wrapper.find('[data-testid="unregistered-hint"]').exists()).toBe(true)
  })
})
