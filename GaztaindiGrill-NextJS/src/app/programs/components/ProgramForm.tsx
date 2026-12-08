"use client"

import { useEffect, useMemo, useState } from 'react'
import { Info, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Textarea } from '@/components/ui/Textarea'
import { Select } from '@/components/ui/Select'
import type { ProgramStep, ReferenceType } from '@/types'
import { toDateInputValue, fromDateInputValue } from '@/utils'
import { StepsList } from './StepsList'
import { StepModal, type StepFormState } from './StepModal'
import { CategoryModal } from './CategoryModal'
import { UserModal } from './UserModal'
import { ReferenceTypeInfoModal } from './ReferenceTypeInfoModal'
import { ProgramSimulator } from './ProgramSimulator'
import { useSimulationStart } from '@/app/programs/hooks/useSimulationStart'
import { EMPTY_STEP_FORM, formToStep, stepToForm } from '@/app/programs/utils/stepForm'
import { useCurrentUser } from '@/contexts/CurrentUserContext'
import { withBasePath } from '@/constants/basePath'

export type Category = { id: number; name: string }

// A wait step only has time. Everything else moves the grill.
const isWaitStep = (step: ProgramStep) =>
  step.temperature == null && step.position == null && step.rotation == null && step.action == null

// Pairs of steps that run back to back, numbered for the notice.
const backToBackPairs = (steps: ProgramStep[]): string[] => {
  const pairs: string[] = []
  for (let i = 0; i < steps.length - 1; i++) {
    if (!isWaitStep(steps[i]) && !isWaitStep(steps[i + 1])) {
      pairs.push(`${i + 1} eta ${i + 2}`)
    }
  }
  return pairs
}

export type ProgramFormInitialValues = {
  id?: number | string
  name: string
  description?: string
  userId?: number | null
  categoryId?: number | null
  steps: ProgramStep[]
  creationDate?: string
  updateDate?: string
  usageCount?: number
  referenceType?: ReferenceType
}

export type ProgramFormSubmitPayload = {
  id?: number | string
  name: string
  description?: string
  userId: number
  categoryId?: number | null
  steps: ProgramStep[]
  stepsJson: string
  creationDate?: string
  updateDate?: string
  usageCount?: number
  referenceType: ReferenceType
}

type ProgramFormProps = {
  mode: 'create' | 'edit'
  initialValues?: ProgramFormInitialValues
  onSubmit: (payload: ProgramFormSubmitPayload) => Promise<void> | void
  submitLabel?: string
}

export function ProgramForm({ mode, initialValues, onSubmit, submitLabel }: ProgramFormProps) {
  
  const [formData, setFormData] = useState({
    name: initialValues?.name || '',
    description: initialValues?.description || ''
  })

  const [steps, setSteps] = useState<ProgramStep[]>(initialValues?.steps || [])

  // Categories
  const [referenceType, setReferenceType] = useState<ReferenceType>(initialValues?.referenceType || 'absolute')
  const [isReferenceInfoOpen, setIsReferenceInfoOpen] = useState(false)
  const simulationStart = useSimulationStart(referenceType)
  const [categories, setCategories] = useState<Category[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    initialValues?.categoryId ?? null
  )
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [isCreatingCategory, setIsCreatingCategory] = useState(false)

  // Creator. Defaults to whoever is using the app, which is the common case.
  const { currentUser, users, createUser } = useCurrentUser()
  const [selectedUserId, setSelectedUserId] = useState<number | null>(
    initialValues?.userId ?? currentUser?.id ?? null
  )
  const [isUserModalOpen, setIsUserModalOpen] = useState(false)
  const [newUserName, setNewUserName] = useState('')
  const [isCreatingUser, setIsCreatingUser] = useState(false)

  // currentUser lands after an effect, so the default has to wait for it in create mode.
  useEffect(() => {
    if (mode === 'edit' || selectedUserId !== null || !currentUser) return
    setSelectedUserId(currentUser.id)
  }, [mode, selectedUserId, currentUser])

  const handleCreateUser = async () => {
    setIsCreatingUser(true)
    try {
      const created = await createUser(newUserName.trim())
      if (created) {
        setSelectedUserId(created.id)
        setNewUserName('')
        setIsUserModalOpen(false)
      }
    } finally {
      setIsCreatingUser(false)
    }
  }

  // Edit-only fields
  const [creationDate, setCreationDate] = useState<string>(
    mode === 'edit' ? toDateInputValue(initialValues?.creationDate) : ''
  )
  const [updateDate, setUpdateDate] = useState<string>(
    mode === 'edit' ? toDateInputValue(initialValues?.updateDate) : ''
  )
  const [usageCount, setUsageCount] = useState<string>(
    mode === 'edit' && typeof initialValues?.usageCount === 'number'
      ? String(initialValues?.usageCount)
      : ''
  )

  // Steps modal
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingStep, setEditingStep] = useState<number | null>(null)
  const [stepForm, setStepForm] = useState<StepFormState>(EMPTY_STEP_FORM)

  // Load categories on mount
  useEffect(() => {
    const loadCategories = async () => {
      try {
        const res = await fetch(withBasePath('/api/categories'))
        if (!res.ok) throw new Error('Ezin izan dira kategoriak kargatu')
        const data = await res.json()
        if (Array.isArray(data)) {
          setCategories(data as Category[])
        } else {
          const arr = (data?.results || data?.data || []) as Category[]
          setCategories(Array.isArray(arr) ? arr : [])
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Errorea kategoriak kargatzean'
        toast.error(message)
      }
    }
    loadCategories()
  }, [])

  // Sync form with incoming initialValues after the async fetch in edit mode.
  // Only in edit mode. In create mode `initialValues` is a fresh object literal.
  useEffect(() => {
    if (mode !== 'edit' || !initialValues) return
    setFormData({
      name: initialValues.name || '',
      description: initialValues.description || ''
    })
    setSteps(initialValues.steps || [])
    setReferenceType(initialValues.referenceType || 'absolute')
    setSelectedCategoryId(
      typeof initialValues.categoryId === 'number' ? initialValues.categoryId : null
    )
    setSelectedUserId(typeof initialValues.userId === 'number' ? initialValues.userId : null)
    setCreationDate(toDateInputValue(initialValues.creationDate))
    setUpdateDate(toDateInputValue(initialValues.updateDate))
    setUsageCount(typeof initialValues.usageCount === 'number' ? String(initialValues.usageCount) : '')
  }, [initialValues, mode])

  // Step helpers
  const resetStepForm = () => {
    setStepForm(EMPTY_STEP_FORM)
  }
  const openAddStepModal = () => {
    resetStepForm()
    setEditingStep(null)
    setIsModalOpen(true)
  }
  const openEditStepModal = (index: number) => {
    setStepForm(stepToForm(steps[index]))
    setEditingStep(index)
    setIsModalOpen(true)
  }
  const handleStepSubmit = () => {
    const result = formToStep(stepForm, referenceType)
    if (!result) return
    if ('error' in result) {
      toast.error(result.error)
      return
    }

    if (editingStep !== null) {
      const updatedSteps = [...steps]
      updatedSteps[editingStep] = result.step
      setSteps(updatedSteps)
    } else {
      setSteps([...steps, result.step])
    }
    setIsModalOpen(false)
    resetStepForm()
  }
  const deleteStep = (index: number) => setSteps(steps.filter((_, i) => i !== index))

  const chainedSteps = useMemo(() => backToBackPairs(steps), [steps])
  // What runs before the step in the modal: all of them when adding, those above it when editing.
  const previousSteps = useMemo(() => steps.slice(0, editingStep ?? steps.length), [steps, editingStep])
  const moveStep = (index: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === steps.length - 1)) return
    const swapped = [...steps]
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    const temp = swapped[index]
    swapped[index] = swapped[targetIndex]
    swapped[targetIndex] = temp
    setSteps(swapped)
  }

  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (steps.length === 0) {
      toast.error('Gutxienez pauso bat gehitu behar diozu programari')
      return
    }
    setIsSubmitting(true)
    try {

      // Build today's YYYY-MM-DD for updateDate
      const pad = (n: number) => String(n).padStart(2, '0')
      const now = new Date()
      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

      const payload: ProgramFormSubmitPayload = {
        id: initialValues?.id,
        name: formData.name,
        description: formData.description,
        userId: selectedUserId as number,
        categoryId: selectedCategoryId ?? undefined,
        steps,
        stepsJson: JSON.stringify(steps),
        creationDate: mode === 'edit' ? undefined : fromDateInputValue(creationDate),
        updateDate: mode === 'edit' ? today : fromDateInputValue(updateDate),
        usageCount: mode === 'edit' && usageCount !== '' ? Number(usageCount) : undefined,
        referenceType
      }
      await onSubmit(payload)
      // Reset only on create
      if (mode === 'create') {
        setFormData({ name: '', description: '' })
        setSteps([])
        setSelectedCategoryId(null)
        setSelectedUserId(currentUser?.id ?? null)
        setReferenceType('absolute')
      }
    } catch {
      // onSubmit should handle toasts ideally; fallback here
      toast.error('Ezin izan da formularioa bidali')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) {
      toast.error('Kategoriaren izena derrigorrezkoa da')
      return
    }
    setIsCreatingCategory(true)
    try {
      const res = await fetch(withBasePath('/api/categories'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCategoryName.trim() })
      })
      const data = await res.json()
      if (!res.ok || data?.success === false) {
        toast.error(data?.message || 'Ezin izan da kategoria sortu')
        return
      }
      const newCat: Category = { id: data?.id ?? data?.categoryId ?? data?.data?.id, name: newCategoryName.trim() }
      setCategories(prev => {
        const exists = prev.some(c => c.id === newCat.id)
        return exists || !newCat.id ? prev : [...prev, newCat]
      })
      if (newCat.id) setSelectedCategoryId(newCat.id)
      setIsCategoryModalOpen(false)
      setNewCategoryName('')
      toast.success(data?.message || 'Kategoria sortuta')
    } catch {
      toast.error('Konexio-errorea kategoria sortzean')
    } finally {
      setIsCreatingCategory(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-4 px-[12px] sm:px-4">
      <div className="max-w-2xl mx-auto">

        {/* Header */}
        {/* <PageHeader
           pageTitle={mode === 'edit' ? 'Programa editatu' : 'Programa berria sortu'}
        />  */}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Information */}
          <div className="bg-white rounded-lg shadow-sm p-[16px] sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Oinarrizko informazioa</h2>
            <div className="space-y-4">
              <Input
                label="Programaren izena"
                value={formData.name}
                onChange={(value) => setFormData(prev => ({ ...prev, name: value }))}
                placeholder="Adib.: Txuleta"
                required
              />

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Select
                    label="Exekuzio modua"
                    value={referenceType}
                    onChange={(val) => setReferenceType(val as ReferenceType)}
                    options={[
                      { value: 'absolute', label: 'Absolutua (Balio finkoak)' },
                      { value: 'relative', label: 'Erlatiboa (Aurreko posiziotik)' }
                    ]}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsReferenceInfoOpen(true)}
                  ariaLabel="Zer esan nahi du exekuzio moduak"
                  className="h-10"
                >
                  <Info className="h-4 w-4" />
                </Button>
              </div>

              <div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Select
                      label="Kategoria"
                      value={selectedCategoryId ? String(selectedCategoryId) : ''}
                      onChange={(value) => setSelectedCategoryId(value ? Number(value) : null)}
                      options={[{ value: '', label: 'Kategoriarik gabe' }, ...categories.map(c => ({ value: String(c.id), label: c.name }))]}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsCategoryModalOpen(true)}
                    ariaLabel="Kategoria sortu"
                    className="h-10"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <Textarea
                label="Deskribapena"
                value={formData.description}
                onChange={(value) => setFormData(prev => ({ ...prev, description: value }))}
                placeholder="Deskribatu labur zure programa..."
                rows={2}
              />

              <div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Select
                      label="Egilea"
                      value={selectedUserId ? String(selectedUserId) : ''}
                      onChange={(value) => setSelectedUserId(value ? Number(value) : null)}
                      options={users.map(u => ({ value: String(u.id), label: u.name }))}
                      required
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsUserModalOpen(true)}
                    ariaLabel="Erabiltzailea sortu"
                    className="h-10"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {mode === 'edit' && (
            <div className="bg-white rounded-lg shadow-sm p-[16px] sm:p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Metadatuak</h2>
              <div className="grid grid-cols-1 gap-4">
                <Input
                  disabled
                  label="Sortze-data"
                  type="date"
                  value={creationDate}
                  onChange={setCreationDate}
                />
                <Input
                  disabled
                  label="Azken eguneratze-data"
                  type="date"
                  value={updateDate}
                  onChange={setUpdateDate}
                />
                <Input
                  label="Erabilerak"
                  type="number"
                  value={usageCount}
                  onChange={setUsageCount}
                  min={0}
                />
              </div>
            </div>
          )}

          {/* Steps Section */}
          <div className="bg-white rounded-lg shadow-sm p-[16px] sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">
                Pausoak <span className="text-sm font-normal text-slate-500 tabular-nums">({steps.length})</span>
              </h2>
              <Button
                onClick={openAddStepModal}
                size="sm"
                ariaLabel="Pausoa gehitu"
                className="shrink-0 whitespace-nowrap rounded-xl gap-1.5 px-3 py-2"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Pausoa gehitu</span>
              </Button>
            </div>
            <StepsList
              steps={steps}
              onMove={moveStep}
              onEdit={openEditStepModal}
              onDelete={(idx) => deleteStep(idx)}
            />

            {chainedSteps.length > 0 && (
              <p className="mt-3 text-xs text-gray-500">
                Pauso hauek jarraian egingo dira, tartean etenik gabe: {chainedSteps.join(', ')}.
              </p>
            )}
          </div>

          <div className="bg-white rounded-lg shadow-sm p-[16px] sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Simulazioa</h2>
            <ProgramSimulator steps={steps} referenceType={referenceType} simulationStart={simulationStart} />
          </div>

          {/* Submit Section */}
          <div className="bg-white rounded-lg shadow-sm p-[16px] sm:p-6">
            <Button
              type="submit"
              disabled={isSubmitting || !formData.name || !selectedUserId || steps.length === 0}
              className="w-full"
              size="lg"
            >
              {isSubmitting ? (mode === 'edit' ? 'Gordetzen...' : 'Programa sortzen...') : (submitLabel || (mode === 'edit' ? 'Aldaketak gorde' : 'Programa sortu'))}
            </Button>
          </div>
        </form>

        {/* Step Modal */}
        <StepModal
          referenceType={referenceType}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          stepForm={stepForm}
          setStepForm={setStepForm}
          onSubmit={handleStepSubmit}
          editingStep={editingStep}
          previousSteps={previousSteps}
          simulationStart={simulationStart.start}
        />

        {/* Create Category Modal */}
        <CategoryModal
          isOpen={isCategoryModalOpen}
          onClose={() => setIsCategoryModalOpen(false)}
          newCategoryName={newCategoryName}
          setNewCategoryName={setNewCategoryName}
          onCreate={handleCreateCategory}
          isCreating={isCreatingCategory}
        />

        <ReferenceTypeInfoModal
          isOpen={isReferenceInfoOpen}
          onClose={() => setIsReferenceInfoOpen(false)}
        />

        {/* Create User Modal */}
        <UserModal
          isOpen={isUserModalOpen}
          onClose={() => setIsUserModalOpen(false)}
          newUserName={newUserName}
          setNewUserName={setNewUserName}
          onCreate={handleCreateUser}
          isCreating={isCreatingUser}
        />
      </div>
    </div>
  )
}