<script setup lang="ts">
import { useToastStore } from '~~/packages/base/app/stores/toast'
definePageMeta({ middleware: ['authenticated'], layout: 'admin' })
useHead(() => ({ title: 'جزئیات کاربر' }))

const toastStore = useToastStore()
const route = useRoute()
const userId = computed(() => Number(route.params.id))

// ── Active tab ──
const activeTab = ref<'stats' | 'conversations' | 'bot-settings' | 'user-settings' | 'import'>('stats')

// ── User info — fetch all users and find by id ──
const { data: allUsers, status: userStatus } = await useFetch('/api/admin/users', {
  default: () => [],
})
const userInfo = computed(() => (allUsers.value as any[]).find((u) => u.id === userId.value) || null)

// ── Bot stats (message counts) ──
const { data: msgCounts } = await useFetch(
  () => `/api/admin/users/${userId.value}/bot/conversations/counts`,
  { default: () => ({ received: 0, responded: 0, telegram: { received: 0, responded: 0 }, instagram: { received: 0, responded: 0 } }) },
)

// ── Bot settings ──
interface BotSettings {
  model: string
  admin_telegram_enabled: boolean
  admin_instagram_enabled: boolean
  telegram_enabled: boolean
  instagram_enabled: boolean
  telegram_bot_token: string
  manager_group_id: string
  openrouter_api_key: string
}
const { data: botSettings, refresh: refreshSettings, status: settingsStatus } = await useFetch<BotSettings>(
  () => `/api/admin/users/${userId.value}/bot/bot/settings`,
  { default: () => ({ model: '', admin_telegram_enabled: false, admin_instagram_enabled: false, telegram_enabled: false, instagram_enabled: false, telegram_bot_token: '', manager_group_id: '', openrouter_api_key: '' }) },
)

// ── Conversations ──
interface Conversation {
  id: number
  platform: 'telegram' | 'instagram'
  external_user_id: string
  message_count: number
  first_message_at: string
  last_message_at: string
}
interface Message {
  id: number
  role: 'user' | 'assistant'
  content: string
  created_at: string
}
interface ConversationsResponse {
  records: Conversation[]
  total: number
}
const conversationsPage = ref(1)
const conversationsSearch = ref('')
const conversationsPlatform = ref('')
const conversationsDateFrom = ref('')
const conversationsDateTo = ref('')
const perPage = 20

const conversationsQuery = computed(() => {
  const params = new URLSearchParams()
  params.set('page', String(conversationsPage.value))
  params.set('limit', String(perPage))
  if (conversationsPlatform.value) params.set('platform', conversationsPlatform.value)
  if (conversationsSearch.value) params.set('search', conversationsSearch.value)
  if (conversationsDateFrom.value) params.set('date_from', conversationsDateFrom.value)
  if (conversationsDateTo.value) params.set('date_to', conversationsDateTo.value)
  return params.toString()
})

const { data: conversations, refresh: refreshConversations, status: convStatus } = await useFetch<ConversationsResponse>(
  () => `/api/admin/users/${userId.value}/bot/conversations?${conversationsQuery.value}`,
  { default: () => ({ records: [], total: 0 }) },
)

const totalPages = computed(() => Math.ceil((conversations.value?.total ?? 0) / perPage) || 1)

function goToConvPage(p: number) {
  conversationsPage.value = p
}

function applyConvFilters() {
  conversationsPage.value = 1
}

// ── Usage ──
const { data: usage } = await useFetch(
  () => `/api/admin/users/${userId.value}/bot/usage`,
  { default: () => ({}) },
)

// ── Usage computed ──
const totalTokens = computed(() => (usage.value as any)?.total_tokens ?? 0)
const totalCost = computed(() => (usage.value as any)?.total_cost ?? 0)
const modelsUsed = computed(() => {
  const m = (usage.value as any)?.models
  if (Array.isArray(m)) return m.join('، ')
  if (typeof m === 'string') return m
  return '---'
})

// ── Form for bot settings ──
const form = reactive({
  model: '',
  admin_telegram_enabled: false,
  admin_instagram_enabled: false,
  telegram_bot_token: '',
  manager_group_id: '',
  openrouter_api_key: '',
})

watch(botSettings, (val) => {
  if (val) {
    form.model = val.model || ''
    form.admin_telegram_enabled = val.admin_telegram_enabled ?? false
    form.admin_instagram_enabled = val.admin_instagram_enabled ?? false
    form.telegram_bot_token = val.telegram_bot_token || ''
    form.manager_group_id = val.manager_group_id || ''
    form.openrouter_api_key = val.openrouter_api_key || ''
  }
}, { immediate: true })

const saving = ref(false)

async function saveSettings() {
  if (saving.value) return
  saving.value = true
  try {
    await $fetch(`/api/admin/users/${userId.value}/bot/bot/settings`, {
      method: 'POST',
      body: {
        model: form.model,
        admin_telegram_enabled: form.admin_telegram_enabled,
        admin_instagram_enabled: form.admin_instagram_enabled,
        telegram_bot_token: form.telegram_bot_token || undefined,
        manager_group_id: form.manager_group_id,
        openrouter_api_key: form.openrouter_api_key || undefined,
      },
    })
    toastStore.push('تنظیمات با موفقیت ذخیره شد', 'success')
    await refreshSettings()
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    saving.value = false
  }
}

// ── Conversation helpers ──
const platformOptions = [
  { key: 'همه', value: '' },
  { key: 'تلگرام', value: 'telegram' },
  { key: 'اینستاگرام', value: 'instagram' },
]

function platformBadgeClass(p: string) {
  if (p === 'telegram') return 'badge-info'
  if (p === 'instagram') return 'badge-error'
  return 'badge-ghost'
}

function platformLabel(p: string) {
  if (p === 'telegram') return 'تلگرام'
  if (p === 'instagram') return 'اینستاگرام'
  return p
}

function formatDate(d: string) {
  if (!d) return '---'
  return new Date(d).toLocaleDateString('fa-IR')
}

function formatMsgTime(d: string) {
  if (!d) return '---'
  return new Date(d).toLocaleString('fa-IR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ── Modal (messages) ──
const modalConvId = ref<number | null>(null)
const modalConversation = computed(() =>
  conversations.value.records.find((r) => r.id === modalConvId.value) ?? null,
)
const messagesMap = ref<Record<number, Message[]>>({})
const messagesLoading = ref(false)
const modalRef = ref<HTMLDialogElement | null>(null)

async function openModal(id: number) {
  modalConvId.value = id

  if (!messagesMap.value[id]) {
    const row = conversations.value.records.find((r) => r.id === id)
    if (!row) return

    messagesLoading.value = true
    try {
      const msgs = await $fetch<Message[]>(
        `/api/admin/users/${userId.value}/bot/conversations/messages?platform=${row.platform}&user_id=${row.external_user_id}&limit=100`,
      )
      messagesMap.value = { ...messagesMap.value, [id]: msgs }
    } catch {
      messagesMap.value = { ...messagesMap.value, [id]: [] }
    } finally {
      messagesLoading.value = false
    }
  }

  modalRef.value?.showModal()
}

function closeModal() {
  modalRef.value?.close()
}

function roleLabel(r: string) {
  if (r === 'user') return 'کاربر'
  if (r === 'assistant') return 'دستیار'
  return r
}

// ── Delete conversation ──
async function deleteConversation(conv: any) {
  if (!confirm('آیا از حذف این گفتگو اطمینان دارید؟')) return
  try {
    await $fetch(
      `/api/admin/users/${userId.value}/bot/conversations/delete?id=${conv.id}&platform=${conv.platform}&user_id=${conv.external_user_id}`,
      { method: 'DELETE' },
    )
    toastStore.push('گفتگو با موفقیت حذف شد', 'success')
    await refreshConversations()
  } catch (error: any) {
    toastStore.push(error?.data?.message || error?.message || 'خطا در حذف گفتگو', 'error')
  }
}

// ── Deployment status helpers ──
function deploymentBadge(status: string | null | undefined) {
  if (status === 'active') return 'badge-success'
  if (status === 'pending') return 'badge-warning'
  if (status === 'failed') return 'badge-error'
  return 'badge-ghost'
}
function deploymentLabel(status: string | null | undefined) {
  if (status === 'active') return 'فعال'
  if (status === 'pending') return 'در انتظار'
  if (status === 'failed') return 'خطا'
  return 'مستقرسازی نشده'
}

// ── Re-deploy ──
const showRedeploy = ref(false)
const isRedeploying = ref(false)
const redeployForm = reactive({
  cloudflare_api_token: '',
})

async function redeployBot() {
  if (isRedeploying.value || !redeployForm.cloudflare_api_token) return
  isRedeploying.value = true
  try {
    await $fetch(`/api/admin/users/${userId.value}/deploy`, {
      method: 'POST',
      body: {
        cloudflare_api_token: redeployForm.cloudflare_api_token,
      },
    })
    toastStore.push('ربات با موفقیت مجدداً مستقرسازی شد', 'success')
    showRedeploy.value = false
    redeployForm.cloudflare_api_token = ''
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    isRedeploying.value = false
  }
}

// ── User Settings ──
const editForm = reactive({
  username: '',
  email: '',
  password: '',
})
const savingUser = ref(false)

watch(userInfo, (val) => {
  if (val) {
    editForm.username = val.username || ''
    editForm.email = val.email || ''
    editForm.password = ''
  }
}, { immediate: true })

async function saveUser() {
  if (savingUser.value) return
  savingUser.value = true
  try {
    const body: Record<string, string> = {
      username: editForm.username,
      email: editForm.email,
    }
    if (editForm.password) body.password = editForm.password
    await $fetch(`/api/admin/users/${userId.value}`, { method: 'PUT', body })
    toastStore.push('کاربر با موفقیت به‌روزرسانی شد', 'success')
  } catch (error: any) {
    toastStore.showZodError(error)
  } finally {
    savingUser.value = false
  }
}

async function deleteUser() {
  if (!confirm('آیا از حذف این کاربر اطمینان دارید؟')) return
  const user = userInfo.value as any
  let cleanupCf = false
  let cfAccountId = ''
  if (user?.deployment_id) {
    cleanupCf = confirm('آیا می‌خواهید ربات و دیتابیس ابری مربوط به این کاربر نیز حذف شود؟')
    if (cleanupCf) {
      cfAccountId = prompt('شناسه حساب ابری را وارد کنید:') || ''
    }
  }
  try {
    const body: Record<string, any> = {}
    if (cleanupCf && cfAccountId) {
      body.cleanup_cloudflare = true
      body.cloudflare_account_id = cfAccountId
    }
    await $fetch(`/api/admin/users/${userId.value}`, { method: 'DELETE', body })
    toastStore.push('کاربر با موفقیت حذف شد', 'success')
    navigateTo('/admin/users')
  } catch (error: any) {
    toastStore.push(error.message || 'خطا در حذف کاربر', 'error')
  }
}

// ── Import ──
const activeImportTab = ref<'markdown' | 'excel'>('markdown')
const markdown = ref('')
const markdownResult = ref<any>(null)
const isImportingMd = ref(false)

async function importMarkdown() {
  if (isImportingMd.value || !markdown.value.trim()) return
  isImportingMd.value = true
  markdownResult.value = null
  try {
    const res: any = await $fetch(`/api/admin/users/${userId.value}/bot/import`, {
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
    const res: any = await $fetch(`/api/admin/users/${userId.value}/bot/import`, {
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
    <div v-if="userStatus === 'pending'" class="flex justify-center py-10">
      <AdminLoadingSpinner title="در حال بارگذاری..." />
    </div>
    <div v-else-if="!userInfo" class="text-center py-10 opacity-60">
      <AdminThereIsNo />
    </div>
    <template v-else>
      <!-- Tabs -->
      <div class="tabs tabs-box mb-4">
        <button class="tab tab-sm" :class="{ 'tab-active': activeTab === 'stats' }" @click="activeTab = 'stats'">
          <i class="fa-solid fa-chart-bar ml-1" /> آمار
        </button>
        <button class="tab tab-sm" :class="{ 'tab-active': activeTab === 'conversations' }" @click="activeTab = 'conversations'">
          <i class="fa-solid fa-comment ml-1" /> گفتگوها
        </button>
        <button class="tab tab-sm" :class="{ 'tab-active': activeTab === 'bot-settings' }" @click="activeTab = 'bot-settings'">
          <i class="fa-solid fa-sliders ml-1" /> تنظیمات ربات
        </button>
        <button class="tab tab-sm" :class="{ 'tab-active': activeTab === 'user-settings' }" @click="activeTab = 'user-settings'">
          <i class="fa-solid fa-user-gear ml-1" /> تنظیمات کاربر
        </button>
        <button class="tab tab-sm" :class="{ 'tab-active': activeTab === 'import' }" @click="activeTab = 'import'">
          <i class="fa-solid fa-upload ml-1" /> ورود اطلاعات
        </button>
      </div>

      <!-- ════════ Stats Tab ════════ -->
      <div v-if="activeTab === 'stats'" class="space-y-6">
        <AdminCard title="اطلاعات کاربر">
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <span class="text-sm opacity-60 block">شناسه</span>
              <span class="font-semibold">{{ userInfo.id }}</span>
            </div>
            <div>
              <span class="text-sm opacity-60 block">نام کاربری</span>
              <span class="font-semibold">{{ userInfo.username }}</span>
            </div>
            <div>
              <span class="text-sm opacity-60 block">ایمیل</span>
              <span class="font-semibold">{{ userInfo.email }}</span>
            </div>
            <div>
              <span class="text-sm opacity-60 block">آدرس بات</span>
              <span class="font-semibold font-mono text-sm" dir="ltr">{{ userInfo.bot_url || '---' }}</span>
            </div>
            <div>
              <span class="text-sm opacity-60 block">وضعیت مستقرسازی</span>
              <span class="badge" :class="deploymentBadge(userInfo.deployment_status)">
                {{ deploymentLabel(userInfo.deployment_status) }}
              </span>
            </div>
            <div v-if="userInfo.worker_name">
              <span class="text-sm opacity-60 block">نام Worker</span>
              <span class="font-semibold font-mono text-sm" dir="ltr">{{ userInfo.worker_name }}</span>
            </div>
            <div>
              <span class="text-sm opacity-60 block">تاریخ ایجاد</span>
              <span class="font-semibold">{{ new Date(userInfo.created_at).toLocaleDateString('fa-IR') }}</span>
            </div>
          </div>
        </AdminCard>

        <AdminCard title="آمار کلی">
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article class="card border border-base-300 bg-base-200">
              <div class="card-body p-4">
                <p class="text-xs opacity-60">توکن مصرفی (کل)</p>
                <p class="text-lg font-bold">{{ totalTokens.toLocaleString('fa-IR') }}</p>
              </div>
            </article>
            <article class="card border border-base-300 bg-base-200">
              <div class="card-body p-4">
                <p class="text-xs opacity-60">هزینه کل</p>
                <p class="text-lg font-bold">{{ totalCost.toLocaleString('fa-IR') }}</p>
              </div>
            </article>
            <article class="card border border-base-300 bg-base-200">
              <div class="card-body p-4">
                <p class="text-xs opacity-60">پیام‌های دریافتی</p>
                <p class="text-lg font-bold">{{ (msgCounts?.received || 0).toLocaleString('fa-IR') }}</p>
              </div>
            </article>
            <article class="card border border-base-300 bg-base-200">
              <div class="card-body p-4">
                <p class="text-xs opacity-60">پاسخ‌های ارسالی</p>
                <p class="text-lg font-bold">{{ (msgCounts?.responded || 0).toLocaleString('fa-IR') }}</p>
              </div>
            </article>
            <article class="card border border-base-300 bg-base-200">
              <div class="card-body p-4">
                <p class="text-xs opacity-60">تعداد گفتگوها</p>
                <p class="text-lg font-bold">{{ (conversations?.total || 0).toLocaleString('fa-IR') }}</p>
              </div>
            </article>
            <article class="card border border-base-300 bg-base-200">
              <div class="card-body p-4">
                <p class="text-xs opacity-60">مدل‌های استفاده شده</p>
                <p class="text-lg font-bold truncate">{{ modelsUsed }}</p>
              </div>
            </article>
          </div>
        </AdminCard>
      </div>

      <!-- ════════ Conversations Tab ════════ -->
      <div v-if="activeTab === 'conversations'" class="space-y-6">
        <AdminCard title="گفتگوها">
          <div class="grid gap-4 md:grid-cols-4 mb-4">
            <AdminUiSelect v-model="conversationsPlatform" label="پلتفرم" :options="platformOptions" />
            <AdminUiText v-model="conversationsSearch" label="شناسه کاربر" placeholder="جستجوی external_user_id..." />
            <div>
              <label class="text-sm opacity-70 block mb-1">از تاریخ</label>
              <input v-model="conversationsDateFrom" type="date" class="input input-bordered w-full" />
            </div>
            <div>
              <label class="text-sm opacity-70 block mb-1">تا تاریخ</label>
              <input v-model="conversationsDateTo" type="date" class="input input-bordered w-full" />
            </div>
          </div>
          <div class="mt-3 flex gap-2 mb-4">
            <button class="btn btn-primary btn-sm" @click="applyConvFilters">اعمال فیلتر</button>
          </div>

          <div v-if="convStatus === 'pending'" class="flex justify-center py-4">
            <AdminLoadingSpinner title="در حال بارگذاری..." />
          </div>
          <div v-else-if="conversations.records.length === 0">
            <AdminThereIsNo>گفتگویی یافت نشد</AdminThereIsNo>
          </div>
          <div v-else class="overflow-x-auto">
            <table class="table">
              <thead>
                <tr>
                  <th>شناسه</th>
                  <th>پلتفرم</th>
                  <th>شناسه کاربر</th>
                  <th>تعداد پیام</th>
                  <th>اولین پیام</th>
                  <th>آخرین پیام</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in conversations.records"
                  :key="row.id"
                  class="cursor-pointer hover:bg-base-200"
                  @click="openModal(row.id)"
                >
                  <td>{{ row.id }}</td>
                  <td>
                    <span class="badge badge-sm" :class="platformBadgeClass(row.platform)">
                      {{ platformLabel(row.platform) }}
                    </span>
                  </td>
                  <td>{{ row.external_user_id }}</td>
                  <td>{{ row.message_count }}</td>
                  <td>{{ formatDate(row.first_message_at) }}</td>
                  <td>{{ formatDate(row.last_message_at) }}</td>
                  <td>
                    <button class="btn btn-xs btn-error" @click.stop="deleteConversation(row)">
                      <i class="fa-solid fa-trash" />
                      حذف
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>

            <div v-if="totalPages > 1" class="mt-4 flex items-center justify-center gap-2">
              <button class="btn btn-sm" :disabled="conversationsPage <= 1" @click="goToConvPage(conversationsPage - 1)">قبلی</button>
              <span class="text-sm opacity-70">صفحه {{ conversationsPage }} از {{ totalPages }}</span>
              <button class="btn btn-sm" :disabled="conversationsPage >= totalPages" @click="goToConvPage(conversationsPage + 1)">بعدی</button>
            </div>
          </div>
        </AdminCard>
      </div>

      <!-- ════════ Bot Settings Tab ════════ -->
      <div v-if="activeTab === 'bot-settings'" class="space-y-6">
        <AdminCard title="تنظیمات ربات">
          <div v-if="settingsStatus === 'pending'" class="flex justify-center py-4">
            <AdminLoadingSpinner title="در حال بارگذاری..." />
          </div>
          <div v-else class="space-y-4">
            <AdminUiText v-model="form.model" label="مدل" placeholder="gpt-4o-mini" />

            <!-- Admin Telegram enabled toggle -->
            <div class="flex items-center justify-between py-2 border-b border-base-300">
              <div>
                <span class="font-semibold">تلگرام (مدیریتی)</span>
                <p class="text-xs opacity-60">اولویت بالاتر از تنظیمات کاربر</p>
              </div>
              <button
                class="btn btn-sm"
                :class="form.admin_telegram_enabled ? 'btn-success' : 'btn-error'"
                @click="form.admin_telegram_enabled = !form.admin_telegram_enabled"
              >
                <span v-if="form.admin_telegram_enabled">فعال</span>
                <span v-else>غیرفعال</span>
              </button>
            </div>

            <!-- Admin Instagram enabled toggle -->
            <div class="flex items-center justify-between py-2 border-b border-base-300">
              <div>
                <span class="font-semibold">اینستاگرام (مدیریتی)</span>
                <p class="text-xs opacity-60">اولویت بالاتر از تنظیمات کاربر</p>
              </div>
              <button
                class="btn btn-sm"
                :class="form.admin_instagram_enabled ? 'btn-success' : 'btn-error'"
                @click="form.admin_instagram_enabled = !form.admin_instagram_enabled"
              >
                <span v-if="form.admin_instagram_enabled">فعال</span>
                <span v-else>غیرفعال</span>
              </button>
            </div>

            <!-- User Telegram (read-only) -->
            <div class="flex items-center justify-between py-2 border-b border-base-300">
              <div>
                <span class="font-semibold">تلگرام (کاربر)</span>
                <p class="text-xs opacity-60">تنظیم شده توسط کاربر (فقط خواندنی)</p>
              </div>
              <span class="badge" :class="botSettings?.telegram_enabled ? 'badge-success' : 'badge-ghost'">
                {{ botSettings?.telegram_enabled ? 'فعال' : 'غیرفعال' }}
              </span>
            </div>

            <!-- User Instagram (read-only) -->
            <div class="flex items-center justify-between py-2 border-b border-base-300">
              <div>
                <span class="font-semibold">اینستاگرام (کاربر)</span>
                <p class="text-xs opacity-60">تنظیم شده توسط کاربر (فقط خواندنی)</p>
              </div>
              <span class="badge" :class="botSettings?.instagram_enabled ? 'badge-success' : 'badge-ghost'">
                {{ botSettings?.instagram_enabled ? 'فعال' : 'غیرفعال' }}
              </span>
            </div>

            <AdminUiText v-model="form.manager_group_id" label="شناسه گروه مدیریت" placeholder="123456789-" />

            <label class="form-control">
              <span class="label-text">توکن ربات تلگرام</span>
              <input type="password" v-model="form.telegram_bot_token" class="input input-bordered w-full font-mono" placeholder="توکن ربات تلگرام" />
              <span class="label-text-alt mt-1 opacity-60">برای اعمال تغییر، توکن جدید را وارد کنید</span>
            </label>

            <label class="form-control">
              <span class="label-text">کلید API OpenRouter</span>
              <input type="password" v-model="form.openrouter_api_key" class="input input-bordered w-full font-mono" placeholder="کلید API OpenRouter" />
              <span class="label-text-alt mt-1 opacity-60">اختیاری — می‌توانید از پنل تنظیم کرد</span>
            </label>

            <div class="flex justify-start pt-2">
              <button class="btn btn-primary" :disabled="saving" @click="saveSettings">
                <span v-if="saving" class="loading loading-spinner loading-xs" />
                <span v-else>ذخیره تنظیمات</span>
              </button>
            </div>
          </div>
        </AdminCard>

        <AdminCard title="مستقرسازی مجدد ربات">
          <p class="text-sm opacity-60 mb-3">اگر ربات از کار افتاده است، می‌توانید آن را مجدداً مستقرسازی کنید.</p>
          <button class="btn btn-warning" @click="showRedeploy = !showRedeploy">
            {{ showRedeploy ? 'انصراف' : 'مستقرسازی مجدد' }}
          </button>
          <div v-if="showRedeploy" class="mt-3 space-y-3">
            <AdminUiText label="توکن API ابری" type="password" v-model="redeployForm.cloudflare_api_token" placeholder="توکن API ابری" />
            <button class="btn btn-primary" :disabled="isRedeploying" @click="redeployBot">
              {{ isRedeploying ? 'در حال مستقرسازی...' : 'مستقرسازی' }}
            </button>
          </div>
        </AdminCard>
      </div>

      <!-- ════════ User Settings Tab ════════ -->
      <div v-if="activeTab === 'user-settings'" class="space-y-6">
        <AdminCard title="ویرایش کاربر">
          <div class="space-y-4">
            <AdminUiText v-model="editForm.username" label="نام کاربری" />
            <AdminUiText v-model="editForm.email" label="ایمیل" />
            <AdminUiText v-model="editForm.password" label="رمز عبور (خالی بگذارید تا تغییر نکند)" type="password" />

            <div class="flex gap-2 pt-2">
              <button class="btn btn-primary" :disabled="savingUser" @click="saveUser">
                <span v-if="savingUser" class="loading loading-spinner loading-xs" />
                <span v-else>ذخیره</span>
              </button>
              <button class="btn btn-ghost" @click="navigateTo('/admin/users')">بازگشت</button>
            </div>
          </div>
        </AdminCard>

        <AdminCard title="حذف کاربر">
          <p class="text-sm opacity-60 mb-3">با حذف کاربر، تمام اطلاعات مرتبط با او حذف خواهد شد.</p>
          <button class="btn btn-error" @click="deleteUser">
            <i class="fa-solid fa-trash ml-1" /> حذف کاربر
          </button>
        </AdminCard>
      </div>

      <!-- ════════ Import Tab ════════ -->
      <div v-if="activeTab === 'import'" class="space-y-6">
        <AdminCard title="ورود اطلاعات دانش">
          <div class="tabs tabs-box mb-4">
            <button class="tab tab-sm" :class="{ 'tab-active': activeImportTab === 'markdown' }" @click="activeImportTab = 'markdown'">
              <i class="fa-solid fa-markdown ml-1" /> مارک‌داون
            </button>
            <button class="tab tab-sm" :class="{ 'tab-active': activeImportTab === 'excel' }" @click="activeImportTab = 'excel'">
              <i class="fa-solid fa-file-excel ml-1" /> اکسل
            </button>
          </div>

          <div v-if="activeImportTab === 'markdown'" class="space-y-3">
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

            <AdminUiTextarea v-model="markdown" label="متن Markdown" placeholder="متن Markdown را اینجا بچسبانید..." rows="12" />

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

          <div v-if="activeImportTab === 'excel'" class="space-y-3">
            <p class="text-sm opacity-60">
              فایل اکسل نمونه را از پوشه <code>test-data/knowledge-import-example.xlsx</code> دانلود کنید،
              آن را با اطلاعات خود پر کنید و در اینجا آپلود نمایید.
            </p>

            <div v-if="!excelParsed" class="border-2 border-dashed border-base-300 rounded-lg p-6 text-center">
              <input type="file" accept=".xlsx,.xls" class="file-input file-input-bordered w-full max-w-xs" @change="onFileSelected" />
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
                <button class="btn btn-ghost" @click="resetExcel">انتخاب فایل دیگر</button>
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

    <!-- ── Message Detail Modal (shared across tabs) ── -->
    <dialog ref="modalRef" class="modal">
      <div class="modal-box max-w-2xl p-0 overflow-hidden">
        <div class="bg-base-200 px-6 py-4 border-b border-base-300">
          <div class="flex items-center justify-between">
            <h3 class="font-bold text-lg" v-if="modalConversation">گفتگو #{{ modalConversation.id }}</h3>
            <form method="dialog"><button class="btn btn-sm btn-circle btn-ghost">✕</button></form>
          </div>
          <div v-if="modalConversation" class="flex flex-wrap gap-x-6 gap-y-1 mt-2 text-sm opacity-70">
            <span>{{ platformLabel(modalConversation.platform) }}</span>
            <span class="font-mono" dir="ltr">{{ modalConversation.external_user_id }}</span>
            <span>{{ modalConversation.message_count }} پیام</span>
          </div>
        </div>

        <div class="px-4 py-4 space-y-3 max-h-[60vh] overflow-y-auto">
          <div v-if="messagesLoading" class="flex justify-center py-6">
            <AdminLoadingSpinner title="در حال بارگذاری پیام‌ها..." />
          </div>
          <div v-else-if="modalConvId && messagesMap[modalConvId] && messagesMap[modalConvId].length === 0"
            class="text-sm opacity-60 py-6 text-center">هیچ پیامی یافت نشد</div>
          <template v-else-if="modalConvId && messagesMap[modalConvId]">
            <div v-for="msg in messagesMap[modalConvId]" :key="msg.id"
              class="flex" :class="msg.role === 'user' ? 'justify-end' : 'justify-start'">
              <div v-if="msg.role === 'user'"
                class="max-w-[80%] rounded-2xl px-4 py-2.5 shadow-sm bg-blue-500 text-white rounded-br-md">
                <div class="text-[10px] opacity-70 mb-0.5 text-blue-100">کاربر · {{ formatMsgTime(msg.created_at) }}</div>
                <div class="text-sm whitespace-pre-wrap leading-relaxed">{{ msg.content }}</div>
              </div>
              <div v-else
                class="max-w-[80%] rounded-2xl px-4 py-2.5 shadow-sm bg-green-100 dark:bg-green-800/60 text-gray-800 dark:text-gray-100 rounded-bl-md">
                <div class="text-[10px] opacity-70 mb-0.5 text-gray-500 dark:text-gray-400">دستیار · {{ formatMsgTime(msg.created_at) }}</div>
                <div class="text-sm whitespace-pre-wrap leading-relaxed">{{ msg.content }}</div>
              </div>
            </div>
          </template>
        </div>

        <div class="px-6 py-3 border-t border-base-300 bg-base-200 flex justify-end">
          <form method="dialog"><button class="btn btn-sm">بستن</button></form>
        </div>
      </div>
    </dialog>
  </AdminPage>
</template>
