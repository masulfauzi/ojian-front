<script setup>
import { computed } from 'vue'
import Select from 'primevue/select'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useQueryState } from '@/shared/composables/useQueryState'
import { SchoolSelect } from '@/modules/school'
import { listPlatformLogs } from '../api/auditlog.api'
import AuditLogList from '../components/AuditLogList.vue'
import { AUDIT_FILTERS } from '../utils/filters'

const SCOPES = [{ value: 'platform', label: 'Hanya aksi platform' }]

const state = useQueryState({
  ...AUDIT_FILTERS,
  scope: { type: 'string', options: ['platform'] },
})
const { query, update } = state
const scope = computed(() => ({ schoolId: query.value.school_id, scope: query.value.scope }))
</script>

<template>
  <div class="page">
    <PageHeader
      title="Audit Log"
      description="Aksi penting di semua sekolah dan di konsol platform, terbaru dulu, dalam WIB"
    />
    <AuditLogList :fetcher="listPlatformLogs" :state="state" :scope="scope" platform>
      <template #filters>
        <div class="toolbar__filter toolbar__filter--wide">
          <SchoolSelect
            :model-value="query.school_id || null"
            placeholder="Semua sekolah"
            :disabled="Boolean(query.scope)"
            @update:model-value="(id) => update({ school_id: id ?? '', actor: '', page: 1 })"
          />
        </div>
        <Select
          class="toolbar__filter"
          :model-value="query.scope || null"
          :options="SCOPES"
          option-label="label"
          option-value="value"
          placeholder="Sekolah dan platform"
          aria-label="Filter cakupan"
          show-clear
          @update:model-value="
            (value) => update({ scope: value ?? '', ...(value ? { school_id: '' } : {}), page: 1 })
          "
        />
      </template>
    </AuditLogList>
  </div>
</template>
