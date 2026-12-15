import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/modules/auth'
import { listTeacherOptions } from '../api/classroom.api'

// Sama dengan `teacherOptionMenus` di backend: hak lihat salah satunya sudah cukup.
const MENUS = [
  'classes',
  'teaching_assignments',
  'additional_duties',
  'teaching_schedules',
  'journal_reports',
]

/**
 * Guru aktif di sekolah, dimuat setelah sekolah diketahui (`ready`). `available` bernilai false bila
 * role aktif tidak berhak atau daftarnya gagal dimuat; form menonaktifkan pilihan guru.
 */
export function useTeacherOptions(scopeId, ready) {
  const auth = useAuthStore()
  const allowed = computed(() => MENUS.some((code) => auth.can(code)))
  const failed = ref(false)
  const available = computed(() => allowed.value && !failed.value)
  const teachers = ref([])
  const loading = ref(false)
  let seq = 0

  async function load() {
    const current = ++seq
    failed.value = false
    if (!allowed.value || !ready.value) {
      teachers.value = []
      loading.value = false
      return
    }
    loading.value = true
    try {
      const items = await listTeacherOptions({ schoolId: scopeId.value })
      if (current === seq) teachers.value = items
    } catch {
      if (current !== seq) return
      teachers.value = []
      failed.value = true
    } finally {
      if (current === seq) loading.value = false
    }
  }

  watch([scopeId, ready], load, { immediate: true })

  return { teachers, loading, available, reload: load }
}
