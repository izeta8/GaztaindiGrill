"use client"

import { toast } from 'sonner'
import { ProgramForm, type ProgramFormSubmitPayload } from '@/app/programs/components/ProgramForm'
import { withBasePath } from '@/constants/basePath'

export default function CreateProgram() {

  const onSubmit = async (payload: ProgramFormSubmitPayload) => {
    try {

      const body: Record<string, unknown> = {
        name: payload.name,
        description: payload.description,
        userId: payload.userId,
        stepsJson: payload.stepsJson,
        referenceType: payload.referenceType,
      }

      if (payload.categoryId != null) body.categoryId = payload.categoryId

      const response = await fetch(withBasePath('/api/programs'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (response.ok) {

        toast.success('Programa behar bezala sortu da!')

      } else {
        const errorData = await response.json().catch(() => ({}))
        toast.error('Errorea programa sortzean: ' + (errorData?.message || 'Errore ezezaguna'))
      }
    } catch {
      toast.error('Konexio-errorea. Saiatu berriro.')
    }
  }

  return (
    <ProgramForm
      mode="create"
      initialValues={{ name: '', description: '', steps: [] }}
      onSubmit={onSubmit}
      submitLabel="Programa sortu"
    />
  )
}
