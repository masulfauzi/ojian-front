import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrimeVue from 'primevue/config'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '@/shared/api/errors'
import { http } from '@/shared/api/http'
import { seriousViolations } from '@/shared/testing/axe'
import { useAuthStore } from '@/modules/auth'
import { toLog, toLogParams } from '../api/auditlog.api'
import { actionLabel, actionOptions, actorLabel, roleLabel } from '../constants'
import routes from '../routes'
import { EMPTY, NOT_RECORDED, describeChanges, summarize } from '../utils/changes'

const toast = { add: vi.fn() }
vi.mock('primevue/usetoast', () => ({ useToast: () => toast }))

const rupiah = (text) => text.replace(/Rp\s/g, 'Rp')
const log = (action, changes, entityType = action.split('.')[0]) => ({
  action,
  entityType,
  changes,
})

describe('parameter daftar', () => {
  it('filter kosong tidak dikirim, sisanya memakai nama backend', () => {
    expect(toLogParams({ actorId: '', schoolId: null })).toEqual({ page: 1, limit: 20 })
    expect(
      toLogParams({
        page: 2,
        schoolId: 's',
        actorId: 'a',
        impersonatorId: 'i',
        entityType: 'plan',
      }),
    ).toEqual({
      page: 2,
      limit: 20,
      school_id: 's',
      actor_user_id: 'a',
      impersonator_user_id: 'i',
      entity_type: 'plan',
    })
  })

  it('pilihan aksi dibatasi entitas; aksi baru tampil dengan kodenya', () => {
    expect(actionOptions('invoice').map((a) => a.value)).toEqual([
      'invoice.mark_paid',
      'invoice.void',
    ])
    expect(actionLabel('baru.aksi')).toBe('baru.aksi')
    expect(actorLabel({ actorName: null, actorRole: 'system' })).toBe('Sistem')
    expect(['principal', 'vice_principal_curriculum', 'system', 'piket'].map(roleLabel)).toEqual([
      'Kepala Sekolah',
      'Wakasek Kurikulum',
      'Sistem',
      'piket',
    ])
  })
})

describe('rincian perubahan', () => {
  it('before/after: label, rupiah, aturan kuantitas, dan ya/tidak', () => {
    const { diff } = describeChanges(
      log('plan.update', {
        before: { price: 4000, limits: { quantity: 'flat' }, is_active: true },
        after: {
          price: 5000,
          limits: { quantity: 'active_students', min_quantity: 100 },
          is_active: false,
        },
      }),
    )
    expect(diff.map((r) => [r.label, rupiah(r.before), rupiah(r.after)])).toEqual([
      ['Harga', 'Rp4.000', 'Rp5.000'],
      ['Aturan kuantitas', 'tetap per sekolah', 'per siswa aktif, minimal 100'],
      ['Aktif', 'Ya', 'Tidak'],
    ])
  })

  it('kosong dibedakan dari tidak dicatat', () => {
    const { diff } = describeChanges(
      log('payment_instructions.update', { before: { notes: null }, after: { bank_name: 'B' } }),
    )
    expect(diff[0]).toMatchObject({ before: EMPTY, after: NOT_RECORDED })
    expect(diff[1]).toMatchObject({ before: NOT_RECORDED, after: 'B' })
  })

  it('pasangan _before/_after menjadi satu baris; arti status mengikuti entitas', () => {
    const { diff, facts } = describeChanges(
      log('learning_doc_submission.approve', {
        status_before: 'submitted',
        status_after: 'approved',
        note: 'Baik',
      }),
    )
    expect(diff).toEqual([
      { key: 'status', label: 'Status', before: 'Menunggu diperiksa', after: 'Diterima' },
    ])
    expect(facts).toEqual([{ key: 'note', label: 'Catatan', value: 'Baik' }])
  })

  it('hanya _before (langganan dicabut) tetap terbaca', () => {
    const { diff, facts } = describeChanges(
      log('entitlement.cancel', { product: 'admin', status_before: 'active' }),
    )
    expect(diff).toEqual([])
    expect(facts.map((f) => `${f.label}=${f.value}`)).toEqual([
      'Produk=Administrasi',
      'Status sebelumnya=Aktif',
    ])
  })

  it('hak akses role dan nama role ditampilkan sebagai kata', () => {
    expect(
      describeChanges(log('role.permissions_update', { before: {}, after: { classes: 'vc' } }), {
        menus: { classes: 'Kelas' },
      }).diff,
    ).toEqual([{ key: 'classes', label: 'Kelas', before: 'Tidak ada hak', after: 'Lihat, Tambah' }])
    expect(
      describeChanges(
        log('user.access_update', { before: { role_ids: [] }, after: { role_ids: ['r1*'] } }),
        { roles: { r1: 'Guru' } },
      ).diff[0],
    ).toMatchObject({ before: EMPTY, after: 'Guru (bawaan)' })
  })

  it('isi changes yang tidak dikenal tidak merusak tampilan', () => {
    for (const changes of [null, [], 'teks', {}])
      expect(describeChanges(log('x.y', changes))).toEqual({ diff: [], facts: [] })
  })

  it('ringkasan satu baris', () => {
    expect(summarize(log('invoice.void', { number: 'INV/1', reason: 'Salah' }))).toBe(
      'INV/1: Salah',
    )
    expect(
      summarize(log('impersonation.request', { method: 'DELETE', path: '/api/v1/classes/1' })),
    ).toBe('Hapus: /api/v1/classes/1')
    expect(summarize(log('plan.update', { before: { price: 1 }, after: { price: 2 } }))).toBe(
      'Berubah: Harga',
    )
    expect(summarize(log('x.y', {}))).toBe('-')
  })
})

describe('halaman audit log', () => {
  const ENTRY = {
    id: 'l1',
    school_id: 's1',
    school_name: 'SMA Uji',
    actor_user_id: 'u1',
    actor_name: 'Admin Uji',
    actor_role: 'school_admin',
    impersonator_user_id: 'p1',
    impersonator_name: 'Tim Dukungan',
    action: 'role.update',
    entity_type: 'role',
    entity_id: 'r9',
    changes: { before: { name: 'Lama' }, after: { name: 'Baru' } },
    created_at: '2026-12-15T03:00:00Z',
  }
  let wrapper
  let router
  let get

  async function open(path, { school = null, users = false } = {}) {
    const auth = useAuthStore()
    auth.accessToken = 'tok'
    auth.user = { id: 'x', name: 'X', school }
    auth.permissions = {
      audit_logs: { view: true },
      platform_audit_logs: { view: true },
      ...(users ? { users: { view: true } } : {}),
    }
    await router.push(path)
    wrapper = mount(RouterView, {
      attachTo: document.body,
      global: { plugins: [router, PrimeVue], stubs: { teleport: true, transition: false } },
    })
    await flushPromises()
  }
  const calls = (url) => get.mock.calls.filter((c) => c[0] === url).map((c) => c[1].params)

  beforeEach(() => {
    setActivePinia(createPinia())
    toast.add.mockClear()
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
    router = createRouter({ history: createMemoryHistory(), routes })
    get = vi.spyOn(http, 'get').mockImplementation(async (url) => {
      const data = url.endsWith('/audit-logs') ? [ENTRY] : []
      return { data: { data, meta: { total: data.length && 60, total_pages: 3 } }, headers: {} }
    })
  })
  afterEach(() => wrapper?.unmount())

  it('platform: filter di URL dikirim, impersonator terlihat di daftar', async () => {
    await open(
      '/platform/audit-logs?school_id=s1&entity_type=role&impersonator=p1&from=2026-12-01&to=2026-12-15&page=2',
    )
    expect(calls('/platform/audit-logs')).toEqual([
      {
        page: 2,
        limit: 20,
        school_id: 's1',
        entity_type: 'role',
        impersonator_user_id: 'p1',
        from: '2026-12-01',
        to: '2026-12-15',
      },
    ])
    expect(wrapper.find('[data-testid="audit-impersonator"]').text()).toContain('Tim Dukungan')
    expect(wrapper.text()).toContain('SMA Uji')
  })

  it('rincian menampilkan sebelum/sesudah; riwayat data mengganti filter lain', async () => {
    await open('/platform/audit-logs?action=role.update&page=3')
    await wrapper.find('button[aria-label="Rincian Ubah role"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="audit-diff"] tbody').text()).toBe('NamaLamaBaru')
    expect(await seriousViolations(document.body)).toEqual([])
    await wrapper.find('[data-testid="filter-entity"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ entity_type: 'role', entity_id: 'r9' })
    expect(calls('/platform/audit-logs').at(-1)).toEqual({
      page: 1,
      limit: 20,
      entity_type: 'role',
      entity_id: 'r9',
    })
  })

  it('sekolah: memakai endpoint sekolah, tanpa kolom sekolah dan filter impersonator', async () => {
    await open('/audit-logs', { school: { id: 's1', name: 'SMA Uji' }, users: true })
    expect(calls('/audit-logs')).toHaveLength(1)
    expect(calls('/platform/audit-logs')).toEqual([])
    const headers = wrapper.findAll('th').map((th) => th.text())
    expect(headers).not.toContain('Sekolah')
    expect(wrapper.text()).toContain('Semua pelaku')
    expect(wrapper.text()).not.toContain('Lewat impersonasi oleh')
  })

  it('gagal dimuat: error diberitahukan', async () => {
    get.mockRejectedValue(new ApiError({ status: 500, message: 'Server sibuk' }))
    await open('/platform/audit-logs')
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ detail: 'Server sibuk' }))
  })

  it('entri aksi sistem: kolom kosong dipetakan ke null', () => {
    expect(toLog({ id: '1', actor_role: 'system', action: 'a.b', entity_type: 'a' })).toMatchObject(
      {
        schoolId: null,
        actorName: null,
        impersonatorId: null,
        changes: {},
      },
    )
  })
})
