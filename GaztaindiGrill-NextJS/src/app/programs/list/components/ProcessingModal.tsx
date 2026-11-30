"use client"

import { Modal } from "@/components/ui/Modal"

interface Props {
  isOpen: boolean
  title?: string
  message?: string
}

export function ProcessingModal({ isOpen, title = 'Prozesatzen...', message = 'Brokerrera konektatzen eta programa argitaratzen. Itxaron mesedez.' }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={() => { /* block closing while processing */ }}>
      <div className="flex flex-col items-center p-6 text-center">
        <div className="mb-4 h-10 w-10 animate-spin rounded-full border-4 border-blue-500/20 border-t-blue-600" />
        <h3 className="mb-2 text-lg font-semibold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-600">{message}</p>
      </div>
    </Modal>
  )
}
