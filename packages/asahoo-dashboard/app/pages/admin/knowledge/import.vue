<script setup lang="ts">
import { useToastStore } from '~~/packages/base/app/stores/toast'
definePageMeta({ middleware: ['authenticated'], layout: 'admin' })

useHead(() => ({ title: 'ورود اطلاعات' }))

const toastStore = useToastStore()

// ── Tab state ──
const activeTab = ref<'markdown' | 'excel'>('markdown')

// ── Markdown import ──
const markdown = ref('')
const markdownResult = ref<any>(null)
const isImportingMd = ref(false)

async function importMarkdown() {
  if (isImportingMd.value || !markdown.value.trim()) return
  isImportingMd.value = true
  markdownResult.value = null

  try {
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
    markdownResult.value = res.imported || res
    toastStore.push('اطلاعات با موفقیت وارد شد', 'success')
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    isImportingMd.value = false
  }
}

// ── Excel import ──
const excelFile = ref<File | null>(null)
const excelParsed = ref<any>(null)
const excelSummary = ref<any>(null)
const isParsingExcel = ref(false)
const isImportingExcel = ref(false)
const excelResult = ref<any>(null)

async function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  if (!input.files || input.files.length === 0) return

  const file = input.files[0]
  if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
    toastStore.push('لطفاً فایل اکسل با فرمت .xlsx انتخاب کنید', 'error')
    return
  }

  excelFile.value = file
  excelParsed.value = null
  excelSummary.value = null
  excelResult.value = null
  isParsingExcel.value = true

  try {
    const formData = new FormData()
    formData.append('file', file)
    const res: any = await $fetch('/api/admin/knowledge/import/excel', {
      method: 'POST',
      body: formData,
    })
    if (res.ok) {
      excelParsed.value = res.data
      excelSummary.value = res.summary
    } else {
      toastStore.push('خطا در پردازش فایل', 'error')
    }
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    isParsingExcel.value = false
  }
}

async function importExcel() {
  if (isImportingExcel.value || !excelParsed.value) return
  isImportingExcel.value = true
  excelResult.value = null

  try {
    const users: any[] = await $fetch('/api/admin/users')
    const activeUser = users.find((u: any) => u.deployment_status === 'active')
    if (!activeUser) {
      toastStore.push('هیچ کاربر با ربات فعال یافت نشد', 'error')
      return
    }

    const res: any = await $fetch(`/api/admin/users/${activeUser.id}/bot/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: excelParsed.value,
    })
    excelResult.value = res.imported || res
    toastStore.push('اطلاعات با موفقیت وارد شد', 'success')
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    isImportingExcel.value = false
  }
}

function resetExcel() {
  excelFile.value = null
  excelParsed.value = null
  excelSummary.value = null
  excelResult.value = null
}
</script>

<template>
  <AdminPage>
    <AdminCard title="ورود اطلاعات دانش">
      <!-- Tabs -->
      <div class="tabs tabs-box mb-4">
        <button
          class="tab tab-sm"
          :class="{ 'tab-active': activeTab === 'markdown' }"
          @click="activeTab = 'markdown'"
        >
          <i class="fa-solid fa-markdown ml-1" /> مارک‌داون
        </button>
        <button
          class="tab tab-sm"
          :class="{ 'tab-active': activeTab === 'excel' }"
          @click="activeTab = 'excel'"
        >
          <i class="fa-solid fa-file-excel ml-1" /> اکسل
        </button>
      </div>

      <!-- ─── Markdown tab ─── -->
      <div v-if="activeTab === 'markdown'" class="space-y-3">
        <p class="text-sm opacity-60">
          از این بخش می‌توانید اطلاعات دانش را به صورت bulk وارد کنید.
          فرمت Markdown زیر را به یک مدل هوش مصنوعی بدهید تا اطلاعات شما را به این فرمت تبدیل کند.
        </p>

        <details class="mb-3">
          <summary class="cursor-pointer font-bold">راهنمای فرمت (برای ارسال به مدل هوش مصنوعی)</summary>
          <div class="p-3 bg-base-200 rounded text-xs overflow-x-auto" dir="ltr">
            <p class="font-bold mb-2">این پرامپت را به یک مدل هوش مصنوعی بدهید تا اطلاعات شما را به فرمت مناسب تبدیل کند:</p>
            <pre class="mt-2 whitespace-pre-wrap">I have business knowledge data that needs to be organized into a structured format for import into a knowledge base system. Please convert my information into the exact Markdown format below.

## Format Specification

The format has three sections: Types, Records, and Relations.

### 1. Types (knowledge categories)
Each type represents a category of information. You can also specify icon and sort order:
```markdown
## Types
- **category_name**: Brief description | icon: icon_name | sort: 1
```

### 2. Records (knowledge entries)
Each record belongs to a type. Use `## Records: category_name` as the heading:
```markdown
## Records: category_name
- **Title**: Description | key: value | key2: value2
```

### 3. Relations (connections between records)
```markdown
## Relations
- Source Title → Target Title: relation_type
```

## Rules
- Types MUST be defined BEFORE their records
- Record titles should be unique
- Relations reference record titles (matched automatically)
- Valid relation types: provided_by, priced_at, related, performs, located_at, belongs_to, works_at, offers

## Example

```markdown
# Knowledge Import

## Types
- **doctor**: Medical professionals | icon: users | sort: 1
- **service**: Services offered | icon: briefcase | sort: 2

## Records: doctor
- **Dr. Ahmad**: General dentist | specialty: general | experience: 10 years
- **Dr. Sara**: Orthodontist | specialty: braces | experience: 8 years

## Records: service
- **Teeth Cleaning**: Professional cleaning | price: 500,000 IRR | duration: 45 min

## Relations
- Dr. Ahmad → Teeth Cleaning: provided_by
```

Now here is my raw information. Please convert it into the format above:

[RAW INFORMATION HERE]</pre>
          </div>
        </details>

        <AdminUiTextarea
          v-model="markdown"
          label="متن Markdown"
          placeholder="متن Markdown را اینجا بچسبانید..."
          rows="12"
        />

        <div class="flex gap-2">
          <button class="btn btn-primary" :disabled="isImportingMd || !markdown.trim()" @click="importMarkdown">
            {{ isImportingMd ? 'در حال ورود...' : 'ورود اطلاعات' }}
          </button>
        </div>

        <div v-if="markdownResult" class="p-3 bg-base-200 rounded">
          <h3 class="font-bold">نتیجه ورود</h3>
          <ul class="list-disc mt-2">
            <li>انواع: {{ markdownResult.types || 0 }}</li>
            <li>رکوردها: {{ markdownResult.records || 0 }}</li>
            <li>رابطه‌ها: {{ markdownResult.relations || 0 }}</li>
          </ul>
          <div v-if="markdownResult.errors?.length" class="mt-2">
            <p class="font-bold text-error">خطاها:</p>
            <ul class="list-disc">
              <li v-for="err in markdownResult.errors" class="text-error">{{ err }}</li>
            </ul>
          </div>
        </div>
      </div>

      <!-- ─── Excel tab ─── -->
      <div v-if="activeTab === 'excel'" class="space-y-3">
        <p class="text-sm opacity-60">
          فایل اکسل نمونه را از پوشه <code>test-data/knowledge-import-example.xlsx</code> دانلود کنید،
          آن را با اطلاعات خود پر کنید و در اینجا آپلود نمایید.
        </p>

        <div v-if="!excelParsed" class="border-2 border-dashed border-base-300 rounded-lg p-6 text-center">
          <input
            type="file"
            accept=".xlsx,.xls"
            class="file-input file-input-bordered w-full max-w-xs"
            @change="onFileSelected"
          />
          <p v-if="isParsingExcel" class="mt-2 text-sm opacity-60">در حال پردازش فایل...</p>
        </div>

        <div v-else class="space-y-4">
          <div class="p-3 bg-base-200 rounded">
            <h3 class="font-bold">خلاصه فایل</h3>
            <ul class="list-disc mt-2">
              <li>انواع: {{ excelSummary?.types || 0 }}</li>
              <li>رکوردها: {{ excelSummary?.records || 0 }}</li>
              <li>رابطه‌ها: {{ excelSummary?.relations || 0 }}</li>
            </ul>
          </div>

          <div class="flex gap-2">
            <button class="btn btn-primary" :disabled="isImportingExcel" @click="importExcel">
              {{ isImportingExcel ? 'در حال ورود...' : 'تأیید و ورود اطلاعات' }}
            </button>
            <button class="btn btn-ghost" @click="resetExcel">
              انتخاب فایل دیگر
            </button>
          </div>

          <div v-if="excelResult" class="p-3 bg-base-200 rounded">
            <h3 class="font-bold">نتیجه ورود</h3>
            <ul class="list-disc mt-2">
              <li>انواع: {{ excelResult.types || 0 }}</li>
              <li>رکوردها: {{ excelResult.records || 0 }}</li>
              <li>رابطه‌ها: {{ excelResult.relations || 0 }}</li>
            </ul>
            <div v-if="excelResult.errors?.length" class="mt-2">
              <p class="font-bold text-error">خطاها:</p>
              <ul class="list-disc">
                <li v-for="err in excelResult.errors" class="text-error">{{ err }}</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </AdminCard>
  </AdminPage>
</template>