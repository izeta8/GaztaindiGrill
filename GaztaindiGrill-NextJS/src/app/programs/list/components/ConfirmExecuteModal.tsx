"use client"

import { Modal } from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import type { Program } from "@/types"

interface Props {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  program: Program | null
}

export function ConfirmExecuteModal({ isOpen, onClose, onConfirm, program }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Exekuzioa baieztatu</h3>
        <p className="text-sm text-gray-700">
          {program ? (
            <>&quot;{program.name}&quot; programa exekutatu nahi duzu?</>
          ) : (
            'Programa hau exekutatu nahi duzu?'
          )}
        </p>
        <div className="flex gap-3 mt-6">
          <Button onClick={onClose} variant="secondary" className="flex-1">Utzi</Button>
          <Button onClick={onConfirm} className="flex-1">Abiarazi</Button>
        </div>
      </div>
    </Modal>
  )
}
