<script setup>
import { computed } from 'vue'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useQueryState } from '@/shared/composables/useQueryState'
import { SchoolContextBar, useSchoolContext } from '@/modules/academic'
import { listSchoolLogs } from '../api/auditlog.api'
import AuditLogList from '../components/AuditLogList.vue'
import { AUDIT_FILTERS } from '../utils/filters'

const state = useQueryState(AUDIT_FILTERS)
const school = useSchoolContext(state)
const scope = computed(() => ({ schoolId: school.scopeId.value }))
</script>

<template>
  <div class="page">
    <PageHeader
      title="Audit Log"
      description="Aksi penting di sekolah ini, termasuk yang dilakukan tim Mulang.id, dalam WIB"
    />
    <SchoolContextBar :context="school" />
    <AuditLogList
      v-if="school.ready.value"
      :fetcher="listSchoolLogs"
      :state="state"
      :scope="scope"
    />
  </div>
</template>
