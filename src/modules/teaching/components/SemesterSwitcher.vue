<script setup>
import Select from 'primevue/select'
import Tag from 'primevue/tag'

// Pemilih semester kerja (jurnal & jadwal mengajar). `semester` = hasil useWorkingSemester.
defineProps({
  semester: { type: Object, required: true },
  /** Ikon gembok pada tanda semester tidak aktif; matikan bila datanya tetap boleh diubah. */
  inactiveLocked: { type: Boolean, default: true },
  /** Mis. selama ada perubahan yang belum disimpan. */
  disabled: { type: Boolean, default: false },
})
</script>

<template>
  <div class="semester-switcher">
    <Select
      :model-value="semester.id.value"
      :options="semester.options.value"
      option-label="label"
      option-value="value"
      placeholder="Pilih semester"
      aria-label="Semester"
      :disabled="disabled"
      :loading="semester.calendar.loading.value"
      @update:model-value="semester.select"
    />
    <Tag
      v-if="semester.current.value && !semester.isActive.value"
      value="Bukan semester aktif"
      severity="secondary"
      :icon="inactiveLocked ? 'pi pi-lock' : 'pi pi-info-circle'"
    />
  </div>
</template>
