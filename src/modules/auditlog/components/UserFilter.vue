<script setup>
import { onMounted, ref, watch } from 'vue'
import Select from 'primevue/select'
import { useDebounceFn } from '@/shared/composables/useDebounce'
import { listUsers } from '@/modules/user'

/** Filter pengguna dengan pencarian di server. v-model: ID pengguna atau ''. */
const model = defineModel({ type: String, default: '' })
const props = defineProps({
  label: { type: String, required: true },
  schoolId: { type: String, default: null },
  roleId: { type: String, default: null },
  /** Nama pengguna terpilih bila diketahui dari tempat lain (mis. detail entri). */
  selectedName: { type: String, default: '' },
})

const users = ref([])
const loading = ref(false)
let seq = 0

async function search(term = '') {
  const current = ++seq
  loading.value = true
  try {
    const { items } = await listUsers({
      search: term,
      schoolId: props.schoolId,
      roleId: props.roleId,
      limit: 20,
    })
    if (current === seq) users.value = items.map((u) => ({ value: u.id, label: u.name }))
  } catch {
    if (current === seq) users.value = []
  } finally {
    if (current === seq) loading.value = false
  }
}
const onFilter = useDebounceFn((event) => search(event.value), 300)
onMounted(search)
watch(
  () => [props.schoolId, props.roleId],
  () => search(),
)

// Pengguna terpilih tetap tampil walau tidak ada di hasil pencarian.
const options = () =>
  model.value && !users.value.some((u) => u.value === model.value)
    ? [{ value: model.value, label: props.selectedName || 'Pengguna terpilih' }, ...users.value]
    : users.value
</script>

<template>
  <Select
    class="toolbar__filter"
    :model-value="model || null"
    :options="options()"
    option-label="label"
    option-value="value"
    :placeholder="label"
    :aria-label="label"
    :loading="loading"
    show-clear
    filter
    filter-placeholder="Cari nama"
    empty-filter-message="Pengguna tidak ditemukan"
    reset-filter-on-hide
    @filter="onFilter"
    @update:model-value="(value) => (model = value ?? '')"
  />
</template>
