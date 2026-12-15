<script setup>
import { computed, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import FormInputNumber from '@/shared/components/form/FormInputNumber.vue'
import FormSelect from '@/shared/components/form/FormSelect.vue'
import FormTextarea from '@/shared/components/form/FormTextarea.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { MAX_HOURS, MIN_HOURS, ROLE_MAIN, ROLE_OPTIONS } from '../constants'
import { assignmentSchema } from '../schemas/administration.schema'
import { domainErrors } from '../utils/errors'

const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** null = tambah; objek penugasan = ubah (kelas dan mapel tidak dapat diubah). */
  assignment: { type: Object, default: null },
  /** Isian awal saat tambah. `classId` + `subjectId` dari matriks mengunci kelas dan mapel. */
  initial: { type: Object, default: () => ({}) },
  teacherOptions: { type: Array, default: () => [] },
  classOptions: { type: Array, default: () => [] },
  subjectOptions: { type: Array, default: () => [] },
  hoursHint: { type: String, default: '' },
  submit: { type: Function, required: true },
})

const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(assignmentSchema) })
const applyServerErrors = useServerErrors(form, domainErrors)

const pairLocked = computed(
  () => Boolean(props.assignment) || Boolean(props.initial.classId && props.initial.subjectId),
)

/** Guru/kelas/mapel penugasan lama bisa sudah tidak ada di pilihan (nonaktif): tetap tampil. */
const withCurrent = (options, current) =>
  current && !options.some((o) => o.value === current.id)
    ? [{ value: current.id, label: current.name }, ...options]
    : options
const teachers = computed(() =>
  withCurrent(
    props.teacherOptions.map((t) => ({
      value: t.value,
      label: t.username ? `${t.label} (${t.username})` : t.label,
    })),
    props.assignment?.teacher,
  ),
)
const classes = computed(() =>
  withCurrent(props.classOptions, props.assignment?.class ?? props.initial.classroom),
)
const subjects = computed(() =>
  withCurrent(props.subjectOptions, props.assignment?.subject ?? props.initial.subject),
)

watch(visible, (open) => {
  if (!open) return
  const a = props.assignment
  form.resetForm({
    values: a
      ? {
          teacherId: a.teacher.id,
          classId: a.class.id,
          subjectId: a.subject.id,
          hoursPerWeek: a.hoursPerWeek,
          role: a.role,
          notes: a.notes,
        }
      : {
          teacherId: props.initial.teacherId ?? null,
          classId: props.initial.classId ?? null,
          subjectId: props.initial.subjectId ?? null,
          hoursPerWeek: props.initial.hoursPerWeek ?? null,
          role: props.initial.role ?? ROLE_MAIN,
          notes: '',
        },
  })
})

const onSubmit = form.handleSubmit(async (values) => {
  try {
    await props.submit(values)
    visible.value = false
  } catch (error) {
    if (!applyServerErrors(error)) notify.error(error)
  }
})
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="assignment ? 'Ubah tugas mengajar' : 'Tambah tugas mengajar'"
    :style="{ width: 'min(36rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="assignment-form" class="form-grid" novalidate @submit="onSubmit">
      <FormSelect
        class="form-grid__full"
        name="teacherId"
        label="Guru"
        :options="teachers"
        placeholder="Pilih guru"
        :hint="teacherOptions.length ? '' : 'Daftar guru kosong atau tidak dapat diakses.'"
        filter
        required
      />
      <FormSelect
        name="classId"
        label="Kelas"
        :options="classes"
        placeholder="Pilih kelas"
        :disabled="pairLocked"
        filter
        required
      />
      <FormSelect
        name="subjectId"
        label="Mata pelajaran"
        :options="subjects"
        placeholder="Pilih mapel"
        :disabled="pairLocked"
        filter
        required
      />
      <FormInputNumber
        name="hoursPerWeek"
        label="JP per minggu"
        :min="MIN_HOURS"
        :max="MAX_HOURS"
        :hint="hoursHint"
        required
      />
      <FormSelect
        name="role"
        label="Peran"
        :options="ROLE_OPTIONS"
        hint="Satu guru utama per mapel dan kelas."
        required
      />
      <FormTextarea class="form-grid__full" name="notes" label="Catatan" :rows="2" />
    </form>
    <template #footer>
      <div class="dialog-footer">
        <Button
          label="Batal"
          severity="secondary"
          outlined
          :disabled="form.isSubmitting.value"
          @click="visible = false"
        />
        <Button
          type="submit"
          form="assignment-form"
          :label="assignment ? 'Simpan' : 'Tambah'"
          icon="pi pi-check"
          :loading="form.isSubmitting.value"
          :disabled="form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
