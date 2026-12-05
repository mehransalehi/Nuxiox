import bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { users } from '~~/server/database/schema.gen'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)

  const id = Number(getRouterParam(event, 'id'))
  const body = await readBody(event)

  if (!body || !body.username || !body.email) {
    throw createError({ statusCode: 400, message: 'نام کاربری و ایمیل الزامی است' })
  }

  const db = useDb(event)

  // Only allow updating users with role='user'
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.id, id))
    .limit(1)

  if (!existing || existing.role !== 'user') {
    throw createError({ statusCode: 404, message: 'کاربر یافت نشد' })
  }

  // Update user base fields
  const userUpdate: Record<string, unknown> = {
    username: body.username,
    email: body.email,
    updated_at: new Date(),
  }

  if (body.password && body.password.length >= 8) {
    userUpdate.password_hash = await bcrypt.hash(body.password, 10)
  }

  await (db.update(users) as any).set(userUpdate).where(eq(users.id, id))

  return {
    success: true,
  }
})