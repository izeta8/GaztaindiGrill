"use client"

import React from 'react'

type Category = { id: number; name: string }

type Props = {
  categories: Category[]
  searchName: string
  onSearchNameChange: (value: string) => void
  searchCreator: string
  onSearchCreatorChange: (value: string) => void
  selectedCategory: 'all' | number
  onCategoryChange: (value: 'all' | number) => void
  searchId: string
  onSearchIdChange: (value: string) => void
  onClearFilters: () => void
}

export function FiltersBar({
  categories,
  searchName,
  onSearchNameChange,
  searchCreator,
  onSearchCreatorChange,
  selectedCategory,
  onCategoryChange,
  searchId,
  onSearchIdChange,
  onClearFilters,
}: Props) {
  return (
    <div className="space-y-3">
      
      {/* Program ID + Clear filters */}
      <div className="flex gap-2">
        <input
          type="text"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Iragazi IDaren arabera"
          value={searchId}
          onChange={(e) => onSearchIdChange(e.target.value)}
        />
        <button
          type="button"
          onClick={onClearFilters}
          className="shrink-0 rounded-md border border-gray-300 px-3 py-2 text-sm bg-gray-100 hover:bg-gray-200 text-gray-700"
          title="Garbitu iragazkiak"
        >
          Garbitu
        </button>
      </div>

      {/* Program name + Creator name */}
      {/* Two columns while the placeholders fit, one with a large font */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
        <input
          type="text"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Iragazi izenaren arabera"
          value={searchName}
          onChange={(e) => onSearchNameChange(e.target.value)}
        />
        <input
          type="text"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Iragazi egilearen arabera"
          value={searchCreator}
          onChange={(e) => onSearchCreatorChange(e.target.value)}
        />
      </div>

      {/* Category selector */}
      <select
        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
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
  )
}

