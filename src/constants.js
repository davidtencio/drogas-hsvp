// Constantes y ayudas compartidas de la aplicacion (antes al inicio de App.jsx).
// --- CONFIGURACION ---
export const INITIAL_MEDICATIONS = [
  { id: 'morf-15', name: 'MORFINA 15 MG', type: 'Estupefaciente', unitPrice: 0, quota: 0 },
  { id: 'fent-50', name: 'FENTANYL 50 MCG', type: 'Estupefaciente', unitPrice: 0, quota: 0 },
  { id: 'diaz-10', name: 'DIAZEPAM 10 MG', type: 'Psicotropico', unitPrice: 0, quota: 0 },
  { id: 'midaz-15', name: 'MIDAZOLAM 15 MG', type: 'Psicotropico', unitPrice: 0, quota: 0 },
  { id: 'clon-2', name: 'CLONAZEPAM 2 MG', type: 'Psicotropico', unitPrice: 0, quota: 0 },
  { id: 'feno-50', name: 'FENOBARBITAL 50 MG', type: 'Psicotropico', unitPrice: 0, quota: 0 },
];
export const INITIAL_SERVICES = ['EMERGENCIAS', 'MEDICINA', 'CIRUGIA', 'PEDIATRIA', 'UCI', 'CLINICA DEL DOLOR'];
export const INITIAL_PHARMACISTS = ['2492 ESTHER HERNANDEZ', '2488 VIVIANA ESQUIVEL', '3632 GINNETTE MONTERO', '4511 JEANNETTE SALAZAR'];
export const INITIAL_CONDICIONES = ['VALIDACION', 'INCONSISTENTE', 'SUSPENDIDA', 'EGRESO'];
export const CLOSURE_LOCK_HINT =
  'Movimiento anterior a un CIERRE 24 HORAS: el periodo esta cerrado y el dato es inmutable.';
// Unicos campos que se pueden escribir sobre un movimiento ya congelado por un
// CIERRE 24 HORAS: anotaciones posteriores que no alteran cantidades ni saldos
// (verificacion cruzada y seguimiento de recetas abiertas). Debe mantenerse en
// sincronia con la lista equivalente de firestore.rules.
export const CLOSURE_EDITABLE_FIELDS = [
  'crossCheckPharmacist',
  'crossCheckedAt',
  'rxUsed',
  'rxAdjusted',
  'rxAdjustedAt',
  'rxAdjustedBy',
  'rxAdjustedFrom',
];
export const MED_TYPES = ['Estupefaciente', 'Psicotropico', 'Otros'];
export const PAGE_SIZE = 25;
export const ORG_ID = 'hsvp';
export const MED_HISTORY_SYNC_ERROR = 'No se pudo confirmar el historial del medicamento con el servidor. Revise la conexion y reintente.';
export const CR_TIMEZONE = 'America/Costa_Rica';
export const ENV_MAX_RECORDS = Number.parseInt(import.meta.env.VITE_MAX_RECORDS || '', 10);
export const DEFAULT_MAX_RECORDS = Number.isFinite(ENV_MAX_RECORDS) && ENV_MAX_RECORDS > 0 ? ENV_MAX_RECORDS : 40000;
export const INITIAL_CLOUD_LOAD = 200;
export const LOAD_MORE_BATCH_SIZE = 200;
export const SOFT_MEMORY_CAP_MULTIPLIER = 5;
export const MAX_PENDING_WRITES = 200;
export const MAX_SYNC_EVENTS = 200;
// Cache local (offline fallback): mantenemos solo los N mas recientes por coleccion
// para no saturar el cupo de localStorage (~5 MB). Firestore sigue siendo la fuente de verdad.
export const LOCAL_CACHE_TX_LIMIT = 200;
export const LOCAL_CACHE_EXP_LIMIT = 200;
export const LOCAL_CACHE_BITACORA_LIMIT = 100;
export const WRITE_BATCH_SIZE = 200;
export const BACKUP_SCHEMA_VERSION = 3;
export const QUOTA_EXCEEDED_ERRORS = ['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED'];
export const INITIAL_MEDICATIONS_BY_ID = new Map(INITIAL_MEDICATIONS.map((m) => [m.id, m]));
export const RECOVERABLE_MED_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/i;
export const AUTO_MED_NAME_PATTERN = /^MED\s+\d+$/i;
export const getLotInitializationErrorMessage = (error = '') => {
  if (error.includes('INVALID_AMOUNT')) return 'Cada cantidad debe ser un numero entero mayor que cero.';
  if (error.includes('MISSING_LOT_NUMBER')) return 'Ingrese el numero de lote en todas las filas.';
  if (error.includes('INVALID_EXPIRATION_DATE')) return 'Ingrese una fecha de expiracion valida en todas las filas.';
  if (error.includes('DUPLICATE_LOT')) return 'No repita el mismo lote con la misma fecha de expiracion.';
  if (error === 'MISSING_LOTS') return 'Agregue al menos un lote para distribuir el saldo.';
  if (error === 'TOTAL_MISMATCH') return 'La suma de los lotes debe coincidir exactamente con el saldo.';
  return 'Revise la distribucion de lotes antes de continuar.';
};
export const forceUppercaseInput = (event) => {
  event.currentTarget.value = event.currentTarget.value.toUpperCase();
};
export const INFUSION_DOSE_PATTERN = /INFUSION:\s*([0-9]+(?:\.[0-9]+)?)\s*AMPOLLAS\s*EN\s*([0-9]+(?:\.[0-9]+)?)\s*CC\s*A\s*([0-9]+(?:\.[0-9]+)?)\s*CC\/HR\s*DURACION:\s*([0-9]+(?:\.[0-9]+)?)\s*HRS/i;
export const PRIORITY_MEDICATION_ORDER = [
  'MORFINA 15 MG',
  'DIAZEPAM 10 MG',
  'FENTANYL 50 MCG',
  'MIDAZOLAM 15 MG',
  'FENOBARBITAL 50 MG',
  'CLONAZEPAM 2 MG',
  'DIAZEPAM 5 MG',
  'LORAZEPAM 2 MG',
];
