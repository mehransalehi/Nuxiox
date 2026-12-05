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
        <summary class="cursor-pointer font-bold">راهنمای فرمت (برای ارسال به مدل هوش مصنوعی)</summary>
        <div class="p-3 bg-base-200 rounded text-xs overflow-x-auto" dir="ltr">
          <p class="font-bold mb-2">این پرامپت را به یک مدل هوش مصنوعی بدهید تا اطلاعات شما را به فرمت مناسب تبدیل کند:</p>
          <pre class="mt-2 whitespace-pre-wrap">I have business knowledge data that needs to be organized into a structured format for import into a knowledge base system. Please convert my information into the exact Markdown format below.

## Format Specification

The format has three sections: Types, Records, and Relations.

### 1. Types (knowledge categories)
Each type represents a category of information:
```markdown
## Types
- **category_name**: Brief description of this category
```

### 2. Records (knowledge entries)
Each record is a specific piece of knowledge belonging to a type. Use `## Records: category_name` as the heading. After the description, add structured fields as pipe-separated `key: value` pairs. Use a `json` field for complex nested data:
```markdown
## Records: category_name
- **Title**: Description | phone: value | address: value
- **Another Title**: Description | json: {"field1": "value1", "field2": "value2"}
```

### 3. Relations (connections between records)
Link records together with a relation type:
```markdown
## Relations
- Source Title → Target Title: relation_type
```

## Rules
- Types MUST be defined BEFORE their records
- Record titles must be unique
- Relations reference record titles (they are matched automatically)
- Valid relation types: performs, located_at, belongs_to, related_to, works_at, offers
- For JSON data, use the `json:` key with valid JSON string
- Empty fields can be omitted

## Example

```markdown
# Knowledge Import

## Types
- **doctor**: Medical professionals and specialists
- **service**: Medical and dental services offered
- **location**: Clinic and office locations
- **policy**: Office policies and guidelines

## Records: doctor
- **Dr. Ahmad Rezai**: General dentist with 10 years experience | phone: 021-12345678 | json: {"specialties": ["general dentistry", "cosmetic"], "education": "Tehran University", "languages": ["Persian", "English"]}
- **Dr. Sara Mohammadi**: Orthodontist specialist | phone: 021-87654321 | json: {"specialties": ["orthodontics", "braces"], "education": "Shiraz University", "languages": ["Persian"]}

## Records: service
- **Teeth Cleaning**: Professional dental cleaning including scaling and polishing | price: 500,000 IRR | duration: 45 min | json: {"category": "preventive", "requires_doctor": true}
- **Root Canal**: Endodontic treatment for infected teeth | price: 2,000,000 IRR | duration: 90 min | json: {"category": "restorative", "requires_doctor": true}

## Records: location
- **Main Clinic Downtown**: Primary clinic location | address: 123 Main Street, Tehran | phone: 021-12345678 | hours: Sat-Wed 9 AM - 5 PM | json: {"parking": true, "wheelchair_access": true}

## Records: policy
- **Cancellation Policy**: Appointments must be cancelled 24 hours in advance | json: {"penalty": "50% fee for no-show", "grace_period_minutes": 15}

## Relations
- Dr. Ahmad Rezai → Teeth Cleaning: performs
- Dr. Sara Mohammadi → Root Canal: performs
- Dr. Ahmad Rezai → Main Clinic Downtown: works_at
- Teeth Cleaning → Main Clinic Downtown: located_at
```

Now here is my raw information. Please convert it into the format above:

[RAW INFORMATION HERE]
</pre>
        </div>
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