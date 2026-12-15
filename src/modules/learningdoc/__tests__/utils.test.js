import { describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { useLoader } from '@/shared/composables/useLoader'
import { docTypeSchema } from '../schemas/learningdoc.schema'
import { checkFiles, fileProblem, previewKind } from '../utils/files'
import { groupObligations, isEditable, statusView, targetLabel } from '../utils/obligations'

const MB = 1024 * 1024
const file = (name, size = 10) => ({ name, size })

describe('pemeriksaan berkas', () => {
  it('jenis mengikuti ekstensi yang diterima backend', () => {
    for (const name of [
      'a.pdf',
      'B.DOCX',
      'c.xlsx',
      'd.pptx',
      'e.jpg',
      'f.jpeg',
      'g.png',
      'h.webp',
    ])
      expect(fileProblem(file(name))).toBeNull()
    for (const name of ['a.doc', 'b.exe', 'c.pdf.zip', 'tanpa-ekstensi', 'x.constructor'])
      expect(fileProblem(file(name))).toMatch(/tidak didukung/)
  })

  it('ukuran: tepat 10 MB boleh, lebih ditolak, kosong ditolak', () => {
    expect(fileProblem(file('a.pdf', 10 * MB))).toBeNull()
    expect(fileProblem(file('a.pdf', 10 * MB + 1))).toContain('10 MB')
    expect(fileProblem(file('a.pdf', 0))).toContain('kosong')
  })

  it('jumlah: menghitung yang sudah ada, berkas tidak valid tidak memakan jatah', () => {
    const files = [file('a.exe'), file('1.pdf'), file('2.pdf'), file('3.pdf')]
    const { accepted, rejected } = checkFiles(files, 8)
    expect(accepted.map((f) => f.name)).toEqual(['1.pdf', '2.pdf'])
    expect(rejected.map((f) => f.name)).toEqual(['a.exe', '3.pdf'])
    expect(rejected[1].message).toContain('Maksimal 10 berkas')
  })

  it('pratinjau hanya PDF dan gambar', () => {
    expect(previewKind('application/pdf')).toBe('pdf')
    expect(previewKind('image/webp')).toBe('image')
    expect(previewKind('image/svg+xml')).toBeNull()
    expect(previewKind('application/vnd.ms-excel')).toBeNull()
  })
})

describe('kewajiban', () => {
  it('status: draf dibedakan dari yang belum ada berkas', () => {
    expect(statusView({ status: 'pending', fileCount: 0 }).label).toBe('Belum dikumpulkan')
    expect(statusView({ status: 'pending', fileCount: 1 }).label).toBe('Belum diajukan')
    expect(statusView({ status: 'submitted' }).label).toBe('Menunggu verifikasi')
    expect(statusView({ status: 'revision' }).label).toBe('Perlu revisi')
    expect(statusView({ status: 'approved' }).label).toBe('Diterima')
    expect(['pending', 'revision', 'submitted', 'approved'].map(isEditable)).toEqual([
      true,
      true,
      false,
      false,
    ])
  })

  it('kelompok per mapel dan tingkat, gabungan kelas tanpa duplikat', () => {
    const subject = { id: 'm', name: 'Matematika' }
    const groups = groupObligations([
      { subject, gradeLevel: 10, classes: ['X-1', 'X-2'], class: null },
      { subject, gradeLevel: 10, classes: [], class: { id: 'c', name: 'X-2' } },
      { subject, gradeLevel: 11, classes: ['XI-1'], class: null },
    ])
    expect(groups.map((g) => [g.gradeLevel, g.classes, g.items.length])).toEqual([
      [10, ['X-1', 'X-2'], 2],
      [11, ['XI-1'], 1],
    ])
    expect(targetLabel({ subject, gradeLevel: 10 })).toBe('Matematika · Tingkat 10')
    expect(targetLabel({ subject, gradeLevel: 10, class: { name: 'X-2' } })).toBe(
      'Matematika · X-2',
    )
  })
})

describe('docTypeSchema', () => {
  const base = { name: 'Prota', scope: 'subject', isRequired: true, sortOrder: 10, isActive: true }
  it('kode seperti aturan backend', () => {
    expect(docTypeSchema.safeParse({ ...base, code: 'MODUL_AJAR-1' }).success).toBe(true)
    expect(docTypeSchema.safeParse({ ...base, code: 'MODUL AJAR' }).success).toBe(false)
    expect(docTypeSchema.safeParse({ ...base, code: 'A'.repeat(31) }).success).toBe(false)
    expect(docTypeSchema.safeParse({ ...base, code: 'A', name: 'P' }).success).toBe(false)
  })
})

describe('useLoader', () => {
  it('jawaban lama tidak menimpa yang lebih baru', async () => {
    const resolvers = []
    const fetcher = vi.fn(() => new Promise((resolve) => resolvers.push(resolve)))
    const { data, loading, load } = useLoader(fetcher)
    load()
    load()
    resolvers[1]('baru')
    await flushPromises()
    resolvers[0]('lama')
    await flushPromises()
    expect(data.value).toBe('baru')
    expect(loading.value).toBe(false)
  })
})
