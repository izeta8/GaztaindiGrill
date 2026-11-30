import { deactivateProgram, getProgram, updateProgram } from '@/server/data/programs'
import { describe, fail, parseId, readJson } from '@/server/http'
import { updateProgramSchema } from '@/server/validation/programs'

type Context = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Context) {
  const id = parseId((await params).id)
  if (id == null) return fail('Programaren IDa ez da baliozkoa', 400)

  try {
    const program = await getProgram(id)
    if (!program) return fail('Ez da programa aurkitu', 404)
    return Response.json(program)
  } catch (e) {
    return fail(`Errorea programa eskuratzean: ${describe(e)}`, 500)
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const id = parseId((await params).id)
  if (id == null) return fail('Programaren IDa ez da baliozkoa', 400)

  const parsed = updateProgramSchema.safeParse(await readJson(request))
  if (!parsed.success) return fail('Programaren datuak ez dira baliozkoak', 400)

  try {
    const updated = await updateProgram(id, parsed.data)
    if (updated === false) return fail('Ez da eguneratzeko eremurik eman', 400)
    if (updated === null) return fail('Ez da programa aurkitu', 404)
    return Response.json({ success: true, message: 'Programa behar bezala eguneratu da' })
  } catch (e) {
    return fail(`Errorea programa eguneratzean: ${describe(e)}`, 500)
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const id = parseId((await params).id)
  if (id == null) return fail('Programaren IDa ez da baliozkoa', 400)

  try {
    const result = await deactivateProgram(id)
    if (result === 'not_found') return fail('Ez da programa aurkitu', 404)
    if (result === 'already_inactive') return fail('Programa jada ez dago aktibo', 400)
    return Response.json({ success: true, message: 'Programa behar bezala desaktibatu da' })
  } catch (e) {
    return fail(`Errorea programa desaktibatzean: ${describe(e)}`, 500)
  }
}
