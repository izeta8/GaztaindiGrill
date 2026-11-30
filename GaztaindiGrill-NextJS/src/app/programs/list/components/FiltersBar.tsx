"use client"

import { X } from 'lucide-react'
import type { User } from '@/types'

type Category = { id: number; name: string }

type Props = {
  categories: Category[]
  users: User[]
  searchName: string
  onSearchNameChange: (value: string) => void
  selectedCreator: 'all' | number
  onCreatorChange: (value: 'all' | number) => void
  selectedCategory: 'all' | number
  onCategoryChange: (value: 'all' | number) => void
  searchId: string
  onSearchIdChange: (value: string) => void
  hasActiveFilters: boolean
  onClearFilters: () => void
  onClose: () => void
}

const fieldClasses =
  'min-h-[44px] w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20'

export function FiltersBar({
  categories,
  users,
  searchName,
  onSearchNameChange,
  selectedCreator,
  onCreatorChange,
  selectedCategory,
  onCategoryChange,
  searchId,
  onSearchIdChange,
  hasActiveFilters,
  onClearFilters,
  onClose,
}: Props) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-900">Iragazkiak</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Itxi iragazkiak"
          className="inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </div>

      {/* Two columns on desktop, stacks to one on narrow screens or with a large phone font. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] gap-3">
        <div>
          <label htmlFor="filter-name" className="mb-1 block text-xs font-medium text-slate-500">
            Izena
          </label>
          <input
            id="filter-name"
            type="text"
            className={fieldClasses}
            placeholder="Iragazi izenaren arabera"
            value={searchName}
            onChange={(e) => onSearchNameChange(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="filter-category" className="mb-1 block text-xs font-medium text-slate-500">
            Kategoria
          </label>
          <select
            id="filter-category"
            className={fieldClasses}
            value={selectedCategory}
            onChange={(e) => {
              const val = e.target.value
              onCategoryChange(val === 'all' ? 'all' : Number(val))
            }}
          >
            <option value="all">Kategoria guztiak</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-creator" className="mb-1 block text-xs font-medium text-slate-500">
            Egilea
          </label>
          <select
            id="filter-creator"
            className={fieldClasses}
            value={selectedCreator}
            onChange={(e) => {
              const val = e.target.value
              onCreatorChange(val === 'all' ? 'all' : Number(val))
            }}
          >
            <option value="all">Egile guztiak</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-id" className="mb-1 block text-xs font-medium text-slate-500">
            IDa
          </label>
          <input
            id="filter-id"
            type="text"
            inputMode="numeric"
            className={fieldClasses}
            placeholder="Iragazi IDaren arabera"
            value={searchId}
            onChange={(e) => onSearchIdChange(e.target.value)}
          />
        </div>
      </div>

      {hasActiveFilters && (
        <div className="mt-3 flex justify-end border-t border-gray-100 pt-3">
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex min-h-[40px] items-center rounded-xl bg-slate-100 px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-200"
          >
            Garbitu iragazkiak
          </button>
        </div>
      )}
    </div>
  )
}
