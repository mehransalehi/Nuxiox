import * as XLSX from 'xlsx'

interface ParsedTypes {
  types: { name: string; description?: string; icon?: string; sort_order?: number }[]
  records: { type_name: string; title: string; description?: string; data_json?: any }[]
  relations: { source_title: string; target_title: string; relation_type?: string }[]
}

function parseExcel(buffer: ArrayBuffer | Buffer): ParsedTypes {
  const workbook = XLSX.read(buffer, { type: 'buffer' })
  const result: ParsedTypes = { types: [], records: [], relations: [] }

  // Sheet 1: Types
  const typesSheet = workbook.Sheets['Types']
  if (typesSheet) {
    const rows: any[] = XLSX.utils.sheet_to_json(typesSheet, { defval: '' })
    for (const row of rows) {
      const name = row['name (نام نوع)'] || row['name'] || ''
      if (!name) continue
      result.types.push({
        name,
        description: row['description (توضیحات)'] || row['description'] || undefined,
        icon: row['icon (آیکون)'] || row['icon'] || undefined,
        sort_order: parseInt(row['sort_order (ترتیب)'] || row['sort_order'], 10) || undefined,
      })
    }
  }

  // Sheet 2: Records
  const recordsSheet = workbook.Sheets['Records']
  if (recordsSheet) {
    const rows: any[] = XLSX.utils.sheet_to_json(recordsSheet, { defval: '' })
    for (const row of rows) {
      const typeName = row['type_name (نام نوع)'] || row['type_name'] || ''
      const title = row['title (عنوان)'] || row['title'] || ''
      if (!typeName || !title) continue

      const record: any = {
        type_name: typeName,
        title,
        description: row['description (توضیحات)'] || row['description'] || undefined,
      }

      // Parse extra fields column — pipe-separated key:value pairs
      const extra = row['اضافه کردن key:value – هر ستون یک فیلد اضافی است...'] || row['extra_fields'] || ''
      if (extra) {
        const dataJson: Record<string, string> = {}
        const parts = String(extra).split(/\s*\|\s*/)
        for (const part of parts) {
          const kv = part.split(/:\s*/, 2)
          if (kv.length === 2) {
            dataJson[kv[0].trim()] = kv[1].trim()
          }
        }
        if (Object.keys(dataJson).length > 0) {
          record.data_json = dataJson
        }
      }

      result.records.push(record)
    }
  }

  // Sheet 3: Relations
  const relationsSheet = workbook.Sheets['Relations']
  if (relationsSheet) {
    const rows: any[] = XLSX.utils.sheet_to_json(relationsSheet, { defval: '' })
    for (const row of rows) {
      const source = row['source_title (عنوان مبدأ)'] || row['source_title'] || ''
      const target = row['target_title (عنوان مقصد)'] || row['target_title'] || ''
      if (!source || !target) continue
      result.relations.push({
        source_title: source,
        target_title: target,
        relation_type: row['relation_type (نوع رابطه)'] || row['relation_type'] || undefined,
      })
    }
  }

  return result
}

export default defineEventHandler(async (event) => {
  try {
    // Parse multipart form data
    const formData = await readMultipartFormData(event)
    if (!formData || formData.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'فایلی ارسال نشده است' })
    }

    const fileField = formData.find(f => f.name === 'file')
    if (!fileField || !fileField.data || fileField.data.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'فایل اکسل ارسال نشده است' })
    }

    const buffer = fileField.data
    const parsed = parseExcel(buffer)

    return {
      ok: true,
      data: parsed,
      summary: {
        types: parsed.types.length,
        records: parsed.records.length,
        relations: parsed.relations.length,
      },
    }
  } catch (err: any) {
    if (err.statusCode) throw err
    throw createError({ statusCode: 400, statusMessage: `خطا در پردازش فایل: ${err.message}` })
  }
})