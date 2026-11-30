import { createCategory, listCategories } from '@/server/data/categories'
import { describe, fail, isDuplicateEntry, readJson } from '@/server/http'
import { createNamedSchema } from '@/server/validation/names'

export async function GET() {
  try {
    return Response.json(await listCategories())
  } catch (e) {
    return fail(`Errorea kategoriak eskuratzean: ${describe(e)}`, 500)
  }
}

export async function POST(request: Request) {
  const parsed = createNamedSchema.safeParse(await readJson(request))
  if (!parsed.success) return fail('Izena derrigorrezkoa da', 400)

  try {
    const id = await createCategory(parsed.data.name)
    return Response.json({ success: true, message: 'Kategoria behar bezala sortu da', id }, { status: 201 })
  } catch (e) {
    if (isDuplicateEntry(e)) return fail('Badago izen hori duen kategoria bat', 409)
    return fail(`Errorea kategoria sortzean: ${describe(e)}`, 500)
  }
}
