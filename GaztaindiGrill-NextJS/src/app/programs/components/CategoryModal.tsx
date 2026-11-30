"use client"

import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

type CategoryModalProps = {
  isOpen: boolean
  onClose: () => void
  newCategoryName: string
  setNewCategoryName: (v: string) => void
  onCreate: () => void
  isCreating: boolean
}

export function CategoryModal({
  isOpen,
  onClose,
  newCategoryName,
  setNewCategoryName,
  onCreate,
  isCreating
}: CategoryModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={() => !isCreating && onClose()}>
      <div className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Kategoria sortu</h3>
        <div className="space-y-4">
          <Input
            label="Kategoriaren izena"
            value={newCategoryName}
            onChange={setNewCategoryName}
            placeholder="Adib.: Haragia"
            required
          />
        </div>
        <div className="flex gap-3 mt-6">
          <Button
            onClick={onClose}
            variant="secondary"
            className="flex-1"
            disabled={isCreating}
          >
            Utzi
          </Button>
          <Button
            onClick={onCreate}
            className="flex-1"
            disabled={isCreating || !newCategoryName.trim()}
          >
            {isCreating ? 'Sortzen...' : 'Sortu'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
