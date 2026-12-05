<script setup lang="ts">
import { useToastStore } from '~~/packages/base/app/stores/toast'
definePageMeta({ middleware: ['authenticated'], layout: 'admin' })

useHead(() => ({ title: 'ورود اطلاعات' }))

const toastStore = useToastStore()
const formatGuide = `## Format راهنما

# ورود اطلاعات

## Types
- **name**: description

## Records: type_name
- **title**: description | key: value

## Relations
- source → target: relation_type
`

const markdown = ref('')
const isImporting = ref(false)
const importResult = ref<any>(null)

async function importKnowledge() {
  if (isImporting.value || !markdown.value.trim()) return
  isImporting.value = true
  importResult.value = null

  try {
    // Find first user with an active bot to proxy through
    const users: any[] = await $fetch('/api/admin/users')
    const activeUser = users.find((u: any) => u.deployment_status === 'active')
    if (!activeUser) {
      toastStore.push('هیچ کاربر با ربات فعال یافت نشد', 'error')
      return
    }

    const res: any = await $fetch(`/api/admin/users/${activeUser.id}/bot/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: markdown.value,
    })
    importResult.value = res.imported || res
    toastStore.push('اطلاعات با موفقیت ورود شد', 'success')
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    isImporting.value = false
  }
}
</script>

<template>
  <AdminPage>
    <AdminCard title="ورود اطلاعات دانش">
      <p class="text-sm opacity-60 mb-3">
        از این بخش می‌توانید اطلاعات دانش را به صورت bulk وارد کنید.
        فرمت Markdown زیر را به یک مدل هوش مصنوعی بدهید تا اطلاعات شما را به این فرمت تبدیل کند.
      </p>

      <details class="mb-3">
        <summary class="cursor-pointer font-bold">راهنمای فرمت</summary>
        <pre class="p-3 bg-base-200 rounded text-xs overflow-x-auto" dir="ltr">{{ formatGuide }}</pre>
        <div class="divider" />
        <p class="text-sm">مثال:</p>
        <pre class="p-3 bg-base-200 rounded text-xs overflow-x-auto" dir="ltr"># Knowledge Import

## Types
- **doctor**: Medical professionals
- **service**: Dental services

## Records: doctor
- **Dr. Ahmad Rezai**: General dentist | contact: 021-12345678 | hours: Sat-Wed 9-5

## Records: service
- **Teeth Cleaning**: Professional cleaning | price: 500,000 IRR | duration: 45 min

## Relations
- Dr. Ahmad Rezai → Teeth Cleaning: performs</pre>
      </details>

      <AdminUiTextarea
        v-model="markdown"
        label="متن Markdown"
        placeholder="متن Markdown را اینجا بچسبانید..."
        rows="15"
      />

      <div class="flex gap-2 mt-2">
        <button class="btn btn-primary" :disabled="isImporting || !markdown.trim()" @click="importKnowledge">
          {{ isImporting ? 'در حال ورود...' : 'ورود اطلاعات' }}
        </button>
      </div>

      <div v-if="importResult" class="mt-4 p-3 bg-base-200 rounded">
        <h3 class="font-bold">نتیجه ورود</h3>
        <ul class="list-disc mt-2">
          <li>انواع: {{ importResult.types || 0 }}</li>
          <li>رکوردها: {{ importResult.records || 0 }}</li>
          <li>رابطه‌ها: {{ importResult.relations || 0 }}</li>
        </ul>
        <div v-if="importResult.errors?.length" class="mt-2">
          <p class="font-bold text-error">خطاها:</p>
          <ul class="list-disc">
            <li v-for="err in importResult.errors" class="text-error">{{ err }}</li>
          </ul>
        </div>
      </div>
    </AdminCard>
  </AdminPage>
</template>