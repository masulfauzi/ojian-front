<script setup>
import Tag from 'primevue/tag'
import { pairLabel, pairStatus } from '../utils/matrix'

/** Status JP satu mapel-kelas: ikon + teks (mis. "Kurang 2 JP"). */
defineProps({
  /** { status, allocated, assigned } */
  pair: { type: Object, required: true },
})
</script>

<template>
  <Tag
    :value="pairLabel(pair)"
    :icon="pairStatus(pair.status).icon"
    :severity="pairStatus(pair.status).severity"
  />
</template>
