"use client"

import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'

type ReferenceTypeInfoModalProps = {
  isOpen: boolean
  onClose: () => void
}

export function ReferenceTypeInfoModal({ isOpen, onClose }: ReferenceTypeInfoModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="p-6 space-y-4 text-sm text-gray-700">
        <h3 className="text-lg font-semibold text-gray-900">Exekuzio modua</h3>

        <div>
          <p className="font-medium text-gray-900">Absolutua</p>
          <p>
            Altuera-pauso bakoitzak balio finko batera eramaten du parrilla, kontuan hartuta % 100 goi-goian dela eta % 0 txingarretan.
            % 20ko pauso batek beti % 20an uzten du.
          </p>
        </div>

        <div>
          <p className="font-medium text-gray-900">Erlatiboa</p>
          <p>
            Altuera-pauso bakoitza Abiarazi sakatzean parrillak duen altuerari gehitzen zaio.
            Parrilla % 40an badago, +20ko pauso batek % 60ra igoko du eta -20ko batek % 20ra jaitsiko du.
            Batura 0tik behera edo 100etik gora badoa, mugan geratuko da.
          </p>
        </div>

        <div>
          <p className="font-medium text-gray-900">Zer aldatzen da moduaren arabera</p>
          <ul className="mt-1 space-y-1 list-disc pl-5">
            <li>
              <span className="font-medium">Altuera (aktuadorea):</span> aldatzen den gauza bakarra da.
              % 0 behe-behean da, txingarren ondoan, eta % 100 goi-goian.
            </li>
            <li>
              <span className="font-medium">Inklinazio motorra:</span> beti absolutua da. 0° parrilla
              horizontalean dago eta 180° buelta emanda.
            </li>
            <li>
              <span className="font-medium">Tenperatura eta itxaronaldiak:</span> berdinak dira bi moduetan.
            </li>
          </ul>
        </div>

        <Button onClick={onClose} className="w-full">
          Ados
        </Button>
      </div>
    </Modal>
  )
}
