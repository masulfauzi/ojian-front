<script setup>
import Tag from 'primevue/tag'
import { actorLabel, roleLabel } from '../constants'

/** Pelaku entri; bila dilakukan lewat impersonasi, pengguna platformnya ikut ditampilkan. */
defineProps({
  log: { type: Object, required: true },
})
</script>

<template>
  <div class="cell-stack">
    <span class="cell-stack__title">{{ actorLabel(log) }}</span>
    <span v-if="log.actorRole !== 'system'" class="text-muted">{{ roleLabel(log.actorRole) }}</span>
    <Tag
      v-if="log.impersonatorId"
      severity="danger"
      icon="pi pi-user-edit"
      :value="`Dilakukan oleh ${log.impersonatorName ?? 'pengguna platform'}`"
      data-testid="audit-impersonator"
    />
  </div>
</template>
