<script setup>
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Message from 'primevue/message'
import Select from 'primevue/select'
import { PAIR_COMPLETE, PAIR_STATUSES } from '../constants'
import PairStatusTag from './PairStatusTag.vue'

/** Laporan mapel-kelas yang belum beres, dari `GET /teaching-assignments/validation`. */
const props = defineProps({
  /** { summary, items } */
  report: { type: Object, required: true },
  loading: { type: Boolean, default: false },
  /** Boleh mengubah tugas mengajar; selain itu tombol hanya membuka daftar gurunya. */
  editable: { type: Boolean, default: false },
})
defineEmits(['select'])

const actionLabel = computed(() => (props.editable ? 'Atur guru' : 'Lihat guru'))
const status = ref(null)
const problems = PAIR_STATUSES.filter((s) => s.value !== PAIR_COMPLETE)
const options = computed(() =>
  problems.map((s) => ({
    value: s.value,
    label: `${s.label} (${props.report.summary[s.value] ?? 0})`,
  })),
)
const items = computed(() =>
  props.report.items
    .filter((item) => !status.value || item.status === status.value)
    .map((item) => ({ ...item, key: `${item.class.id}:${item.subject.id}` })),
)
</script>

<template>
  <div class="form-stack">
    <div class="stat-grid">
      <div v-for="s in PAIR_STATUSES" :key="s.value" class="stat-card">
        <span class="stat-card__label"><i :class="s.icon" aria-hidden="true" /> {{ s.label }}</span>
        <span class="stat-card__value" :data-testid="`validation-${s.value}`">{{
          report.summary[s.value]
        }}</span>
      </div>
    </div>
    <Message v-if="!loading && !report.summary.pairs" severity="info" :closable="false">
      Belum ada yang bisa diperiksa. Isi struktur kurikulum dan kelas terlebih dahulu.
    </Message>
    <Message v-else-if="!loading && !report.items.length" severity="success" :closable="false">
      Semua mapel di semua kelas sudah punya guru dengan JP sesuai alokasi.
    </Message>
    <template v-else>
      <div class="toolbar">
        <Select
          v-model="status"
          class="toolbar__filter--wide"
          :options="options"
          option-label="label"
          option-value="value"
          placeholder="Semua masalah"
          aria-label="Filter status"
          show-clear
        />
      </div>
      <DataTable
        :value="items"
        :loading="loading"
        data-key="key"
        :rows="25"
        :paginator="items.length > 25"
        striped-rows
        scrollable
      >
        <template #empty>Tidak ada mapel-kelas dengan status ini.</template>
        <Column header="Kelas">
          <template #body="{ data }">{{ data.class.name }}</template>
        </Column>
        <Column header="Mata pelajaran">
          <template #body="{ data }">{{ data.subject.name }}</template>
        </Column>
        <Column header="Alokasi">
          <template #body="{ data }">{{
            data.allocated === null ? '-' : `${data.allocated} JP`
          }}</template>
        </Column>
        <Column header="Terbagi">
          <template #body="{ data }">{{ data.assigned }} JP · {{ data.teachers }} guru</template>
        </Column>
        <Column header="Status">
          <template #body="{ data }"><PairStatusTag :pair="data" /></template>
        </Column>
        <Column>
          <template #header><span class="visually-hidden">Aksi</span></template>
          <template #body="{ data }">
            <Button
              :label="actionLabel"
              size="small"
              severity="secondary"
              outlined
              :aria-label="`${actionLabel} ${data.subject.name} ${data.class.name}`"
              @click="$emit('select', data)"
            />
          </template>
        </Column>
      </DataTable>
    </template>
  </div>
</template>
