// The firmware sends error CODES, never display text: the wording lives here so that changing
// a message never means reflashing the grill. 
// Keep the keys in sync with the ERROR_* constants in GaztaindiGrill/lib/Grill/GrillConstants.h.
export const COMMAND_ERROR_MESSAGES: Record<string, string> = {
  invalid_json: 'Parrillak ez du agindua ulertu',
  no_steps: 'Programak ez du pausorik',
  no_rotor: 'Parrilla honek ez du errotorerik',
  rotation_out_of_range: 'Biraketak 0 eta 359 gradu artean egon behar du',
  mode_change_denied: 'Ezin da modua aldatu programa bat martxan dagoenean',
  no_program_running: 'Ez dago programarik martxan',
  encoder_not_answering: 'Enkoderrak ez du erantzuten: ezin da programa erlatibo bat abiarazi',
  rotation_unsafe: 'Ezin da biratu: parrillak ezin izan du altuera seguru batera igo',
  no_sensor: 'Parrilla honek ez du termoparerik: programak tenperatura-pausoak ditu',
  step_not_editable: 'Pauso hau ezin da editatu: amaitu da, ekintza bat da edo mota aldatu nahi zaio',
  rotor_busy: 'Errotorea okupatuta dago: itxaron mugimendua edo martxan dagoen programa amaitu arte',
  resetting: 'Parrilla berrezartzen ari da, itxaron segundo batzuk',
}

// Falls back to a generic message so a firmware that
// is newer than this client never shows an empty toast.
export function commandErrorMessage(code?: string): string {
  if (code && COMMAND_ERROR_MESSAGES[code]) return COMMAND_ERROR_MESSAGES[code]
  return 'Ezin izan da ekintza burutu'
}
