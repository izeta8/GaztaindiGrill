"use client"

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { List, Loader2, SlidersHorizontal, X } from 'lucide-react'
import { useMqtt } from '@/hooks/useMqtt'
import { useOfflineNotice } from '@/hooks/useOfflineNotice'
import { useCurrentUser } from '@/contexts/CurrentUserContext'

import { ProgramCard } from './components/ProgramCard'
import { StepsModal } from './components/StepsModal'
import { SelectGrillModal } from './components/SelectGrillModal'
import { ProcessingModal } from './components/ProcessingModal'
import { FiltersBar } from './components/FiltersBar'
import { ConnectionStatus as ConnectionStatusEnum, type Program } from '@/types'
import { TOPICS } from '@/constants/mqtt'
import { GlobalStatusDock } from '@/components/shared/GlobalStatusDock'
import { cn, parseSteps } from '@/utils'
import { withBasePath } from '@/constants/basePath'

type Category = { id: number; name: string }

type ApiCategory = { id: number; name: string }

type ApiProgram = Record<string, unknown> & {
  id: number; name: string; steps_json: string;
  usage_count: number; user_id: number; user_name: string; creation_date: string; update_date: string; is_active: number;
  category_id?: number | null;
  description?: string | null;
  reference_type?: 'absolute' | 'relative' | null;
}

function ProgramsPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { sendCommand, espConnectionStatus, clientConnectionStatus } = useMqtt()
  const warnOffline = useOfflineNotice()
  const { users } = useCurrentUser()
  const isConnected = espConnectionStatus === ConnectionStatusEnum.Online && clientConnectionStatus === ConnectionStatusEnum.Online

  const [programs, setPrograms] = useState<Program[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Steps modal
  const [isStepsModalOpen, setIsStepsModalOpen] = useState(false)
  const [selectedProgram, setSelectedProgram] = useState<Program | null>(null)

  // Select grill modal
  const [programToExecute, setProgramToExecute] = useState<Program | null>(null)
  const [isSelectOpen, setIsSelectOpen] = useState(false)
  const [isExecuting, setIsExecuting] = useState(false)

  // Categories
  const [categories, setCategories] = useState<Category[]>([])

  // Filters
  const [isFiltersOpen, setIsFiltersOpen] = useState(false)
  const [searchId, setSearchId] = useState('')
  const [searchName, setSearchName] = useState('')
  const [selectedCreator, setSelectedCreator] = useState<'all' | number>('all')
  const [selectedCategory, setSelectedCategory] = useState<'all' | number>('all')
  const [initializedFromUrl, setInitializedFromUrl] = useState(false)

  // Initialize filters from URL query params once
  useEffect(() => {
    if (initializedFromUrl) return
    try {
      const id = searchParams.get('id') || ''
      const name = searchParams.get('name') || ''
      const creatorStr = searchParams.get('creator') || ''
      const creator: 'all' | number = creatorStr && !Number.isNaN(Number(creatorStr))
        ? Number(creatorStr)
        : 'all'
      const categoryStr = searchParams.get('category') || ''
      const category: 'all' | number = categoryStr && !Number.isNaN(Number(categoryStr))
        ? Number(categoryStr)
        : 'all'

      if (id) setSearchId(id)
      if (name) setSearchName(name)
      setSelectedCreator(creator)
      setSelectedCategory(category)
    } finally {
      setInitializedFromUrl(true)
    }
  }, [searchParams, initializedFromUrl])

  // Reflect filters to URL query params
  useEffect(() => {
    if (!initializedFromUrl) return
    const params = new URLSearchParams()
    if (searchId.trim()) params.set('id', searchId.trim())
    if (searchName.trim()) params.set('name', searchName.trim())
    if (selectedCreator !== 'all') params.set('creator', String(selectedCreator))
    if (selectedCategory !== 'all') params.set('category', String(selectedCategory))

    const qs = params.toString()
    const path = '/programs/list'
    router.replace(qs ? `${path}?${qs}` : path)
  }, [searchId, searchName, selectedCreator, selectedCategory, initializedFromUrl, router])

  const handleClearFilters = () => {
    setSearchId('')
    setSearchName('')
    setSelectedCreator('all')
    setSelectedCategory('all')
    router.replace('/programs/list')
  }

  useEffect(() => {
    const loadPrograms = async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(withBasePath('/api/programs'))
        if (!res.ok) throw new Error('Ezin izan dira programak kargatu')
        const data: unknown = await res.json()
        const arr = Array.isArray(data) ? (data as Record<string, unknown>[]) : []

        const mapped: Program[] = arr
          .filter((p): p is ApiProgram =>
            typeof p.id === 'number' &&
            typeof p.name === 'string' &&
            typeof p.steps_json === 'string' &&
            typeof p.usage_count === 'number' &&
            typeof p.user_id === 'number' &&
            typeof p.user_name === 'string' &&
            typeof p.creation_date === 'string' &&
            typeof p.update_date === 'string' &&
            typeof p.is_active === 'number'
          )
          .map((p) => ({
            id: p.id,
            name: p.name,
            description: typeof p.description === 'string' ? p.description : undefined,
            categoryId: typeof p.category_id === 'number' ? p.category_id : undefined,
            stepsJson: p.steps_json,
            usageCount: p.usage_count,
            userId: p.user_id,
            userName: p.user_name,
            creationDate: p.creation_date,
            updateDate: p.update_date,
            isActive: p.is_active === 1,
            referenceType: p.reference_type === 'relative' ? 'relative' : 'absolute',
          }))
        setPrograms(mapped)
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Errore ezezaguna programak kargatzean'
        setError(msg)
        toast.error(msg)
      } finally {
        setLoading(false)
      }
    }
    loadPrograms()
  }, [])

  // Load categories for mapping categoryId -> name
  useEffect(() => {
    const loadCategories = async () => {
      try {
        const res = await fetch(withBasePath('/api/categories'))
        if (!res.ok) return
        const data = await res.json()
        const arr: ApiCategory[] = Array.isArray(data) ? data : (data?.results || data?.data || [])
        const mapped: Category[] = (Array.isArray(arr) ? arr : []).map((c) => {
          if (typeof c === 'object' && c !== null) {
            const maybe = c as Record<string, unknown>
            const id = (maybe.id as number) ?? (maybe.categoryId as number)
            const name = (maybe.name as string) ?? ''
            if (typeof id === 'number' && name) return { id, name }
          }
          return { id: -1, name: 'Ezezaguna' }
        })
        setCategories(mapped)
      } catch {
        // silent, categories are optional for display
      }
    }
    loadCategories()
  }, [])

  const selectedSteps = parseSteps(selectedProgram?.stepsJson || '[]')

  const openStepsModal = (program: Program) => {
    setSelectedProgram(program)
    setIsStepsModalOpen(true)
  }

  const handleExecuteClick = (program: Program) => {
    setProgramToExecute(program)
    setIsSelectOpen(true)
  }

  const handleSelectGrill = async (side: 0 | 1) => {
    // It can go off with the modal already open.
    if (!isConnected) {
      warnOffline()
      return
    }
    try {
      setIsExecuting(true)
      if (!programToExecute) return

      const stepsJSON = JSON.parse(programToExecute.stepsJson)
      const programToRun = {
        programId: programToExecute.id,
        steps: stepsJSON || '[]',
        name: programToExecute.name,
        creatorName: programToExecute.userName,
        description: programToExecute.description,
        usageCount: programToExecute.usageCount,
        referenceType: programToExecute.referenceType,
      }

      const topic = `grill/${side}/${TOPICS.ACTION.PROGRAM.EXECUTE}`
      await sendCommand(topic, programToRun)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Errore ezezaguna programa exekutatzean'
      toast.error(msg)
    } finally {
      setIsSelectOpen(false)
      setProgramToExecute(null)
      setIsExecuting(false)
    }
  }

  const handleEdit = (program: Program) => {
    router.push(`/programs/edit?id=${program.id}`)
  }

  const handleDeleted = (programId: number) => {
    setPrograms((prev) => prev.filter((p) => p.id !== programId))
  }

  const getCategoryName = (categoryId?: number) => {
    if (!categoryId) return 'Kategoriarik gabe'
    return categories.find(c => c.id === categoryId)?.name || `${categoryId}. kategoria`
  }

  const getCreatorName = (userId: number) =>
    users.find((u) => u.id === userId)?.name || `${userId}. erabiltzailea`

  const activePrograms = programs.filter((p) => p.isActive)
  const filteredPrograms = activePrograms.filter((p) => {
    const idOk = !searchId.trim() || String(p.id) === searchId.trim()
    const nameOk = !searchName.trim() || p.name.toLowerCase().includes(searchName.toLowerCase())
    const creatorOk = selectedCreator === 'all' || p.userId === selectedCreator
    const categoryOk = selectedCategory === 'all' || p.categoryId === selectedCategory
    return idOk && nameOk && creatorOk && categoryOk
  })

  const activeChips: { key: string; label: string; onRemove: () => void }[] = []
  if (searchName.trim()) {
    activeChips.push({ key: 'name', label: `Izena: ${searchName.trim()}`, onRemove: () => setSearchName('') })
  }
  if (selectedCategory !== 'all') {
    activeChips.push({ key: 'category', label: `Kategoria: ${getCategoryName(selectedCategory)}`, onRemove: () => setSelectedCategory('all') })
  }
  if (selectedCreator !== 'all') {
    activeChips.push({ key: 'creator', label: `Egilea: ${getCreatorName(selectedCreator)}`, onRemove: () => setSelectedCreator('all') })
  }
  if (searchId.trim()) {
    activeChips.push({ key: 'id', label: `ID: #${searchId.trim()}`, onRemove: () => setSearchId('') })
  }

  const activeFilterCount = activeChips.length

  return (
    <div className="bg-gray-50 px-[12px] sm:px-4 font-sans">
      <GlobalStatusDock />

      {/* Bottom padding keeps the last card clear of the fixed status dock. */}
      <section className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-4xl flex-col pt-4 pb-[80px]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-2xl font-semibold text-slate-900">Programak</h1>
            {!loading && !error && (
              <span className="text-sm text-slate-500 tabular-nums">
                {activeFilterCount > 0
                  ? `${filteredPrograms.length} / ${activePrograms.length}`
                  : activePrograms.length}
              </span>
            )}
          </div>

          {!loading && !error && (
            <button
              type="button"
              onClick={() => setIsFiltersOpen((open) => !open)}
              aria-expanded={isFiltersOpen}
              aria-controls="programs-filters-panel"
              className={cn(
                'inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors',
                isFiltersOpen || activeFilterCount > 0
                  ? 'border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-500/25'
                  : 'border-gray-200 bg-card text-slate-700 hover:bg-gray-100',
              )}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Iragazi</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-semibold text-white tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Collapsible filters panel */}
        {!loading && !error && isFiltersOpen && (
          <div id="programs-filters-panel" className="mb-4 animate-in fade-in slide-in-from-top-2 duration-200">
            <FiltersBar
              categories={categories}
              users={users}
              searchId={searchId}
              onSearchIdChange={setSearchId}
              searchName={searchName}
              onSearchNameChange={setSearchName}
              selectedCreator={selectedCreator}
              onCreatorChange={setSelectedCreator}
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              hasActiveFilters={activeFilterCount > 0}
              onClearFilters={handleClearFilters}
              onClose={() => setIsFiltersOpen(false)}
            />
          </div>
        )}

        {/* Active filter summary chips while the panel is collapsed */}
        {!loading && !error && !isFiltersOpen && activeChips.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/15 px-3 text-xs font-medium text-blue-700 dark:text-blue-300 transition-colors hover:bg-blue-100 dark:hover:bg-blue-500/25"
              >
                <span>{chip.label}</span>
                <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-2 py-1 text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
            >
              Garbitu
            </button>
          </div>
        )}

        {/* Main content */}
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-blue-500" aria-hidden="true" />
            <p className="text-base">Programak kargatzen…</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 dark:border-red-500/30 bg-card p-6 text-center text-red-600 dark:text-red-400">
            {error}
          </div>
        ) : filteredPrograms.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-card p-8 text-center text-slate-500">
            <List className="mb-2 h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="text-base">
              {activeFilterCount > 0
                ? 'Ez dago iragazkiarekin bat datorren programarik'
                : 'Oraindik ez dago programarik'}
            </p>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-slate-100 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200"
              >
                Garbitu iragazkiak
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
            {filteredPrograms.map((p) => (
              <ProgramCard
                key={p.id}
                program={p}
                categoryName={getCategoryName(p.categoryId)}
                stepsCount={parseSteps(p.stepsJson).length}
                isConnected={isConnected}
                onViewSteps={openStepsModal}
                onExecute={handleExecuteClick}
                onEdit={handleEdit}
                onDeleted={handleDeleted}
              />
            ))}
          </div>
        )}

        {/* Modals */}
        <StepsModal
          isOpen={isStepsModalOpen}
          onClose={() => setIsStepsModalOpen(false)}
          program={selectedProgram}
          steps={selectedSteps}
        />

        <SelectGrillModal
          isOpen={isSelectOpen}
          onClose={() => (isExecuting ? null : setIsSelectOpen(false))}
          onSelect={handleSelectGrill}
          program={programToExecute}
        />

        <ProcessingModal
          isOpen={isExecuting}
          title="Prozesatzen..."
          message="Brokerrera konektatzen eta programa argitaratzen. Itxaron mesedez."
        />
      </section>
    </div>
  )
}

export default function ProgramsPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-[calc(100dvh-56px)] flex-col items-center justify-center gap-3 bg-gray-50 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" aria-hidden="true" />
        <p className="text-base">Programak kargatzen…</p>
      </div>
    }>
      <ProgramsPageContent />
    </Suspense>
  )
}
