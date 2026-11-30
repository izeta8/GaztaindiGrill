import { createProgram, listPrograms } from '@/server/data/programs'
import { describe, fail, readJson } from '@/server/http'
import { createProgramSchema } from '@/server/validation/programs'

export async function GET() {
  try {
    return Response.json(await listPrograms())
  } catch (e) {
    return fail(`Errorea programak eskuratzean: ${describe(e)}`, 500)
  }
}

export async function POST(request: Request) {
  const parsed = createProgramSchema.safeParse(await readJson(request))
  if (!parsed.success) return fail('Izena, pausoak eta egilea derrigorrezkoak dira', 400)

  try {
    const id = await createProgram(parsed.data)
    return Response.json({ success: true, message: 'Programa behar bezala sortu da', id }, { status: 201 })
  } catch (e) {
    return fail(`Errorea programa sortzean: ${describe(e)}`, 500)
  }
}
