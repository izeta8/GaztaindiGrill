"use client"

import { useEffect, useMemo, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { ProgramForm, type ProgramFormInitialValues, type ProgramFormSubmitPayload } from '@/app/programs/components/ProgramForm'
import { parseSteps } from '@/utils'
import { Button } from '@/components/ui/Button'
import { withBasePath } from '@/constants/basePath'


function EditProgramPageContent() {
  const searchParams = useSearchParams()
  const id = searchParams.get('id') ?? undefined
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [initial, setInitial] = useState<ProgramFormInitialValues | null>(null)

  useEffect(() => {
    if (!id) return
    const load = async () => {
      setLoading(true)
      try {
        const res = await fetch(withBasePath(`/api/programs/${id}`))
        if (!res.ok) {
          toast.error('Ezin izan da programa kargatu')
          setLoading(false)
          return
        }
        const data = await res.json()

        const steps = parseSteps(data?.steps_json)
        const categoryId = data?.category_id

        const initialValues: ProgramFormInitialValues = {
          id,
          name: data?.name ?? '',
          description: data?.description ?? '',
          userId: typeof data?.user_id === 'number' ? data.user_id : null,
          categoryId: typeof categoryId === 'number' ? categoryId : null,
          steps,
          creationDate: data?.creation_date,
          updateDate: data?.update_date,
          usageCount: data?.usage_count,
          referenceType: data?.reference_type === 'relative' ? 'relative' : 'absolute',
        }
        setInitial(initialValues)
      } catch {
        toast.error('Konexio-errorea programa kargatzean')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id])

  const onSubmit = useMemo(
    () => async (payload: ProgramFormSubmitPayload) => {
      if (!id) return
      try {
        const body: Record<string, unknown> = {
          name: payload.name,
          description: payload.description,
          userId: payload.userId,
          categoryId: payload.categoryId ?? null,
          stepsJson: payload.stepsJson,
          creationDate: payload.creationDate,
          updateDate: payload.updateDate,
          usageCount: payload.usageCount,
          referenceType: payload.referenceType,
        }
        const res = await fetch(withBasePath(`/api/programs/${id}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (!res.ok) {
          const err = await res.json().catch(() => ({}))
          toast.error(err?.message || 'Ezin izan da programa eguneratu')
          return
        }
        toast.success('Programa behar bezala eguneratu da')
        router.push(`/programs/list?id=${encodeURIComponent(String(id))}`)
      } catch {
        toast.error('Konexio-errorea programa eguneratzean')
      }
    },
    [id, router]
  )

  if (!id) {
    return (
      <Status
        type="error"
        title="id parametroa falta da"
        description="Gehitu ?id=... URLari programa jakin bat editatzeko."
      />
    )
  }

  if (loading) {
    return (
      <Status
        type="loading"
        title="Programa kargatzen"
        description="Itxaron mesedez datuak eskuratzen ditugun bitartean."
      />
    )
  }

  if (!initial) {
    return (
      <Status
        type="error"
        title="Ez da programa aurkitu"
        description="Ez da eskatutako programaren daturik aurkitu."
      />
    )
  }

  return (
    <ProgramForm
      mode="edit"
      initialValues={initial}
      onSubmit={onSubmit}
      submitLabel="Aldaketak gorde"
    />
  )
}

export default function EditProgramPage() {
  return (
    <Suspense fallback={<Status
      type="loading"
      title="Programa kargatzen"
      description="Itxaron mesedez datuak eskuratzen ditugun bitartean."
    />}>
      <EditProgramPageContent />
    </Suspense>
  )
}

function Status({
  type,
  title,
  description,
}: {
  type: 'loading' | 'error' | 'info'
  title: string
  description?: string
}) {
  const router = useRouter()
  const color = type === 'error' ? 'text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15' : 'text-slate-700 border-slate-200 bg-slate-50'
  return (
    <div className="flex min-h-[40vh] items-center justify-center p-6">
      <div className={`w-full max-w-xl rounded-lg border ${color} p-5 shadow-sm`}>        
        <div className="flex items-start gap-3">
          {type === 'loading' ? (
            <svg className="mt-1 h-5 w-5 animate-spin text-slate-500" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
          ) : (
            <svg className={`mt-1 h-5 w-5 ${type === 'error' ? 'text-red-600 dark:text-red-400' : 'text-slate-600'}`} viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm-1-5a1 1 0 112 0 1 1 0 01-2 0zm1-8a1 1 0 00-1 1v5a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
          )}
          <div className="flex flex-1 flex-col">
            <h2 className="text-base font-semibold leading-6">{title}</h2>
            {description ? <p className="mt-1 text-sm opacity-90">{description}</p> : null}
            <div className="mt-3">
              <Button
                onClick={() => router.push('/programs/list')}
                variant={type === 'loading' ? 'secondary' : 'primary'}
              >
                Itzuli zerrendara
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}