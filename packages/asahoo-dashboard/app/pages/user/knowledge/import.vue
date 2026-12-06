<script setup lang="ts">
import { useToastStore } from '~~/packages/base/app/stores/toast'
definePageMeta({ middleware: 'user-auth', layout: 'user' })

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
    const res: any = await $fetch('/api/user/import', {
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

  excelParsed.value = null
  excelSummary.value = null
  excelResult.value = null
  isParsingExcel.value = true

  try {
    const formData = new FormData()
    formData.append('file', file)
    const res: any = await $fetch('/api/user/knowledge/import/excel', {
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
    const res: any = await $fetch('/api/user/import', {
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
  excelParsed.value = null
  excelSummary.value = null
  excelResult.value = null
}
</script>

<template>
  <div class="space-y-4">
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
          از این بخش می‌توانید اطلاعات دانش را به صورت Markdown وارد کنید.
        </p>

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
          فایل اکسل نمونه را آپلود کنید تا اطلاعات آن به صورت خودکار به دانش ربات اضافه شود.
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
  </div>
</template>