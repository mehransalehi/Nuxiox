import bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { users, userData } from '~~/server/database/schema.gen'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const body = await readBody(event)
  const db = useDb(event)

  if (!body || !body.username || !body.email || !body.password) {
    throw createError({ statusCode: 400, message: 'نام کاربری، ایمیل و رمز عبور الزامی است' })
  }

  if (body.password.length < 8) {
    throw createError({ statusCode: 400, message: 'رمز عبور باید حداقل ۸ کاراکتر باشد' })
  }

  // Hash password with bcrypt
  const passwordHash = await bcrypt.hash(body.password, 10)

  // Insert user (D1 RETURNING is unreliable — query back after insert)
  await (db.insert(users) as any).values({
    username: body.username,
    email: body.email,
    password_hash: passwordHash,
    role: 'user',
  })

  // Query back the inserted user by email
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, body.email))
    .limit(1)

  if (!user) {
    throw createError({ statusCode: 400, message: 'کاربر ایجاد نشد' })
  }

  // Insert minimal user_data row — bot credentials set later via deploy endpoint
  await (db.insert(userData) as any).values({
    user_id: user.id,
  })

  return { ...user, password_hash: undefined }
})