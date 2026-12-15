<script setup>
import { computed, ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Message from 'primevue/message'
import FormSelect from '@/shared/components/form/FormSelect.vue'
import FormTextarea from '@/shared/components/form/FormTextarea.vue'
import { useNotify } from '@/shared/composables/useNotify'
import { useServerErrors } from '@/shared/composables/useServerErrors'
import { ROLE_SCHOOL_ADMIN, useAuthStore } from '@/modules/auth'
import { listRoleOptions } from '@/modules/role'
import { listUsers } from '@/modules/user'
import { impersonateSchema } from '../schemas/platform.schema'

/** Masuk sebagai admin sekolah. Perpindahan halaman dan banner diurus layout dan auth store. */
const visible = defineModel('visible', { type: Boolean, default: false })
const props = defineProps({
  /** { id, name } */
  school: { type: Object, required: true },
})

const auth = useAuthStore()
const notify = useNotify()
const form = useForm({ validationSchema: toTypedSchema(impersonateSchema) })
const applyServerErrors = useServerErrors(form)

const admins = ref([])
const loading = ref(false)
const loadError = ref(null)
const options = computed(() =>
  admins.value.map((u) => ({ value: u.id, label: `${u.name} (${u.email ?? u.username})` })),
)

async function loadAdmins() {
  loading.value = true
  loadError.value = null
  admins.value = []
  try {
    const role = (await listRoleOptions(props.school.id)).find(
      (r) => r.code === ROLE_SCHOOL_ADMIN && !r.schoolId,
    )
    if (role) {
      const { items } = await listUsers({
        schoolId: props.school.id,
        roleId: role.id,
        isActive: true,
        limit: 100,
      })
      admins.value = items
    }
    if (admins.value.length === 1) form.setFieldValue('userId', admins.value[0].id, false)
  } catch (error) {
    loadError.value = error
  } finally {
    loading.value = false
  }
}

watch(
  visible,
  (open) => {
    if (!open) return
    form.resetForm({ values: { userId: null, reason: '' } })
    loadAdmins()
  },
  { immediate: true },
)

const onSubmit = form.handleSubmit(async (values) => {
  try {
    await auth.impersonate({ schoolId: props.school.id, ...values })
    visible.value = false
  } catch (error) {
    if (!applyServerErrors(error)) notify.error(error)
  }
})
</script>

<template>
  <Dialog
    v-model:visible="visible"
    :header="`Masuk sebagai admin ${school.name}`"
    :style="{ width: 'min(32rem, calc(100vw - 2rem))' }"
    :closable="!form.isSubmitting.value"
    modal
  >
    <form id="impersonate-form" class="form-stack" novalidate @submit="onSubmit">
      <Message severity="warn" :closable="false">
        Anda akan bekerja dengan hak admin sekolah ini selama waktu terbatas. Alasan dan setiap
        perubahan dicatat di audit log, yang juga dapat dibaca sekolah.
      </Message>
      <Message v-if="loadError" severity="error" :closable="false">{{ loadError.message }}</Message>
      <Message
        v-else-if="!loading && !admins.length"
        severity="error"
        :closable="false"
        data-testid="impersonate-empty"
      >
        Sekolah ini tidak punya akun admin sekolah yang aktif.
      </Message>
      <FormSelect
        v-else
        name="userId"
        label="Admin sekolah"
        :options="options"
        :placeholder="loading ? 'Memuat…' : 'Pilih admin'"
        :disabled="loading"
        filter
        required
      />
      <FormTextarea
        name="reason"
        label="Alasan"
        placeholder="Mis. membantu mengatur semester, tiket #123"
        hint="Minimal 5 karakter."
        required
      />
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
          form="impersonate-form"
          label="Masuk sebagai admin"
          icon="pi pi-sign-in"
          severity="danger"
          data-testid="impersonate-submit"
          :loading="form.isSubmitting.value"
          :disabled="!admins.length || form.isSubmitting.value"
        />
      </div>
    </template>
  </Dialog>
</template>
