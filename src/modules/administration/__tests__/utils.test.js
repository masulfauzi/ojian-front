import { describe, expect, it } from 'vitest'
import { toSkParams } from '../api/assignment.api'
import { exportName } from '../api/shared'
import routes from '../routes'
import { dutySchema, settingsSchema } from '../schemas/administration.schema'
import {
  buildSavePlan,
  bulkErrors,
  diffGrid,
  draftOf,
  gradeTotal,
  parseHours,
  savedCells,
} from '../utils/curriculumGrid'
import {
  cellAria,
  matrixRows,
  pairHours,
  pairLabel,
  pairStatus,
  remainingHours,
} from '../utils/matrix'

const alloc = (id, gradeLevel, subjectId, hoursPerWeek) => ({
  id,
  gradeLevel,
  subject: { id: subjectId },
  hoursPerWeek,
})
const saved = savedCells([
  alloc('a1', 10, 'mtk', 4),
  alloc('a2', 10, 'ind', 4),
  alloc('a3', 11, 'mtk', 3),
])
const item = (gradeLevel, subjectId, hoursPerWeek) => ({ gradeLevel, subjectId, hoursPerWeek })

describe('route', () => {
  it('path, kode menu, dan produk sama dengan menu backend', () => {
    expect(routes.map((r) => [r.path, r.meta.menuCode, r.meta.product])).toEqual([
      ['/curriculum-structure', 'curriculum_structure', 'admin'],
      ['/teaching-assignments', 'teaching_assignments', 'admin'],
      ['/additional-duties', 'additional_duties', 'admin'],
      ['/workload-recap', 'workload_recap', 'admin'],
      ['/my-teaching-load', 'my_teaching_load', 'admin'],
    ])
  })
})

describe('grid struktur kurikulum', () => {
  it('parseHours: kosong dan 0 = tanpa alokasi; selain 1–40 ditolak', () => {
    expect(parseHours('')).toEqual({ hours: null })
    expect(parseHours(undefined)).toEqual({ hours: null })
    expect(parseHours('0')).toEqual({ hours: null })
    expect(parseHours(' 4 ')).toEqual({ hours: 4 })
    for (const bad of ['41', '2.5', '-1', 'x']) expect(parseHours(bad).error).toContain('1–40')
  })

  it('diffGrid: kembali ke nilai semula tidak dihitung sebagai perubahan', () => {
    expect(diffGrid(saved, draftOf(saved)).dirty).toBe(false)
    expect(diffGrid(saved, { ...draftOf(saved), '10:mtk': '04', '12:mtk': '' }).dirty).toBe(false)
    const diff = diffGrid(saved, {
      ...draftOf(saved),
      '10:mtk': '5',
      '10:ind': '',
      '11:mtk': '99',
      '12:mtk': '2',
    })
    expect(diff.changed).toEqual([item(10, 'mtk', 5), item(12, 'mtk', 2)])
    expect(diff.removed.map((r) => r.id)).toEqual(['a2'])
    expect(Object.keys(diff.invalid)).toEqual(['11:mtk'])
    expect(diff.count).toBe(4)
  })

  it('payload bulk: tanpa penghapusan hanya butir yang berubah', () => {
    expect(buildSavePlan(saved, { ...draftOf(saved), '11:ind': '2' })).toEqual({
      bulk: { items: [item(11, 'ind', 2)], replaceGrades: [] },
      deletes: [],
    })
  })

  it('payload bulk: tingkat dengan penghapusan dikirim lengkap lewat replaceGrades', () => {
    const plan = buildSavePlan(saved, { ...draftOf(saved), '10:ind': '', '11:mtk': '5' })
    expect(plan.deletes).toEqual([])
    expect(plan.bulk.replaceGrades).toEqual([10])
    expect(plan.bulk.items).toEqual(
      expect.arrayContaining([item(10, 'mtk', 4), item(11, 'mtk', 5)]),
    )
    expect(plan.bulk.items).toHaveLength(2)
  })

  it('tingkat dikosongkan atau berisi mapel nonaktif: dihapus satu per satu', () => {
    expect(buildSavePlan(saved, { ...draftOf(saved), '11:mtk': '' })).toEqual({
      bulk: null,
      deletes: ['a3'],
    })
    // Bulk menolak mapel nonaktif, jadi tingkat 10 tidak boleh dikirim lengkap.
    expect(buildSavePlan(saved, { ...draftOf(saved), '10:ind': '' }, new Set(['mtk']))).toEqual({
      bulk: null,
      deletes: ['a2'],
    })
  })

  it('error items[i] kembali ke selnya; total per tingkat', () => {
    const items = [item(10, 'mtk', 5), item(12, 'ind', 2)]
    expect(bulkErrors({ 'items[1].subject_id': 'mapel nonaktif' }, items)).toEqual({
      '12:ind': 'mapel nonaktif',
    })
    expect(bulkErrors({ academic_year_id: 'x' }, items)).toEqual({})
    expect(gradeTotal({ '1:mtk': '9', '10:mtk': '4', '10:ind': '3', '10:x': 'abc' }, 10)).toBe(7)
  })
})

describe('matriks', () => {
  const cell = (status, allocated, assigned, teachers = []) => ({
    classId: 'c1',
    subjectId: 'mtk',
    status,
    allocated,
    assigned,
    teachers,
  })

  it.each([
    ['complete', 4, 4, 'Pas', '4/4 JP'],
    ['unassigned', 4, 0, 'Belum ada guru', '0/4 JP'],
    ['under', 4, 1, 'Kurang 3 JP', '1/4 JP'],
    ['over', 4, 6, 'Lebih 2 JP', '6/4 JP'],
    ['no_allocation', null, 2, 'Tanpa alokasi', '2 JP'],
  ])('status %s punya teks dan ikon sendiri', (status, allocated, assigned, label, hours) => {
    const c = cell(status, allocated, assigned)
    expect(pairLabel(c)).toBe(label)
    expect(pairHours(c)).toBe(hours)
    expect(pairStatus(status).icon).toMatch(/^pi pi-/)
  })

  it('sisa JP tidak negatif dan null tanpa alokasi', () => {
    expect(remainingHours(cell('under', 4, 1))).toBe(3)
    expect(remainingHours(cell('over', 4, 6))).toBe(0)
    expect(remainingHours(cell('no_allocation', null, 2))).toBeNull()
  })

  it('pasangan tanpa sel dari backend menjadi sel kosong', () => {
    const [row] = matrixRows({
      classes: [{ id: 'c1', name: 'X-1' }],
      subjects: [{ id: 'ind' }, { id: 'mtk' }],
      cells: [cell('complete', 4, 4)],
    })
    expect(row.cells.map((c) => c.status)).toEqual([null, 'complete'])
    expect(pairLabel(row.cells[0])).toBe('Tidak diajarkan')
  })

  it('label pembaca layar memuat status, JP, dan guru', () => {
    const teachers = [
      { name: 'Bu Sari', hours: 2, role: 'main' },
      { name: 'Pak Budi', hours: 1, role: 'team' },
    ]
    expect(cellAria(cell('under', 4, 3, teachers), 'X-1', 'Matematika')).toBe(
      'Matematika X-1: Kurang 1 JP, 3/4 JP. Bu Sari 2 JP, Pak Budi 1 JP (tim)',
    )
  })
})

describe('parameter SK dan skema', () => {
  it('isian kosong tidak dikirim', () => {
    const scope = { semesterId: 's1' }
    expect(
      toSkParams(
        {
          skNumber: '421/1',
          skDate: '2026-07-13',
          principalName: 'Drs. Ahmad',
          principalNip: '1968',
          city: 'Semarang',
          format: 'xlsx',
        },
        scope,
      ),
    ).toEqual({
      format: 'xlsx',
      semester_id: 's1',
      sk_number: '421/1',
      sk_date: '2026-07-13',
      principal_name: 'Drs. Ahmad',
      principal_nip: '1968',
      city: 'Semarang',
    })
    expect(toSkParams({ skNumber: null, skDate: null, format: 'pdf' }, scope)).toEqual({
      format: 'pdf',
      semester_id: 's1',
    })
  })

  it('nama berkas cadangan', () => {
    expect(exportName('sk', '2026/2027 · Ganjil', 'pdf')).toBe('sk_2026-2027-ganjil.pdf')
    expect(exportName('sk', '', 'pdf')).toBe('sk.pdf')
  })

  it('ambang atas tidak boleh di bawah ambang bawah; JP setara satu desimal', () => {
    const result = settingsSchema.safeParse({ minWeeklyHours: 24, maxWeeklyHours: 20 })
    expect(result.error.issues[0].path).toEqual(['maxWeeklyHours'])
    const duty = dutySchema.parse({ teacherId: 't1', name: 'Wali Kelas', equivalentHours: 1.25 })
    expect(duty.equivalentHours).toBe(1.3)
  })
})
