<script setup>
import { computed } from 'vue'
import { formatNumber } from '@/shared/utils/format'
import { STATUS_DRAFT } from '../constants'
import { formatRupiah } from '../utils/bill'

const props = defineProps({
  event: { type: Object, required: true },
})

const isDraft = computed(() => props.event.status === STATUS_DRAFT)
const stats = computed(() => {
  const s = props.event.summary
  if (!s) return []
  return [
    { key: 'classes', label: 'Kelas sasaran', value: formatNumber(s.targetClasses) },
    { key: 'students', label: 'Siswa aktif', value: formatNumber(s.activeStudents) },
    { key: 'registered', label: 'Terdaftar', value: formatNumber(s.registered) },
    { key: 'paid', label: 'Dibayar', value: formatNumber(s.paid) },
    // Draf belum punya daftar peserta, jadi semua siswa akan terhitung "belum terdaftar".
    ...(isDraft.value
      ? []
      : [{ key: 'unregistered', label: 'Belum terdaftar', value: formatNumber(s.unregistered) }]),
    { key: 'schedules', label: 'Jadwal', value: formatNumber(s.schedules) },
    { key: 'price', label: 'Harga per peserta', value: formatRupiah(s.pricePerParticipant) },
    {
      key: 'amount',
      // Terdaftar × harga terkunci; tagihan sebenarnya (termasuk tambahan) ada di tab Tagihan.
      label: 'Perkiraan tagihan',
      value: formatRupiah(s.estimatedAmount),
    },
  ]
})
</script>

<template>
  <div class="promotion-stats" data-testid="event-summary">
    <div v-for="stat in stats" :key="stat.key" :data-testid="`summary-${stat.key}`">
      <span>{{ stat.label }}</span>
      <strong>{{ stat.value }}</strong>
    </div>
  </div>
</template>
