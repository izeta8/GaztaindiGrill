import { createUser, listActiveUsers } from '@/server/data/users'
import { describe, fail, isDuplicateEntry, readJson } from '@/server/http'
import { createNamedSchema } from '@/server/validation/names'

export async function GET() {
  try {
    return Response.json(await listActiveUsers())
  } catch (e) {
    return fail(`Errorea erabiltzaileak eskuratzean: ${describe(e)}`, 500)
  }
}

export async function POST(request: Request) {
  const parsed = createNamedSchema.safeParse(await readJson(request))
  if (!parsed.success) return fail('Izena derrigorrezkoa da', 400)

  try {
    const id = await createUser(parsed.data.name)
    return Response.json({ success: true, message: 'Erabiltzailea behar bezala sortu da', id }, { status: 201 })
  } catch (e) {
    if (isDuplicateEntry(e)) return fail('Badago izen hori duen erabiltzaile bat', 409)
    return fail(`Errorea erabiltzailea sortzean: ${describe(e)}`, 500)
  }
}
