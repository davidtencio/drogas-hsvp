import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection, deleteField, doc, getCountFromServer, getDoc, getDocs, getDocsFromServer, limit,
  onSnapshot, orderBy, query, setDoc, startAfter, where, writeBatch,
} from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AppHeader from './components/AppHeader';
import LoginScreen from './components/LoginScreen';
import Sidebar from './components/Sidebar';
import StorageBlockedBanner from './components/StorageBlockedBanner';
import {
  AUTO_MED_NAME_PATTERN, BACKUP_SCHEMA_VERSION, CLOSURE_EDITABLE_FIELDS, CR_TIMEZONE,
  DEFAULT_MAX_RECORDS, getLotInitializationErrorMessage, INFUSION_DOSE_PATTERN, INITIAL_CLOUD_LOAD,
  INITIAL_CONDICIONES, INITIAL_MEDICATIONS, INITIAL_MEDICATIONS_BY_ID, INITIAL_PHARMACISTS,
  INITIAL_SERVICES, LOAD_MORE_BATCH_SIZE, LOCAL_CACHE_BITACORA_LIMIT, LOCAL_CACHE_EXP_LIMIT,
  LOCAL_CACHE_TX_LIMIT, MAX_PENDING_WRITES, MAX_SYNC_EVENTS, MED_HISTORY_SYNC_ERROR, ORG_ID,
  PAGE_SIZE, PRIORITY_MEDICATION_ORDER, QUOTA_EXCEEDED_ERRORS, RECOVERABLE_MED_ID_PATTERN,
  SOFT_MEMORY_CAP_MULTIPLIER, WRITE_BATCH_SIZE,
} from './constants';
import { auth, db, googleProvider } from './firebase';
import ConfirmPromptModal from './modals/ConfirmPromptModal';
import ObservationModal from './modals/ObservationModal';
import SecurityPromptModal from './modals/SecurityPromptModal';
import TransactionModal from './modals/TransactionModal';
import { memberDocPath, resolveAccess } from './utils/access';
import { getBackupChecksumSource, getBackupSummary } from './utils/backup';
import {
  CLOSURE_24H_TURNO, compareTransactionsAsc, compareTransactionsDesc, computeMedStock,
  computeTotalReponer, getClosureCutoffByMedId, getDisplayTimestamp, getLastBalanceAnchor,
  getOpenRxRemaining, getThirdShiftDispensedByClosureId, getTransactionTimestamp, isClosure24h,
  isThirdShiftClosure, isTransactionLocked, mergeClosureCutoffs, mergeTransactionsById,
  nextOpenRxUse, parseCurrency, parseDateTime,
} from './utils/inventory';
import { createLiveHistory, replaceMedicationHistory } from './utils/liveHistory';
import { buildLotStockReport } from './utils/lotReport';
import { downloadLotStockReportPDF } from './utils/lotReportPdf';
import {
  allocateLotsFEFO, compareLotsFEFO, condenseLotsByIdentity, formatLotExpirationDate,
  getAvailableLots, getExpiredLotKey, getLotInventorySummary, getLotOriginEditState, getLotUsage,
  isLotExpired, planExpiredDisposal, planLotCorrection, planLotRecount, summarizeLotIntegrityGate,
  validateLotAllocations, validateLotEntry, validateLotInitialization,
} from './utils/lots';
import AuditoriaView from './views/AuditoriaView';
import BitacoraView from './views/BitacoraView';
import ConfigView from './views/ConfigView';
import DashboardView from './views/DashboardView';
import KardexView from './views/KardexView';
import SolicitudView from './views/SolicitudView';

const App = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [medications, setMedications] = useState(INITIAL_MEDICATIONS);
  const [selectedMedId, setSelectedMedId] = useState(INITIAL_MEDICATIONS[0].id);
  const [editingMedId, setEditingMedId] = useState(null);
  const [editingTransactionId, setEditingTransactionId] = useState(null);
  const [editingExpedienteId, setEditingExpedienteId] = useState(null);
  const [isQuickIngreso, setIsQuickIngreso] = useState(false);
  const [showCatalogMenu, setShowCatalogMenu] = useState(false);
  const [services, setServices] = useState(INITIAL_SERVICES);
  const [pharmacists, setPharmacists] = useState(INITIAL_PHARMACISTS);
  const [rxTypeValue, setRxTypeValue] = useState('CERRADA');
  const [cloudStatus, setCloudStatus] = useState('Sincronizando...');
  const [condiciones, setCondiciones] = useState(INITIAL_CONDICIONES);
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [syncErrors, setSyncErrors] = useState([]);
  const [syncEvents, setSyncEvents] = useState([]);
  const [restoreAuditLog, setRestoreAuditLog] = useState([]);
  const [backupAuditLog, setBackupAuditLog] = useState([]);
  const [backupInProgress, setBackupInProgress] = useState(false);
  const [lotInitializationByMedId, setLotInitializationByMedId] = useState({});
  const [lotInitializationMedId, setLotInitializationMedId] = useState('');
  const [lotInitializationTargetStock, setLotInitializationTargetStock] = useState(0);
  const [lotInitializationRows, setLotInitializationRows] = useState([]);
  const [lotInitializationPharmacist, setLotInitializationPharmacist] = useState('');
  const [lotInitializationSaving, setLotInitializationSaving] = useState(false);
  const [lotIntegrityAuditByMedId, setLotIntegrityAuditByMedId] = useState({});
  const [lotIntegrityVerifying, setLotIntegrityVerifying] = useState(false);
  const [lotExplorerMedId, setLotExplorerMedId] = useState(INITIAL_MEDICATIONS[0].id);
  const [lotExplorerResult, setLotExplorerResult] = useState(null);
  const [lotExplorerLoading, setLotExplorerLoading] = useState(false);
  const [lotExplorerShowDepleted, setLotExplorerShowDepleted] = useState(false);
  const [disposalLotKeys, setDisposalLotKeys] = useState([]);
  const [disposalPharmacist, setDisposalPharmacist] = useState(INITIAL_PHARMACISTS[0] || '');
  const [disposalNote, setDisposalNote] = useState('');
  const [disposalSaving, setDisposalSaving] = useState(false);
  const [lotReportGenerating, setLotReportGenerating] = useState(false);
  const [adjustLotMode, setAdjustLotMode] = useState('recuento');
  const [adjustLotContext, setAdjustLotContext] = useState(null);
  const [adjustLotRows, setAdjustLotRows] = useState([]);
  const [adjustLotLoading, setAdjustLotLoading] = useState(false);
  const [adjustLotSaving, setAdjustLotSaving] = useState(false);
  const [adjustCorrectionSourceId, setAdjustCorrectionSourceId] = useState('');
  const [adjustCorrectionLotNumber, setAdjustCorrectionLotNumber] = useState('');
  const [adjustCorrectionExpirationDate, setAdjustCorrectionExpirationDate] = useState('');
  const [totalTransactionsCount, setTotalTransactionsCount] = useState(0);
  // Cortes de cierre persistidos en Firestore (coleccion closureLocks): medId -> timestamp.
  // Son la fuente que tambien leen las reglas de seguridad; en pantalla se fusionan
  // con los cierres que esten cargados en memoria.
  const [closureLocksByMedId, setClosureLocksByMedId] = useState({});
  const [docSyncInFlight, setDocSyncInFlight] = useState(false);
  const [queueOverflow, setQueueOverflow] = useState(false);
  const [writeBlockedByStorage, setWriteBlockedByStorage] = useState(false);
  const [showHistoric, setShowHistoric] = useState(false);
  const [kardexSearch, setKardexSearch] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [configMedSearch, setConfigMedSearch] = useState('');
  const [editingConfigMedId, setEditingConfigMedId] = useState(null);
  const [configMedNameDraft, setConfigMedNameDraft] = useState('');
  const [adjustMedId, setAdjustMedId] = useState(INITIAL_MEDICATIONS[0].id);
  const [adjustBalanceValue, setAdjustBalanceValue] = useState('');
  const [adjustPharmacist, setAdjustPharmacist] = useState(INITIAL_PHARMACISTS[0] || '');
  const [maxRecordsLimit, setMaxRecordsLimit] = useState(DEFAULT_MAX_RECORDS);
  const [maxRecordsDraft, setMaxRecordsDraft] = useState(String(DEFAULT_MAX_RECORDS));
  const [kardexRecentPage, setKardexRecentPage] = useState(1);
  const [kardexHistoricPage, setKardexHistoricPage] = useState(1);
  const [auditoriaPage, setAuditoriaPage] = useState(1);
  const [bitacoraPage, setBitacoraPage] = useState(1);
  const [dosisType, setDosisType] = useState('UNICA'); // UNICA | INFUSION
  const [cierreTurnoValue, setCierreTurnoValue] = useState('SEGUNDO TURNO');
  const [crossCheckPharmacistValue, setCrossCheckPharmacistValue] = useState(INITIAL_PHARMACISTS[0] || '');
  const [openRxPharmacistValue, setOpenRxPharmacistValue] = useState(INITIAL_PHARMACISTS[0] || '');
  const [openRxAmountValue, setOpenRxAmountValue] = useState('');
  const [repeatConditionValue, setRepeatConditionValue] = useState(INITIAL_CONDICIONES[0] || '');
  const [repeatPharmacistValue, setRepeatPharmacistValue] = useState(INITIAL_PHARMACISTS[0] || '');
  const [securityPromptOpen, setSecurityPromptOpen] = useState(false);
  const [securityPromptValue, setSecurityPromptValue] = useState('');
  const [confirmPromptOpen, setConfirmPromptOpen] = useState(false);
  const [confirmPromptMessage, setConfirmPromptMessage] = useState('');
  const [observationView, setObservationView] = useState(null);
  const securityPromptResolverRef = useRef(null);
  const confirmPromptResolverRef = useRef(null);
  const [requestQuantities, setRequestQuantities] = useState({});
  const [requestPharmacist, setRequestPharmacist] = useState('');
  const [selectedRequestMeds, setSelectedRequestMeds] = useState({});
  const [pendingOpenRxTransaction, setPendingOpenRxTransaction] = useState(null);
  const [pendingOpenRxAdjustTransaction, setPendingOpenRxAdjustTransaction] = useState(null);
  const [openRxAdjustValue, setOpenRxAdjustValue] = useState('');
  const [openRxAdjustPharmacistValue, setOpenRxAdjustPharmacistValue] = useState(INITIAL_PHARMACISTS[0] || '');
  const [pendingRepeatExpediente, setPendingRepeatExpediente] = useState(null);
  // Data States moved up
  const [transactions, setTransactions] = useState([
    {
      id: 1,
      date: '27/08/2025 13:34',
      medId: 'morf-15',
      type: 'IN',
      amount: 184,
      service: 'INGRESO A INVENTARIO',
      pharmacist: '2492 ESTHER HERNANDEZ',
      prescription: '',
      cama: '',
      rxType: 'CERRADA',
      rxQuantity: 0,
      rxUsed: 0,
    },
  ]);
  const [expedientes, setExpedientes] = useState([
    {
      id: 1,
      fecha: '27/08/2025 21:27',
      servicio: 'EMERGENCIAS',
      cedula: '107910955',
      receta: '9851303L',
      medicamento: 'DIAZEPAM 10 MG',
      dosis: '1 AMP STAT',
      condicion: 'VALIDACION',
      farmaceutico: '2488 VIVIANA ESQUIVEL',
    },
  ]);
  const [bitacora, setBitacora] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState('');
  const [cloudReady, setCloudReady] = useState(false);
  const [collectionLoadState, setCollectionLoadState] = useState({
    transactions: { loading: false, hasMore: true },
    expedientes: { loading: false, hasMore: true },
    bitacora: { loading: false, hasMore: true },
  });
  // Estado de la carga COMPLETA de movimientos por medicamento (where medId==X).
  // La carga global paginada por createdAt deja fuera rebajos con createdAt
  // desfasado; para el Kardex (que es por medicamento) cargamos todo el medicamento
  // y asi saldo, "X de Y" y el total del cierre quedan completos. medId -> estado.
  const [medLoadStatus, setMedLoadStatus] = useState({}); // 'loading' | 'complete' | 'error'
  const liveHistoryRef = useRef(null);
  const [historyReadMetrics, setHistoryReadMetrics] = useState(null);
  const pendingWritesRef = useRef([]);
  // Cortes de CIERRE 24 HORAS ya publicados en Firestore por el efecto de
  // retrocompatibilidad, y bandera para silenciarlo mientras el cierre de periodo
  // o una restauracion estan liberando candados (si volviera a publicarlos, las
  // reglas rechazarian el borrado del historial que esas operaciones deben purgar).
  const closureLockSyncRef = useRef({});
  const suppressClosureLockSyncRef = useRef(false);
  const isFlushingRef = useRef(false);
  const retryTimeoutRef = useRef(null);
  const persistTimeoutRef = useRef(null);
  const retryCountRef = useRef(0);
  const kardexSearchRef = useRef(null);
  const restoreInputRef = useRef(null);
  const lastDocRefs = useRef({
    transactions: null,
    expedientes: null,
    bitacora: null,
  });
  const [auditoriaSearch, setAuditoriaSearch] = useState('');
  const dataDocPath = authUser ? `orgData/${ORG_ID}` : `appState/${authUser?.uid || 'anon'}`;

  const toUpper = (value) => (value ? value.toString().toUpperCase().trim() : '');
  const toCatalogId = (value) =>
    toUpper(value)
      .replace(/[\\/]/g, '-')
      .replace(/\s+/g, '_');
  const paginate = (items, page) => {
    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    const current = Math.min(Math.max(page, 1), totalPages);
    return {
      page: current,
      totalPages,
      items: items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
    };
  };
  const parseInfusionDose = (dosis) => {
    const text = (dosis || '').toString();
    const match = text.match(INFUSION_DOSE_PATTERN);
    if (!match) return null;
    return { amps: match[1], vol: match[2], vel: match[3], dur: match[4] };
  };
  const startConfigMedicationEdit = (medication) => {
    setEditingConfigMedId(medication.id);
    setConfigMedNameDraft(medication.name || '');
  };
  const saveConfigMedicationName = () => {
    if (!editingConfigMedId) return;
    const normalizedName = toUpper(configMedNameDraft);
    if (!normalizedName) {
      alert('Ingrese un nombre valido para el medicamento.');
      return;
    }
    setMedications(
      medications.map((m) => (m.id === editingConfigMedId ? { ...m, name: normalizedName } : m)),
    );
    setEditingConfigMedId(null);
    setConfigMedNameDraft('');
  };
  const saveMaxRecordsLimit = async () => {
    const parsed = Number.parseInt(maxRecordsDraft, 10);
    if (!Number.isFinite(parsed) || parsed < 1000) {
      alert('Ingrese un limite valido (minimo 1000).');
      return;
    }
    try {
      await setDoc(doc(db, dataDocPath), { maxRecords: parsed }, { merge: true });
      setMaxRecordsLimit(parsed);
      setCloudStatus('Sincronizado');
      alert('Limite de registros actualizado.');
    } catch {
      setCloudStatus('Sin conexion');
      alert('No se pudo actualizar el limite de registros.');
    }
  };
  const applyManualBalanceAdjustment = () => {
    requestSecurityKey().then((ok) => {
      if (!ok) return;
    const medId = adjustMedId || selectedMedId;
    if (lotInitializationByMedId[medId]?.completed) {
      alert('El ajuste absoluto esta bloqueado para medicamentos con lotes inicializados. Registre una entrada o salida trazable para corregir el saldo.');
      return;
    }
    const amount = parseInt(adjustBalanceValue, 10);
    if (!medId || !Number.isFinite(amount) || amount < 0) {
      alert('Ingrese un saldo valido (entero mayor o igual a 0).');
      return;
    }
    const now = new Date().toLocaleString('es-CR', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: true,
      timeZone: CR_TIMEZONE,
    });
    const newAdjustment = {
      id: Date.now(),
      date: now,
      createdAt: Date.now(),
      medId,
      type: 'IN',
      amount: 0,
      service: 'AJUSTE MANUAL DE SALDO',
      cama: '',
      prescription: '',
      rxType: 'CERRADA',
      rxQuantity: 0,
      rxUsed: 0,
      pharmacist: toUpper(adjustPharmacist || pharmacists[0] || ''),
      isCierre: true,
      cierreTurno: 'AJUSTE MANUAL SALDO',
      totalRecetas: 0,
      totalMedicamento: amount,
    };
    const okAdjust = enqueueWrite({ type: 'set', collection: 'transactions', id: newAdjustment.id, data: newAdjustment });
    if (!okAdjust) {
      notifyWriteFailed('el ajuste manual');
      return;
    }
    setTransactions((previous) => mergeTransactionsById(previous, [newAdjustment]));
    setAdjustBalanceValue('');
    alert('Ajuste manual de saldo aplicado.');
    });
  };
  const requestSecurityKey = () =>
    new Promise((resolve) => {
      securityPromptResolverRef.current = resolve;
      setSecurityPromptValue('');
      setSecurityPromptOpen(true);
    });
  const resolveSecurityPrompt = (accepted) => {
    const ok = accepted && securityPromptValue === '1984';
    const resolver = securityPromptResolverRef.current;
    securityPromptResolverRef.current = null;
    setSecurityPromptOpen(false);
    setSecurityPromptValue('');
    if (resolver) resolver(ok);
  };
  const requestStyledConfirm = (message) =>
    new Promise((resolve) => {
      confirmPromptResolverRef.current = resolve;
      setConfirmPromptMessage(message || 'Confirme para continuar.');
      setConfirmPromptOpen(true);
    });
  const resolveStyledConfirm = (accepted) => {
    const resolver = confirmPromptResolverRef.current;
    confirmPromptResolverRef.current = null;
    setConfirmPromptOpen(false);
    setConfirmPromptMessage('');
    if (resolver) resolver(Boolean(accepted));
  };
  const downloadDatabaseBackup = async () => {
    if (!authUser || backupInProgress) return;
    if (pendingCount > 0) {
      alert('Sincronice los movimientos pendientes antes de generar un respaldo completo.');
      return;
    }
    setBackupInProgress(true);
    setCloudStatus('Generando respaldo completo...');
    try {
      const loadCompleteCollection = async (name) => {
        const snap = await getDocsFromServer(collection(db, dataDocPath, name));
        return snap.docs.map((item) => {
          const data = item.data();
          return { ...data, id: data.id ?? item.id };
        });
      };
      const [allTransactions, allExpedientes, allBitacora] = await Promise.all([
        loadCompleteCollection('transactions'),
        loadCompleteCollection('expedientes'),
        loadCompleteCollection('bitacora'),
      ]);
      const completeData = {
        medications,
        selectedMedId,
        maxRecords: maxRecordsLimit,
        services,
        pharmacists,
        condiciones,
        lotInitializationByMedId,
        transactions: allTransactions,
        expedientes: allExpedientes,
        bitacora: allBitacora,
      };
      const summary = getBackupSummary(completeData);
      const checksum = btoa(unescape(encodeURIComponent(getBackupChecksumSource(summary, selectedMedId, maxRecordsLimit))));
      const payload = {
        backupSchemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        orgId: ORG_ID,
        backupCoverage: {
          complete: true,
          source: 'firestore-server',
          collections: ['transactions', 'expedientes', 'bitacora'],
        },
        summary,
        checksum,
        data: completeData,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `backup_drogas_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setBackupAuditLog((prev) => [
        {
          at: new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16),
          fileName: link.download,
          summary,
        },
        ...prev,
      ].slice(0, 20));
      setCloudStatus('Sincronizado');
    } catch (error) {
      console.error(error);
      setCloudStatus('Sin conexion');
      alert('No se pudo generar el respaldo completo desde Firestore. Revise la conexion e intente de nuevo.');
    } finally {
      setBackupInProgress(false);
    }
  };
  const downloadManualMarkdown = () => {
    const generatedAt = new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16);
    const stats = {
      medications: medications.length,
      transactions: transactions.length,
      expedientes: expedientes.length,
      bitacora: bitacora.length,
      services: services.length,
      pharmacists: pharmacists.length,
    };
    const md = `# Manual de Uso - Control de Drogas Hospitalizados

> Documento generado automaticamente el ${generatedAt} para servir de base en NotebookLM u otra herramienta de notebook.
> Datos actuales del sistema: ${stats.medications} medicamentos, ${stats.transactions} movimientos, ${stats.expedientes} expedientes, ${stats.bitacora} entradas de bitacora, ${stats.services} servicios, ${stats.pharmacists} farmaceuticos.

## 1. Que es la aplicacion

Sistema web del Servicio de Farmacia para el control centralizado de sustancias controladas (drogas/estupefacientes) en pacientes hospitalizados. Permite registrar ingresos y egresos, llevar un kardex por medicamento, validar la trazabilidad farmacoterapeutica contra expedientes/recetas y generar la documentacion para reposicion ante la autoridad reguladora.

Toda la informacion se sincroniza en la nube (Firebase) bajo la organizacion del centro de salud.

## 2. Conceptos clave

- **Medicamento / Sustancia controlada**: cada item del inventario con su nombre, identificador y saldo.
- **Saldo**: existencia disponible de un medicamento. Se calcula a partir de un saldo base ajustable mas los movimientos.
- **Movimiento (transaccion)**: ingreso (entrada de unidades) o egreso/rebajo (salida por dispensacion).
- **Kardex**: historial cronologico de movimientos de un medicamento, separado en Recientes e Historico segun la fecha.
- **Expediente / Receta**: respaldo clinico que justifica un egreso. Una receta puede estar abierta (en uso) o cerrada.
- **Cierre**: corte que consolida el inventario en un punto del tiempo.
- **Cierre 24 Horas**: cierre que ademas CIERRA EL PERIODO del medicamento. Todos sus movimientos anteriores (y el cierre mismo) quedan inmutables: no se pueden editar ni eliminar. El bloqueo es por medicamento, y lo posterior sigue siendo editable hasta el proximo cierre de 24 horas.
- **Farmaceutico**: responsable que firma cada operacion.

## 3. Modulos de la aplicacion

### 3.1 Dashboard (Resumen Operativo)
Vista general del estado del inventario: indicadores de uso, alertas y resumen de la operacion del dia. Punto de entrada para revisar rapidamente la situacion.

### 3.2 Kardex Individual (Kardex de Sustancias Controladas)
Historial detallado por medicamento. Muestra cada ingreso y egreso con fecha, cantidad, saldo resultante y farmaceutico responsable. Los registros se clasifican en **Recientes** e **Historico** segun su fecha visible. Se usa para auditar el movimiento de una sustancia especifica y verificar que el saldo cuadre.

Los movimientos alcanzados por un **CIERRE 24 HORAS** aparecen marcados como **CERRADO** con un candado y ya no ofrecen los botones Editar ni Eliminar: pertenecen a un periodo cerrado. Si hay que corregir algo de un periodo cerrado, se registra un movimiento nuevo o un ajuste de saldo en el periodo abierto; el historial cerrado no se reescribe. Sobre esos movimientos si se puede dejar el control cruzado y el seguimiento de recetas abiertas, porque son anotaciones que no alteran cantidades ni saldos.

### 3.3 Revisiones (Auditoria de Expedientes)
Validacion farmacoterapeutica: cruza los egresos contra los expedientes/recetas para confirmar que cada salida de sustancia controlada tenga respaldo. Permite detectar descuadres o registros sin justificacion.

### 3.4 Bitacora (Bitacora de Jornada)
Registro narrativo de la jornada: observaciones, incidencias y notas operativas del personal de guardia. Sirve como respaldo documental de lo ocurrido en cada turno.

### 3.5 Solicitud de Reposicion
Genera la solicitud para reponer existencias de sustancias controladas, consolidando los datos necesarios para el tramite ante la autoridad correspondiente.

### 3.6 Configuracion
Administracion del sistema:
- **Configuracion de Medicamentos**: renombrar medicamentos para corregir etiquetas y mostrar el nombre real en todo el sistema.
- **Uso de Registros**: monitorea cuantos registros se han usado contra el limite configurado y permite actualizar dicho limite.
- **Respaldo y Restauracion**: descargar la base completa en JSON, restaurar desde un archivo JSON y revisar la auditoria de restauraciones.
- **Ajuste Manual de Saldo**: corrige el saldo base de un medicamento; la app sigue calculando los movimientos a partir de ese ajuste.
- **Descargar Manual (Markdown)**: genera este documento.

## 4. Flujos de trabajo tipicos

### Registrar un egreso (dispensacion)
1. Seleccionar el medicamento.
2. Indicar la cantidad dispensada y el farmaceutico responsable.
3. Asociar el expediente/receta que respalda la salida.
4. Confirmar; el saldo se actualiza y queda en el kardex.

### Registrar un ingreso
1. Seleccionar el medicamento.
2. Indicar la cantidad recibida y el farmaceutico.
3. Confirmar; el saldo aumenta y el ingreso queda en el kardex.

### Cerrar / auditar
1. Revisar en Kardex que los saldos cuadren.
2. En Revisiones, validar que los egresos tengan expediente.
3. Registrar observaciones en la Bitacora.

### Reponer existencias
1. Ir a Solicitud de Reposicion.
2. Consolidar los medicamentos y cantidades a solicitar.
3. Generar la solicitud para el tramite.

## 5. Respaldo de datos
Desde Configuracion se puede **Descargar Base JSON** (respaldo completo) y **Cargar y Restaurar JSON**. Cada restauracion queda en la auditoria de restauraciones de la sesion. Se recomienda descargar el respaldo periodicamente.

## 6. Buenas practicas
- Verificar siempre el farmaceutico responsable antes de confirmar un movimiento.
- No registrar egresos sin su expediente/receta de respaldo.
- Revisar el indicador de Uso de Registros para no superar el limite.
- Usar el Ajuste Manual de Saldo solo para correcciones justificadas.
- Descargar respaldos JSON con regularidad.

---
*Manual base autogenerado. Editelo en su notebook para ampliarlo con capturas, ejemplos y politicas internas del servicio.*
`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `manual_drogas_${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };
  const downloadFentanylNotebookMarkdown = async () => {
    const fentanyl = medications.find((med) => /FENTAN(YL|ILO)/i.test(med.name || ''));
    if (!fentanyl) {
      alert('No se encontro fentanilo en el catalogo de medicamentos.');
      return;
    }

    let reportTransactions = transactions.filter((t) => t.medId === fentanyl.id);
    if (medLoadStatus[fentanyl.id] !== 'complete') {
      const loaded = await loadAllForMed(fentanyl.id);
      if (!Array.isArray(loaded)) {
        alert('No se pudo verificar el historial completo de fentanilo. Revise la conexion o el indice de Firestore e intente de nuevo.');
        return;
      }
      reportTransactions = loaded;
    }

    const ordered = reportTransactions.slice().sort(compareTransactionsAsc);
    const operational = ordered.filter((t) => !t.isCierre && t.affectsGlobalStock !== false);
    const inputs = operational.filter((t) => t.type === 'IN').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const outputs = operational.filter((t) => t.type !== 'IN').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    const currentStock = (() => {
      const anchor = ordered.filter((t) => t.isCierre).sort(compareTransactionsDesc)[0];
      const anchorTime = anchor ? getTransactionTimestamp(anchor) : null;
      return operational
        .filter((t) => anchorTime === null || getTransactionTimestamp(t) > anchorTime)
        .reduce(
          (stock, t) => stock + (t.type === 'IN' ? Number(t.amount) || 0 : -(Number(t.amount) || 0)),
          Number(anchor?.totalMedicamento) || 0,
        );
    })();
    const escapeMd = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ').trim() || '—';
    const rows = ordered.map((t) => {
      const movementType = t.isCierre ? (t.isManualAdjustment ? 'AJUSTE DE SALDO' : 'CIERRE') : t.type === 'IN' ? 'INGRESO' : 'EGRESO';
      const quantity = t.isCierre ? (t.totalMedicamento ?? t.amount ?? '') : t.amount;
      return `| ${escapeMd(t.date)} | ${movementType} | ${escapeMd(quantity)} | ${escapeMd(t.service)} | ${escapeMd(t.cama)} | ${escapeMd(t.prescription)} | ${escapeMd(t.dosis)} | ${escapeMd(t.rxType)} | ${escapeMd(t.observacion)} | ${escapeMd(t.pharmacist)} |`;
    });
    const generatedAt = new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16);
    const firstDate = ordered[0]?.date || 'Sin movimientos';
    const lastDate = ordered[ordered.length - 1]?.date || 'Sin movimientos';
    const md = `# Informe de movimientos de ${escapeMd(fentanyl.name)}

> Fuente: Control de Drogas Hospitalizados (HSVP).
> Generado el ${generatedAt}, zona horaria America/Costa_Rica.
> Historial completo verificado al momento de la descarga.

## Resumen

- Medicamento: **${escapeMd(fentanyl.name)}**
- Identificador interno: **${escapeMd(fentanyl.id)}**
- Periodo registrado: **${escapeMd(firstDate)} a ${escapeMd(lastDate)}**
- Registros incluidos: **${ordered.length}**
- Total de ingresos: **${inputs} unidades**
- Total de egresos: **${outputs} unidades**
- Saldo calculado actual: **${currentStock} unidades**

## Movimientos

| Fecha | Tipo | Cantidad / saldo | Servicio | Cama | Receta | Dosis | Tipo de receta | Observacion | Farmaceutico |
|---|---|---:|---|---|---|---|---|---|---|
${rows.length ? rows.join('\n') : '| — | SIN MOVIMIENTOS | — | — | — | — | — | — | — | — |'}

## Notas para el analisis

- Los ingresos aumentan el inventario y los egresos lo disminuyen.
- Los cierres y ajustes de saldo son anclas de inventario; su cantidad representa el saldo consolidado, no una entrada ni una salida.
- Un CIERRE 24 HORAS cierra el periodo del medicamento: los movimientos hasta esa fecha son inmutables y no pueden haber sido alterados despues.
- Este archivo Markdown esta estructurado para utilizarse como fuente en NotebookLM.
`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `informe_fentanilo_notebooklm_${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };
  // El cierre de periodo y la restauracion reconstruyen la base completa, asi que
  // necesitan purgar tambien historial cerrado. Para poder hacerlo liberan antes
  // los candados, dejando registrado el motivo y la fecha (las reglas de Firestore
  // exigen esos campos para aceptar que un corte baje).
  const resetClosureLocks = async (reason) => {
    suppressClosureLockSyncRef.current = true;
    const snap = await getDocs(collection(db, dataDocPath, 'closureLocks'));
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((docSnap) => {
        batch.set(
          docSnap.ref,
          { cutoff: 0, reset: true, resetReason: reason, resetAt: Date.now() },
          { merge: true },
        );
      });
      await batch.commit();
    }
    closureLockSyncRef.current = {};
    setClosureLocksByMedId({});
    logSyncEvent('closure_locks_reset', reason);
  };

  const restoreDatabaseBackup = async (file) => {
    if (!file || !authUser) return;
    setCloudStatus('Restaurando...');
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      const backupVersion = Number(parsed?.backupSchemaVersion || 1);
      const data = parsed?.data || parsed || {};
      const incomingMedications = Array.isArray(data.medications) ? data.medications : [];
      const incomingTransactions = Array.isArray(data.transactions) ? data.transactions : [];
      const incomingExpedientes = Array.isArray(data.expedientes) ? data.expedientes : [];
      const incomingBitacora = Array.isArray(data.bitacora) ? data.bitacora : [];
      const incomingServices = Array.isArray(data.services) ? data.services : [];
      const incomingPharmacists = Array.isArray(data.pharmacists) ? data.pharmacists : [];
      const incomingCondiciones = Array.isArray(data.condiciones) ? data.condiciones : [];
      const incomingLotInitializationByMedId =
        data.lotInitializationByMedId && typeof data.lotInitializationByMedId === 'object'
          ? data.lotInitializationByMedId
          : {};
      const incomingSelectedMedId =
        typeof data.selectedMedId === 'string' && data.selectedMedId ? data.selectedMedId : incomingMedications[0]?.id;
      const incomingMaxRecords =
        Number.isFinite(data.maxRecords) && data.maxRecords > 0 ? data.maxRecords : maxRecordsLimit;
      const incomingSummary = parsed?.summary || null;
      const expectedChecksum = parsed?.checksum || '';
      const recomputedChecksum = btoa(
        unescape(
          encodeURIComponent(
            `${incomingMedications.length}|${incomingTransactions.length}|${incomingExpedientes.length}|${incomingBitacora.length}|${incomingServices.length}|${incomingPharmacists.length}|${incomingCondiciones.length}|${incomingSelectedMedId || incomingMedications[0]?.id || ''}|${incomingMaxRecords}`,
          ),
        ),
      );
      if (backupVersion < 1 || (expectedChecksum && expectedChecksum !== recomputedChecksum)) {
        alert('El respaldo no paso validacion de integridad (version/checksum).');
        setCloudStatus('Sincronizado');
        return;
      }
      if (incomingMedications.length === 0) {
        alert('El archivo no contiene medicamentos validos para restaurar.');
        setCloudStatus('Sincronizado');
        return;
      }
      const confirmed = window.confirm(
        'Esto reemplazara por completo la base actual en Firebase con los datos del archivo. ¿Desea continuar?',
      );
      if (!confirmed) {
        setCloudStatus('Sincronizado');
        return;
      }

      const chunk = (items, size = 450) => {
        const groups = [];
        for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size));
        return groups;
      };
      const batchDeleteByList = async (collectionName, items) => {
        for (const group of chunk(items)) {
          const batch = writeBatch(db);
          group.forEach((item) => batch.delete(doc(db, dataDocPath, collectionName, String(item.id))));
          await batch.commit();
        }
      };
      const batchSetByList = async (collectionName, items) => {
        for (const group of chunk(items)) {
          const batch = writeBatch(db);
          group.forEach((item) => batch.set(doc(db, dataDocPath, collectionName, String(item.id)), item, { merge: true }));
          await batch.commit();
        }
      };
      const batchReplaceCatalog = async (collectionName, currentList, incomingList) => {
        const deleteBatch = writeBatch(db);
        currentList.forEach((name) => deleteBatch.delete(doc(db, dataDocPath, collectionName, toCatalogId(name))));
        await deleteBatch.commit();
        for (const group of chunk(incomingList)) {
          const batch = writeBatch(db);
          group.forEach((name) => {
            const normalized = toUpper(name);
            const id = toCatalogId(normalized);
            batch.set(doc(db, dataDocPath, collectionName, id), { id, name: normalized, createdAt: Date.now() }, { merge: true });
          });
          await batch.commit();
        }
      };

      // La restauracion reemplaza la base entera, incluido el historial cerrado:
      // libera los candados para poder borrarlo. Los cierres que traiga el respaldo
      // vuelven a publicar su propio corte al cargarse.
      await resetClosureLocks(`restauracion:${file.name}`);
      await batchDeleteByList('transactions', transactions);
      await batchDeleteByList('expedientes', expedientes);
      await batchDeleteByList('bitacora', bitacora);
      await batchSetByList('transactions', incomingTransactions);
      await batchSetByList('expedientes', incomingExpedientes);
      await batchSetByList('bitacora', incomingBitacora);
      await batchReplaceCatalog('catalog_services', services, incomingServices);
      await batchReplaceCatalog('catalog_pharmacists', pharmacists, incomingPharmacists);
      await batchReplaceCatalog('catalog_condiciones', condiciones, incomingCondiciones);
      await setDoc(
        doc(db, dataDocPath),
        {
          medications: incomingMedications,
          selectedMedId: incomingSelectedMedId || incomingMedications[0].id,
          maxRecords: incomingMaxRecords,
          lotInitializationByMedId: incomingLotInitializationByMedId,
        },
        { merge: true },
      );

      pendingWritesRef.current = [];
      setPendingCount(0);
      setQueueOverflow(false);
      localStorage.removeItem('pharmaPendingWrites');
      localStorage.removeItem('pharmaControlData');
      setMedications(incomingMedications);
      setSelectedMedId(incomingSelectedMedId || incomingMedications[0].id);
      setMaxRecordsLimit(incomingMaxRecords);
      setMaxRecordsDraft(String(incomingMaxRecords));
      setServices(incomingServices);
      setPharmacists(incomingPharmacists);
      setCondiciones(incomingCondiciones);
      setLotInitializationByMedId(incomingLotInitializationByMedId);
      setTransactions(incomingTransactions);
      setExpedientes(incomingExpedientes);
      setBitacora(incomingBitacora);
      setCloudStatus('Sincronizado');
      setRestoreAuditLog((prev) => [
        {
          at: new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16),
          fileName: file.name,
          backupVersion,
          summary: incomingSummary || {
            medications: incomingMedications.length,
            transactions: incomingTransactions.length,
            expedientes: incomingExpedientes.length,
            bitacora: incomingBitacora.length,
          },
        },
        ...prev,
      ].slice(0, 20));
      alert('Restauracion completada.');
    } catch (error) {
      console.error(error);
      setCloudStatus('Sin conexion');
      alert('No se pudo restaurar el archivo JSON.');
    } finally {
      // Se rehabilita la publicacion de candados: los cierres que traiga el
      // respaldo restaurado deben volver a establecer su propio corte.
      suppressClosureLockSyncRef.current = false;
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  // Progreso mostrado en el chip, acumulado HASTA este movimiento. Es la misma
  // regla de getOpenRxUsed (que devuelve el total del grupo y alimenta el corte
  // de "receta completa"): si una cambia, la otra tambien. Solo se usa como
  // respaldo cuando la fila no esta en el memo rxProgressById.
  const getRxProgress = (t) => {
    if (t.rxType !== 'ABIERTA') return '';
    const matches = transactions
      .filter(
        (x) =>
          x.medId === t.medId &&
          x.prescription === t.prescription &&
          x.type === 'OUT' &&
          x.rxType === 'ABIERTA' &&
          x.rxQuantity === t.rxQuantity,
      )
      .slice()
      .sort(compareTransactionsAsc);
    let used = 0;
    for (const item of matches) {
      used += Number(item.amount) || 0;
      if (item.rxAdjusted) {
        used = Number(item.rxUsed) || used;
      }
      if (item.id === t.id) break;
    }
    used = Math.min(used, Number(t.rxQuantity) || 0);
    return `${used} de ${t.rxQuantity}`;
  };

  const getCurrentOpenRxAmount = (items, transaction) => {
    const matches = items
      .filter(
        (t) =>
          t.medId === transaction.medId &&
          t.prescription === transaction.prescription &&
          t.type === 'OUT' &&
          t.rxType === 'ABIERTA' &&
          t.rxQuantity === transaction.rxQuantity,
      )
      .sort(compareTransactionsDesc);
    const latest = matches[0];
    const lastAmount = Number.isFinite(Number(latest?.amount)) ? Number(latest.amount) : Number(transaction.amount) || 0;
    // Sugerir el ultimo rebajo, pero nunca mas de lo que le queda a la receta.
    const remaining = getOpenRxRemaining(items, transaction.medId, transaction.prescription, transaction.rxQuantity);
    return Math.min(lastAmount, remaining);
  };

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const isQuotaExceededError = (error) =>
    error &&
    (QUOTA_EXCEEDED_ERRORS.includes(error.name) ||
      error.code === 22 ||
      error.code === 1014 ||
      /quota/i.test(error.message || ''));
  const safeSetLocalStorage = (key, value) => {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (error) {
      if (!isQuotaExceededError(error)) return false;
      // Autopurga: el cache pharmaControlData es redundante con Firestore.
      // Solo lo borramos si el escritor actual NO es pharmaControlData (si no, abajo cae al fallback igual).
      if (key !== 'pharmaControlData') {
        try { localStorage.removeItem('pharmaControlData'); } catch { /* noop */ }
        try {
          localStorage.setItem(key, value);
          setSyncEvents((prev) => [
            {
              at: new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16),
              type: 'quota_autopurge',
              detail: `Purgado pharmaControlData para liberar espacio (key=${key}).`,
            },
            ...prev,
          ].slice(0, MAX_SYNC_EVENTS));
          return true;
        } catch { /* sigue lleno: bloqueamos abajo */ }
      }
      try {
        localStorage.removeItem(key);
      } catch {
        // Ignorar errores de limpieza.
      }
      // Cualquier key que llegue aqui implica que ya no podemos persistir.
      // Bloqueamos escrituras y avisamos. Esto incluye pharmaControlData,
      // porque si ese key no se puede guardar el cache local quedo inconsistente.
      setWriteBlockedByStorage(true);
      if (key === 'pharmaPendingWrites') setQueueOverflow(true);
      setSyncError(
        key === 'pharmaPendingWrites'
          ? 'Cola offline sin espacio: nuevas escrituras bloqueadas hasta sincronizar/liberar espacio.'
          : 'Sin espacio en almacenamiento local: nuevas escrituras bloqueadas hasta liberar espacio.',
      );
      setSyncEvents((prev) => [
        {
          at: new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16),
          type: 'blocked_by_quota',
          detail: `Sin espacio en almacenamiento local (key=${key}).`,
        },
        ...prev,
      ].slice(0, MAX_SYNC_EVENTS));
      return false;
    }
  };
  const logSyncEvent = (type, detail) => {
    setSyncEvents((prev) => [
      {
        at: new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16),
        type,
        detail,
      },
      ...prev,
    ].slice(0, MAX_SYNC_EVENTS));
  };
  const persistPendingWrites = (items) => {
    // Keep the newest actions so recent deletes/edits are not dropped.
    const capped = items.slice(-MAX_PENDING_WRITES);
    setQueueOverflow(items.length > MAX_PENDING_WRITES);
    const persisted = safeSetLocalStorage('pharmaPendingWrites', JSON.stringify(capped));
    if (!persisted) return false;
    pendingWritesRef.current = capped;
    setPendingCount((pendingWritesRef.current || []).length);
    return true;
  };

  const handleOpenRxUse = async (transaction, overridePharmacist, overrideAmount) => {
    if (transaction.rxType !== 'ABIERTA' || transaction.rxQuantity <= 0) return;
    const amountToUse = parseInt(overrideAmount, 10);
    if (!Number.isFinite(amountToUse) || amountToUse <= 0) return;
    // Receta completa o rebajo mayor a lo que le queda: se corta antes del
    // chequeo de saldo y de la asignacion FEFO, porque si la receta no admite
    // esas unidades no tiene sentido tocar lotes ni leer el historial. Antes
    // solo se cortaba con la receta completa y nextOpenRxUse recortaba el
    // exceso a rxQuantity, asi que 3 unidades con 1 restante quedaban como
    // "15 de 15". El modal ya muestra el aviso y bloquea el boton
    // (openRxUseStatus); esto cubre que otra estacion rebaje mientras esta abierto.
    const remaining = getOpenRxRemaining(
      transactions,
      transaction.medId,
      transaction.prescription,
      transaction.rxQuantity,
    );
    if (amountToUse > remaining) return false;
    const proceed = await confirmIfNegativeStock(transaction.medId, amountToUse);
    if (!proceed) return;
    const lotAllocations = await prepareLotAllocations(transaction.medId, amountToUse);
    if (!lotAllocations) return;
    const nextUsed = nextOpenRxUse(
      transactions,
      transaction.medId,
      transaction.prescription,
      transaction.rxQuantity,
      amountToUse,
    );
    const now = new Date().toLocaleString('es-CR', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: true,
      timeZone: CR_TIMEZONE,
    });
    const newTransaction = {
      ...transaction,
      id: Date.now(),
      date: now,
      createdAt: Date.now(),
      type: 'OUT',
      amount: amountToUse,
      lotAllocations,
      rxUsed: nextUsed,
      pharmacist: toUpper(overridePharmacist || transaction.pharmacist),
    };
    const okOpenRx = enqueueWrite({ type: 'set', collection: 'transactions', id: newTransaction.id, data: newTransaction });
    if (!okOpenRx) {
      notifyWriteFailed('el rebajo');
      return;
    }
    setTransactions((previous) => mergeTransactionsById(previous, [newTransaction]));
    return true;
  };

  // Un movimiento congelado admite unicamente anotaciones que no alteran
  // cantidades ni saldos: la verificacion cruzada y el seguimiento de recetas
  // abiertas. Cualquier otro campo (amount, medId, lote, fecha, totalMedicamento)
  // queda bloqueado. Esta lista debe coincidir con la de firestore.rules.
  const getChangedFields = (before, patch) =>
    Object.keys(patch || {}).filter(
      (key) => JSON.stringify(before?.[key]) !== JSON.stringify(patch[key]),
    );

  const notifyClosureLocked = (label) => {
    alert(
      `No se puede ${label}.\n\n` +
      'El movimiento es anterior a un CIERRE 24 HORAS y el periodo ya esta cerrado.\n' +
      'Los datos cerrados son inmutables: registre un movimiento nuevo o un ajuste de saldo.',
    );
  };

  const notifyWriteFailed = (label) => {
    alert(
      `No se pudo guardar ${label || 'el registro'}.\n\n` +
      'Almacenamiento local lleno o sincronizacion bloqueada.\n' +
      'Sincronice pendientes o libere espacio antes de continuar.',
    );
  };

  const enqueueWrite = (action) => {
    if (writeBlockedByStorage) {
      setSyncError('Escritura bloqueada: libere espacio local o sincronice pendientes.');
      logSyncEvent('enqueue_blocked', `${action.collection}/${action.id}`);
      return false;
    }
    // Inmutabilidad del periodo cerrado. Se valida aqui, y no solo ocultando
    // botones, porque enqueueWrite es el paso obligatorio de toda escritura:
    // asi ninguna ruta de la app puede tocar un movimiento congelado por error.
    if (action.collection === 'transactions') {
      const existing = transactions.find((t) => String(t.id) === String(action.id));
      // Si el movimiento aun no existe es un alta: nunca esta congelado.
      if (existing && isLockedTransaction(existing)) {
        if (action.type === 'delete') {
          logSyncEvent('closure_locked', `delete transactions/${action.id}`);
          notifyClosureLocked('eliminar este movimiento');
          return false;
        }
        const changed = getChangedFields(existing, action.data);
        const forbidden = changed.filter((key) => !CLOSURE_EDITABLE_FIELDS.includes(key));
        if (forbidden.length > 0) {
          logSyncEvent('closure_locked', `set transactions/${action.id} campos=${forbidden.join(',')}`);
          notifyClosureLocked('modificar este movimiento');
          return false;
        }
      }
    }
    const enriched = { ...action, opId: action.opId || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}` };
    const next = [...(pendingWritesRef.current || []), enriched];
    const deduped = [];
    const seenOpIds = new Set();
    for (let i = next.length - 1; i >= 0; i -= 1) {
      const item = next[i];
      if (seenOpIds.has(item.opId)) continue;
      seenOpIds.add(item.opId);
      deduped.push(item);
    }
    deduped.reverse();
    const ok = persistPendingWrites(deduped);
    if (!ok) return false;
    if (action.collection === 'transactions' && action.data?.medId) {
      setLotIntegrityAuditByMedId((previous) => {
        if (!previous[action.data.medId]) return previous;
        const nextAudit = { ...previous };
        delete nextAudit[action.data.medId];
        return nextAudit;
      });
    }
    logSyncEvent('enqueue', `${enriched.type} ${enriched.collection}/${enriched.id}`);
    if (!authUser) return true;
    flushWriteQueue();
    return true;
  };

  const flushWriteQueue = async () => {
    if (isFlushingRef.current || !authUser) return;
    const queue = pendingWritesRef.current || [];
    if (queue.length === 0) return;
    isFlushingRef.current = true;
    setCloudStatus('Sincronizando...');
    logSyncEvent('flush_start', `items=${queue.length}`);
    try {
      const remaining = [];
      const errors = [];
      const chunks = [];
      for (let i = 0; i < queue.length; i += WRITE_BATCH_SIZE) chunks.push(queue.slice(i, i + WRITE_BATCH_SIZE));
      for (const group of chunks) {
        try {
          const batch = writeBatch(db);
          group.forEach((action) => {
            const ref = doc(db, dataDocPath, action.collection, String(action.id));
            if (action.type === 'set') batch.set(ref, action.data, { merge: true });
            else if (action.type === 'delete') batch.delete(ref);
          });
          await batch.commit();
        } catch (error) {
          group.forEach((action) => {
            remaining.push(action);
            errors.push({
              id: action.id,
              collection: action.collection,
              type: action.type,
              code: error?.code || 'unknown',
              message: error?.message || 'No error message',
              time: new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16),
            });
          });
        }
      }
      const persisted = persistPendingWrites(remaining);
      if (!persisted) {
        setCloudStatus('Sin conexion');
        setSyncError('No se pudo persistir la cola local de pendientes. Libere espacio y reintente.');
        logSyncEvent('flush_error', 'Persistencia local de cola fallida');
        return;
      }
      if (remaining.length === 0) {
        localStorage.removeItem('pharmaPendingWrites');
        localStorage.removeItem('pharmaControlData');
        setCloudStatus('Sincronizado');
        setSyncError('');
        setWriteBlockedByStorage(false);
        retryCountRef.current = 0;
        setSyncErrors([]);
        setQueueOverflow(false);
        logSyncEvent('flush_ok', `items=${queue.length}`);
      } else {
        setCloudStatus('Sin conexion');
        setSyncError('Algunos registros no pudieron sincronizarse.');
        setSyncErrors((prev) => [...errors, ...prev].slice(0, 50));
        if (!retryTimeoutRef.current) {
          const baseDelay = Math.min(30000, 2000 * Math.pow(2, retryCountRef.current));
          const jitter = Math.floor(Math.random() * 600);
          const delayMs = baseDelay + jitter;
          logSyncEvent('retry_scheduled', `remaining=${remaining.length} delayMs=${delayMs}`);
          retryTimeoutRef.current = setTimeout(() => {
            retryTimeoutRef.current = null;
            retryCountRef.current += 1;
            flushWriteQueue();
          }, delayMs);
        }
      }
    } catch {
      setCloudStatus('Sin conexion');
      logSyncEvent('flush_error', 'Error general en flush');
    } finally {
      isFlushingRef.current = false;
    }
  };

  const handleAuth = async (mode) => {
    setAuthError('');
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, authEmail, authPassword);
      } else {
        await createUserWithEmailAndPassword(auth, authEmail, authPassword);
      }
    } catch {
      setAuthError('Credenciales invalidas o usuario existente.');
    }
  };

  const handleGoogleAuth = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError('No se pudo iniciar con Google.');
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const access = await resolveAccess(user, async () => (
          (await getDoc(doc(db, ...memberDocPath(ORG_ID, user.email)))).exists()
        ));
        // Si mientras se consultaba la sesion cambio, este resultado ya no aplica.
        if (auth.currentUser?.uid !== user.uid) return;
        if (access === 'denied') {
          setAuthError(`La cuenta ${user.email || 'sin correo'} no esta autorizada para este sistema. Solicite acceso al administrador.`);
          await signOut(auth);
          return;
        }
      }
      setAuthUser(user);
      setAuthLoading(false);
      setCloudStatus(user ? 'Sincronizado' : 'Sin sesion');
      if (!user) {
        setCloudReady(false);
        setTransactions([]);
        setExpedientes([]);
        setBitacora([]);
        setMedications(INITIAL_MEDICATIONS);
        setServices(INITIAL_SERVICES);
        setPharmacists(INITIAL_PHARMACISTS);
        setCondiciones(INITIAL_CONDICIONES);
        setSelectedMedId(INITIAL_MEDICATIONS[0].id);
        setMaxRecordsLimit(DEFAULT_MAX_RECORDS);
        setMaxRecordsDraft(String(DEFAULT_MAX_RECORDS));
        setPendingCount(0);
        setSyncErrors([]);
        setQueueOverflow(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authUser) return;
    setMedLoadStatus({});
    setHistoryReadMetrics(null);
    const history = createLiveHistory({
      subscribe: (medId, next, error) => onSnapshot(
        query(collection(db, dataDocPath, 'transactions'), where('medId', '==', medId)),
        { includeMetadataChanges: true },
        (snapshot) => next({
          fromCache: snapshot.metadata.fromCache,
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
          items: snapshot.docs.map((item) => ({ ...item.data(), id: item.data().id ?? item.id })),
        }),
        error,
      ),
      onChange: (medId, items) => setTransactions((previous) =>
        replaceMedicationHistory(previous, medId, items, pendingWritesRef.current)),
      onStatus: (medId, status) => setMedLoadStatus((previous) => ({ ...previous, [medId]: status })),
      onMetrics: setHistoryReadMetrics,
    });
    liveHistoryRef.current = history;
    const offline = () => history.setOnline(false);
    const online = () => history.setOnline(true);
    history.setOnline(navigator.onLine);
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    return () => {
      liveHistoryRef.current = null;
      history.dispose();
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', online);
    };
  }, [authUser, dataDocPath]);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('pharmaPendingWrites') || '[]');
      if (Array.isArray(stored)) {
        pendingWritesRef.current = stored;
        setPendingCount(stored.length);
        setQueueOverflow(stored.length > MAX_PENDING_WRITES);
      }
    } catch {
      pendingWritesRef.current = [];
      localStorage.removeItem('pharmaPendingWrites');
    }
  }, []);

  useEffect(() => {
    if (!authUser) return;
    if (pendingWritesRef.current.length > 0) {
      flushWriteQueue();
    }
    // flushWriteQueue se redefine en cada render; agregarla causaria bucle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser]);

  useEffect(() => {
    if (!authUser || !cloudReady) return;
    const loadTotalTransactionsCount = async () => {
      try {
        const colRef = collection(db, dataDocPath, 'transactions');
        const snap = await getCountFromServer(colRef);
        setTotalTransactionsCount(Number(snap.data()?.count || 0));
      } catch {
        // recordsUsage usa transactions.length como respaldo si el conteo remoto falla.
      }
    };
    loadTotalTransactionsCount();
  }, [authUser, cloudReady, dataDocPath]);

  useEffect(() => {
    if (!showModal) {
      setCatalogSearch('');
    }
  }, [showModal]);

  useEffect(() => {
    setKardexRecentPage(1);
    setKardexHistoricPage(1);
  }, [selectedMedId, kardexSearch]);

  useEffect(() => {
    const handleShortcuts = (event) => {
      if (!event.ctrlKey) return;
      const key = event.key.toLowerCase();
      if (key === 'n') {
        if (showModal) return;
        event.preventDefault();
        setIsQuickIngreso(false);
        setModalType(activeTab === 'auditoria' ? 'auditoria' : activeTab === 'bitacora' ? 'bitacora' : 'kardex');
        setShowModal(true);
      }
      if (key === 'f' && activeTab === 'kardex') {
        event.preventDefault();
        kardexSearchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, [activeTab, showModal]);

  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;
    const hydrateFromCloud = async () => {
      setCloudLoading(true);
      setCloudStatus('Sincronizando...');
      let hadPartial = false;
      let hadLoadError = false;
      try {
        const ref = doc(db, dataDocPath);
        const snap = await getDoc(ref);
        let loadedMedications = [...INITIAL_MEDICATIONS];
        let legacyServices = null;
        let legacyPharmacists = null;
        let legacyCondiciones = null;
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data();
          if (data.medications?.length) {
            loadedMedications = data.medications;
            setMedications(data.medications);
          }
          if (Number.isFinite(data.maxRecords) && data.maxRecords > 0) {
            setMaxRecordsLimit(data.maxRecords);
            setMaxRecordsDraft(String(data.maxRecords));
          }
          if (data.services?.length) legacyServices = data.services;
          if (data.pharmacists?.length) legacyPharmacists = data.pharmacists;
          if (data.condiciones?.length) legacyCondiciones = data.condiciones;
          if (data.selectedMedId) setSelectedMedId(data.selectedMedId);
          if (data.lotInitializationByMedId && typeof data.lotInitializationByMedId === 'object') {
            setLotInitializationByMedId(data.lotInitializationByMedId);
          }
          if (data.transactions?.length || data.expedientes?.length || data.bitacora?.length) {
            const batch = writeBatch(db);
            data.transactions?.forEach((item) => {
              const createdAt = item.createdAt ?? parseDateTime(item.date)?.getTime() ?? Date.now();
              batch.set(doc(db, dataDocPath, 'transactions', String(item.id)), { ...item, createdAt }, { merge: true });
            });
            data.expedientes?.forEach((item) => {
              const createdAt = item.createdAt ?? parseDateTime(item.fecha)?.getTime() ?? Date.now();
              batch.set(doc(db, dataDocPath, 'expedientes', String(item.id)), { ...item, createdAt }, { merge: true });
            });
            data.bitacora?.forEach((item) => {
              const createdAt = item.createdAt ?? parseDateTime(item.fecha)?.getTime() ?? Date.now();
              batch.set(doc(db, dataDocPath, 'bitacora', String(item.id)), { ...item, createdAt }, { merge: true });
            });
            await batch.commit();
            await setDoc(
              ref,
              { transactions: deleteField(), expedientes: deleteField(), bitacora: deleteField() },
              { merge: true },
            );
          }
        }

        const loadCatalogCollection = async (name, setter, legacyList) => {
          const colRef = collection(db, dataDocPath, name);
          const snap = await getDocs(colRef);
          if (snap.empty) {
            if (legacyList?.length) {
              const batch = writeBatch(db);
              legacyList.forEach((item) => {
                const normalized = toUpper(item);
                if (!normalized) return;
                const id = toCatalogId(normalized);
                batch.set(
                  doc(db, dataDocPath, name, id),
                  { id, name: normalized, createdAt: Date.now() },
                  { merge: true },
                );
              });
              await batch.commit();
              setter(
                legacyList
                  .map((item) => toUpper(item))
                  .filter(Boolean)
                  .sort((a, b) => a.localeCompare(b, 'es')),
              );
              return true;
            }
            return false;
          }
          const items = snap.docs
            .map((docSnap) => docSnap.data().name || docSnap.id)
            .map((item) => toUpper(item))
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b, 'es'));
          setter(items);
          return false;
        };

        const loadCollection = async (name, setter) => {
          const colRef = collection(db, dataDocPath, name);
          const initialLoadLimit = Math.max(25, Math.min(maxRecordsLimit, INITIAL_CLOUD_LOAD));
          const items = [];
          let lastDoc = null;
          let indexError = false;
          let hadError = false;
          while (items.length < initialLoadLimit) {
            try {
              const remaining = initialLoadLimit - items.length;
              const batchSize = Math.min(500, remaining);
              const q = lastDoc
                ? query(colRef, orderBy('createdAt', 'desc'), startAfter(lastDoc), limit(batchSize))
                : query(colRef, orderBy('createdAt', 'desc'), limit(batchSize));
              const snap = await getDocs(q);
              if (snap.empty) break;
              items.push(...snap.docs.map((d) => d.data()));
              lastDoc = snap.docs[snap.docs.length - 1];
              if (snap.docs.length < batchSize) break;
              await delay(50);
            } catch {
              indexError = true;
              hadError = true;
              break;
            }
          }
          lastDocRefs.current[name] = lastDoc;
          setCollectionLoadState((prev) => ({
            ...prev,
            [name]: { ...prev[name], hasMore: items.length >= initialLoadLimit },
          }));
          setter(items.slice(0, initialLoadLimit));
          return { items, indexError, hadError };
        };
        const [transactionsLoaded, expedientesLoaded, bitacoraLoaded] = await Promise.all([
          loadCollection('transactions', setTransactions),
          loadCollection('expedientes', setExpedientes),
          loadCollection('bitacora', setBitacora),
        ]);
        const [servicesMigrated, pharmacistsMigrated, condicionesMigrated] = await Promise.all([
          loadCatalogCollection('catalog_services', setServices, legacyServices),
          loadCatalogCollection('catalog_pharmacists', setPharmacists, legacyPharmacists),
          loadCatalogCollection('catalog_condiciones', setCondiciones, legacyCondiciones),
        ]);
        // Cortes de CIERRE 24 HORAS. Se cargan completos (uno por medicamento) para
        // que el bloqueo funcione aunque el cierre no entre en la ventana inicial
        // de movimientos: sin esto, un cierre viejo pasaria desapercibido en pantalla.
        try {
          const locksSnap = await getDocs(collection(db, dataDocPath, 'closureLocks'));
          const locks = {};
          locksSnap.docs.forEach((docSnap) => {
            const data = docSnap.data();
            const cutoff = Number(data?.cutoff);
            if (Number.isFinite(cutoff)) locks[data?.medId || docSnap.id] = cutoff;
          });
          if (!cancelled) setClosureLocksByMedId(locks);
        } catch (error) {
          console.error('No se pudieron cargar los cierres de 24 horas', error);
        }
        const knownMedIds = new Set(loadedMedications.map((m) => m.id));
        const missingMedIds = Array.from(
          new Set(
            transactionsLoaded.items
              .map((t) => t.medId)
              .filter((id) => id && !knownMedIds.has(id)),
          ),
        );
        if (missingMedIds.length > 0) {
          const recovered = missingMedIds
            .filter((id) => INITIAL_MEDICATIONS_BY_ID.has(id) || RECOVERABLE_MED_ID_PATTERN.test(id))
            .map((id) => {
            const base = INITIAL_MEDICATIONS_BY_ID.get(id);
            if (base) return base;
            return {
              id,
              name: toUpper(id.replace(/[-_]/g, ' ')),
              type: 'Otros',
              unitPrice: 0,
              quota: 0,
            };
            });
          if (recovered.length > 0) {
            loadedMedications = [...loadedMedications, ...recovered];
            setMedications(loadedMedications);
          }
        }
        if (servicesMigrated || pharmacistsMigrated || condicionesMigrated) {
          await setDoc(
            ref,
            { services: deleteField(), pharmacists: deleteField(), condiciones: deleteField() },
            { merge: true },
          );
        }
        const anyIndexError =
          transactionsLoaded.indexError || expedientesLoaded.indexError || bitacoraLoaded.indexError;
        const anyError = transactionsLoaded.hadError || expedientesLoaded.hadError || bitacoraLoaded.hadError;
        hadPartial = anyIndexError || anyError;
        hadLoadError = anyError;
        if (anyIndexError) {
          setCloudStatus('Sin conexion');
          setSyncError('Error de indice/consulta en Firestore (createdAt). Revise indices de colecciones.');
        } else if (anyError) {
          setCloudStatus('Sin conexion');
        }
      } catch {
        try {
          const stored = JSON.parse(localStorage.getItem('pharmaControlData') || '{}');
          if (stored.transactions?.length) setTransactions(stored.transactions);
          if (stored.expedientes?.length) setExpedientes(stored.expedientes);
          if (stored.medications?.length) setMedications(stored.medications);
          if (stored.services?.length) setServices(stored.services);
          if (stored.pharmacists?.length) setPharmacists(stored.pharmacists);
          if (stored.condiciones?.length) setCondiciones(stored.condiciones);
          if (stored.lotInitializationByMedId && typeof stored.lotInitializationByMedId === 'object') {
            setLotInitializationByMedId(stored.lotInitializationByMedId);
          }
          if (stored.selectedMedId) setSelectedMedId(stored.selectedMedId);
          if (Number.isFinite(stored.maxRecords) && stored.maxRecords > 0) {
            setMaxRecordsLimit(stored.maxRecords);
            setMaxRecordsDraft(String(stored.maxRecords));
          }
          if (stored.bitacora?.length) setBitacora(stored.bitacora);
        } catch {
          localStorage.removeItem('pharmaControlData');
        }
      } finally {
        if (!cancelled) {
          setCloudReady(true);
          if (syncError || hadLoadError) setCloudStatus('Sin conexion');
          else if (hadPartial) setCloudStatus('Carga parcial');
          else setCloudStatus('Sincronizado');
          setCloudLoading(false);
        }
      }
    };
    hydrateFromCloud();
    return () => {
      cancelled = true;
    };
    // Hidratacion intencional solo al cambiar de usuario; resto de deps son estables.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser]);

  const loadMoreCollection = async (name, setter) => {
    if (!authUser || !cloudReady) return;
    if (collectionLoadState[name]?.loading || !collectionLoadState[name]?.hasMore) return;
    setCollectionLoadState((prev) => ({ ...prev, [name]: { ...prev[name], loading: true } }));
    try {
      const colRef = collection(db, dataDocPath, name);
      const lastDoc = lastDocRefs.current[name];
      const q = lastDoc
        ? query(colRef, orderBy('createdAt', 'desc'), startAfter(lastDoc), limit(LOAD_MORE_BATCH_SIZE))
        : query(colRef, orderBy('createdAt', 'desc'), limit(LOAD_MORE_BATCH_SIZE));
      const snap = await getDocs(q);
      if (!snap || snap.empty) {
        setCollectionLoadState((prev) => ({ ...prev, [name]: { loading: false, hasMore: false } }));
        return;
      }
      const batchItems = snap.docs.map((d) => d.data());
      lastDocRefs.current[name] = snap.docs[snap.docs.length - 1];
      setter((prev) => {
        const seen = new Set(prev.map((item) => String(item.id)));
        const merged = [...prev, ...batchItems.filter((item) => !seen.has(String(item.id)))];
        const softCap = Math.max(maxRecordsLimit, maxRecordsLimit * SOFT_MEMORY_CAP_MULTIPLIER);
        if (merged.length <= softCap) return merged;
        return merged
          .slice()
          .sort((a, b) => {
            const aTime = a.createdAt ?? parseDateTime(a.date || a.fecha)?.getTime() ?? 0;
            const bTime = b.createdAt ?? parseDateTime(b.date || b.fecha)?.getTime() ?? 0;
            return bTime - aTime;
          })
          .slice(0, softCap);
      });
      const reachedEnd = snap.docs.length < LOAD_MORE_BATCH_SIZE;
      setCollectionLoadState((prev) => ({
        ...prev,
        [name]: { loading: false, hasMore: !reachedEnd },
      }));
    } catch {
      setSyncError('No se pudo cargar mas datos: falta indice createdAt o hay error de conexion.');
      setCollectionLoadState((prev) => ({ ...prev, [name]: { ...prev[name], loading: false } }));
    }
  };

  // Una suscripcion por medicamento mantiene el historial completo al dia.
  // Las verificaciones FEFO reutilizan esa suscripcion, sin releer N documentos
  // en cada salida. Las altas, ediciones y eliminaciones remotas se reciben
  // incrementalmente; cache incompleta y escrituras sin confirmar no bastan.
  const loadAllForMed = async (medId) => {
    if (!authUser || !cloudReady || !medId) return;
    const history = liveHistoryRef.current;
    if (!history) return null;
    try {
      const collected = await history.read(medId);
      if (liveHistoryRef.current !== history) return null;
      setSyncError((previous) => previous === MED_HISTORY_SYNC_ERROR ? '' : previous);
      setTransactions((previous) => replaceMedicationHistory(previous, medId, collected, pendingWritesRef.current));
      // Return an authoritative medication view, including local queued writes.
      return replaceMedicationHistory([], medId, collected, pendingWritesRef.current);
    } catch (error) {
      if (liveHistoryRef.current !== history) return null;
      setMedLoadStatus((prev) => ({ ...prev, [medId]: 'error' }));
      setSyncError(MED_HISTORY_SYNC_ERROR);
      logSyncEvent('med_live_error', `medId=${medId} code=${error?.code || 'unknown'}`);
      return null;
    }
  };

  // Al entrar al Kardex o cambiar de medicamento, asegurar su carga completa.
  // Solo se dispara cuando el medicamento no tiene estado todavia (undefined).
  // 'error' es terminal para el auto-reintento (evita un bucle si falta el
  // indice Firestore); se reintenta con el boton "Reintentar" o recargando.
  useEffect(() => {
    if (!authUser || !cloudReady || activeTab !== 'kardex' || !selectedMedId) return;
    if (medLoadStatus[selectedMedId]) return;
    loadAllForMed(selectedMedId);
    // loadAllForMed se redefine en cada render; incluirla causaria bucle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser, cloudReady, activeTab, selectedMedId, medLoadStatus]);

  const handleRequestChange = (medId, value) => {
    const num = parseInt(value, 10);
    setRequestQuantities((prev) => ({
      ...prev,
      [medId]: isNaN(num) || num < 0 ? 0 : num,
    }));
  };

  const toggleRequestMed = (medId) => {
    const med = requestInventory.find((item) => item.id === medId);
    const defaultQty = Number(med?.totalReponer) || 0;
    setSelectedRequestMeds((prev) => {
      const nextSelected = !prev[medId];
      if (nextSelected) {
        setRequestQuantities((prevQty) => {
          if (prevQty[medId] !== undefined) return prevQty;
          return {
            ...prevQty,
            [medId]: defaultQty,
          };
        });
      }
      return {
        ...prev,
        [medId]: nextSelected,
      };
    });
  };

  const generateRequestPDF = async () => {
    if (!requestPharmacist) {
      alert('Por favor seleccione el farmaceutico que elabora la solicitud.');
      return;
    }

    const priorityMedicationNames = PRIORITY_MEDICATION_ORDER.slice(0, 8);
    const medByName = new Map(requestInventory.map((med) => [toUpper(med.name), med]));
    const prioritizedItems = priorityMedicationNames
      .map((name) => medByName.get(toUpper(name)))
      .filter(Boolean)
      .map((med) => ({
        name: med.name,
        stock: med.stock,
        qty: requestQuantities[med.id] || 0,
      }));
    const selectedItems = requestInventory
      .filter((med) => selectedRequestMeds[med.id] && (requestQuantities[med.id] || 0) > 0)
      .map((med) => ({
        name: med.name,
        stock: med.stock,
        qty: requestQuantities[med.id],
      }));
    const seenNames = new Set(prioritizedItems.map((item) => toUpper(item.name)));
    const extraItems = selectedItems.filter((item) => !seenNames.has(toUpper(item.name)));
    const itemsToRequest = [...prioritizedItems, ...extraItems];

    if (itemsToRequest.length === 0) {
      alert('Por favor seleccione al menos un medicamento e ingrese una cantidad mayor a 0.');
      return;
    }

    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);
    const doc = new jsPDF();
    const now = new Date().toLocaleString('es-CR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: CR_TIMEZONE,
    });

    // Header
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('HOSPITAL SAN VICENTE DE PAUL', 105, 15, { align: 'center' });
    doc.setFontSize(12);
    doc.text('CONTROL DE DROGAS Y ESTUPEFACIENTES', 105, 22, { align: 'center' });
    doc.setFontSize(14);
    doc.text('SOLICITUD DE REPOSICION DE STOCK', 105, 32, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Fecha y Hora: ${now}`, 14, 42);
    doc.text(`Solicitante: ${authUser?.email || 'N/A'}`, 14, 48);
    doc.text(`Elaborado por: ${requestPharmacist}`, 14, 54);

    // Table
    autoTable(doc, {
      startY: 60,
      head: [['Medicamento', 'Cantidad Actual', 'Cantidad Solicitada']],
      body: itemsToRequest.map((item) => [item.name, item.stock, item.qty]),
      theme: 'grid',
      headStyles: { fillColor: [22, 163, 74], halign: 'center', valign: 'middle' }, // Emerald-600 like
      styles: { fontSize: 10, cellPadding: 3 },
      columnStyles: {
        1: { halign: 'center' },
        2: { halign: 'center' },
      },
    });

    // Signatures
    const finalY = doc.lastAutoTable.finalY + 40;

    doc.line(20, finalY, 80, finalY);
    doc.text('Firma Solicitante', 50, finalY + 5, { align: 'center' });

    doc.line(130, finalY, 190, finalY);
    doc.text('Firma Recibido (Farmacia)', 160, finalY + 5, { align: 'center' });

    doc.save(`solicitud_reposicion_${Date.now()}.pdf`);
  };

  // Data States moved to top

  useEffect(() => {
    // Trim para no saturar localStorage. Firestore es la fuente de verdad.
    const localPayload = {
      transactions: transactions.slice(0, LOCAL_CACHE_TX_LIMIT),
      expedientes: expedientes.slice(0, LOCAL_CACHE_EXP_LIMIT),
      bitacora: bitacora.slice(0, LOCAL_CACHE_BITACORA_LIMIT),
      medications,
      services,
      pharmacists,
      condiciones,
      selectedMedId,
      maxRecords: maxRecordsLimit,
      lotInitializationByMedId,
    };
    if (persistTimeoutRef.current) clearTimeout(persistTimeoutRef.current);
    persistTimeoutRef.current = setTimeout(() => {
      safeSetLocalStorage('pharmaControlData', JSON.stringify(localPayload));
    }, 700);
    if (!cloudReady || !authUser) return;
    if (pendingWritesRef.current.length > 0 || isFlushingRef.current) return;
    const cloudPayload = {
      medications,
      selectedMedId,
      maxRecords: maxRecordsLimit,
      lotInitializationByMedId,
    };
    setDocSyncInFlight(true);
    setCloudStatus('Sincronizando...');
    setDoc(doc(db, dataDocPath), cloudPayload, { merge: true })
      .then(() => {
        if ((pendingWritesRef.current || []).length === 0 && !isFlushingRef.current && !syncError) {
          setCloudStatus('Sincronizado');
        }
      })
      .catch((error) => {
        setCloudStatus('Sin conexion');
        setSyncError('No se pudo sincronizar configuracion general.');
        setSyncErrors((prev) => [
          {
            id: 'root-doc',
            collection: dataDocPath,
            type: 'set',
            code: error?.code || 'unknown',
            message: error?.message || 'No error message',
            time: new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16),
          },
          ...prev,
        ].slice(0, 50));
      })
      .finally(() => setDocSyncInFlight(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medications, selectedMedId, maxRecordsLimit, lotInitializationByMedId, cloudReady, authUser, syncError]);

  useEffect(() => () => {
    if (persistTimeoutRef.current) clearTimeout(persistTimeoutRef.current);
  }, []);

  useEffect(() => {
    if (!authUser) return;
    if (syncError) {
      setCloudStatus('Sin conexion');
      return;
    }
    if ((pendingWritesRef.current || []).length > 0 || isFlushingRef.current || docSyncInFlight || cloudLoading) {
      setCloudStatus('Sincronizando...');
      return;
    }
    setCloudStatus('Sincronizado');
  }, [authUser, syncError, pendingCount, docSyncInFlight, cloudLoading]);

  const handleRollover = async () => {
    // El arrastre de saldos usa currentInventory (todos los medicamentos). Si la
    // carga global esta incompleta, arrastrariamos saldos parciales y erroneos.
    // Mejor posponer el rollover hasta tener el historial completo cargado.
    if (collectionLoadState.transactions.hasMore) {
      logSyncEvent('rollover_postponed', 'historial global incompleto (hasMore=true)');
      return;
    }
    if (!window.confirm('Se ha alcanzado el limite de seguridad de registros. El sistema debe realizar un cierre de periodo automatico.\n\nEsto descargara un respaldo, limpiara el historial y mantendra los saldos actuales.\n\n¿Desea proceder?')) {
      return;
    }

    setCloudStatus('Realizando Cierre...');

    try {
      // 1. Backup Data
      const backupData = {
        date: new Date().toISOString(),
        transactions,
        expedientes,
        bitacora,
        medications,
        services,
        pharmacists,
        condiciones
      };

      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `backup_farmacia_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // 2. Calculate Carry-Over Stocks
      // Usar el MISMO stock que muestra el inventario (currentInventory), que parte
      // de la ultima ancla de saldo (cierres y ajustes manuales) y suma los
      // movimientos posteriores. Recalcular desde cero ignorando las anclas
      // descuadraria el saldo de arrastre cuando existe un ajuste manual o un
      // cierre cuyo totalMedicamento no es la suma pura de entradas-salidas.
      const stockByMedId = new Map(currentInventory.map((m) => [m.id, m.stock]));
      const carryOverTransactions = sortedMedications.map(med => {
        const stock = Number(stockByMedId.get(med.id)) || 0;

        if (stock <= 0) return null;

        return {
          id: Date.now() + Math.random(),
          date: new Date().toLocaleString('es-CR', { hour12: false, timeZone: CR_TIMEZONE }).slice(0, 16),
          createdAt: Date.now(),
          medId: med.id,
          type: 'IN',
          amount: stock,
          service: 'SALDO INICIAL',
          cama: '',
          prescription: 'Cierre Periodo',
          rxType: 'CERRADA',
          rxQuantity: 0,
          rxUsed: 0,
          pharmacist: 'SISTEMA',
        };
      }).filter(Boolean);

      // 3. Wipe & Batch Initialize
      // We'll trust the sync queue to handle the cloud deletes if we just clear local state 
      // BUT for safety/speed with big data, we might want to let the user know this is happening.
      // Since our sync relies on pendingWrites, deleting 5000 items one by one is too heavy.
      // A better approach for the cloud is to rely on the fact that we can just start fresh collections or
      // let the user know. 
      // However, to keep it simple with existing architecture:
      // We will clear the local arrays and enqueue "set" for the new ones.
      // Deleting 5000 docs via the queue might be slow. 
      // Ideally, we'd use a cloud function, but we don't have one.
      // So we will just RESET the local state and let the new "startup" be fresh.
      // The old data remains in Firebase until manually cleaned or we implement a background cleaner.
      // OR specifically for this app, we can just "forget" the old data by updating the state.
      // IF we want to strictly delete from Firebase:
      // We would need to batch delete. Let's try to batch delete top 500 recently loaded to be safe, 
      // or just assume the backup is enough and we are "moving forward".

      // DECISION: To avoid saturation, we MUST delete from Firebase.
      // We will delete the collections using batching here directly.

      const batchDelete = async (collectionName, items) => {
        const chunks = [];
        for (let i = 0; i < items.length; i += 500) {
          chunks.push(items.slice(i, i + 500));
        }

        for (const chunk of chunks) {
          const batch = writeBatch(db);
          chunk.forEach(item => {
            batch.delete(doc(db, dataDocPath, collectionName, String(item.id)));
          });
          await batch.commit();
        }
      };

      // El respaldo ya se descargo arriba: recien ahi se liberan los candados de
      // CIERRE 24 HORAS, que es lo que permite purgar tambien el historial cerrado.
      await resetClosureLocks('cierre_periodo');
      await batchDelete('transactions', transactions);
      await batchDelete('expedientes', expedientes);
      await batchDelete('bitacora', bitacora);

      // 4. Set New State
      setTransactions(carryOverTransactions);
      setExpedientes([]);
      setBitacora([]);

      // 5. Sync New Balances
      carryOverTransactions.forEach(t => {
        enqueueWrite({ type: 'set', collection: 'transactions', id: t.id, data: t });
      });

      alert('Cierre de periodo completado exitosamente. El sistema se ha reiniciado con los saldos actuales.');
      window.location.reload(); // Reload to ensure clean state

    } catch (error) {
      console.error(error);
      alert('Error durante el cierre de periodo. Por favor revise la consola y reporte al administrador.');
    } finally {
      // Tras la purga los saldos de arrastre son posteriores a cualquier corte, asi
      // que rehabilitar la publicacion de candados no vuelve a congelar nada. Importa
      // sobre todo en la rama de error, donde no hay recarga de pagina.
      suppressClosureLockSyncRef.current = false;
      setCloudStatus('Sincronizado');
    }
  };

  useEffect(() => {
    if (transactions.length >= maxRecordsLimit && cloudReady && authUser) {
      // Add a small delay/debounce to avoid immediate trigger on load if just over limit
      const timer = setTimeout(() => {
        handleRollover();
      }, 2000);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions.length, cloudReady, authUser, maxRecordsLimit]);

  // Computations
  const sortedMedications = useMemo(() => {
    const priorityIndex = new Map(PRIORITY_MEDICATION_ORDER.map((name, index) => [name, index]));
    // Los medicamentos archivados conservan su historial, pero salen de toda la
    // operacion diaria (dashboard, kardex, cierres, reportes y lotes).
    return medications.filter((m) => !m.archived).sort((a, b) => {
      const aName = toUpper(a.name);
      const bName = toUpper(b.name);
      const aPriority = priorityIndex.has(aName) ? priorityIndex.get(aName) : Number.POSITIVE_INFINITY;
      const bPriority = priorityIndex.has(bName) ? priorityIndex.get(bName) : Number.POSITIVE_INFINITY;
      if (aPriority !== bPriority) return aPriority - bPriority;
      return aName.localeCompare(bName, 'es');
    });
  }, [medications]);

  // Si el medicamento seleccionado (p. ej. el guardado en la nube) esta archivado,
  // pasar al primero activo para no dejar el Kardex apuntando a uno oculto.
  useEffect(() => {
    if (sortedMedications.length === 0) return;
    if (!sortedMedications.some((m) => m.id === selectedMedId)) setSelectedMedId(sortedMedications[0].id);
  }, [sortedMedications, selectedMedId]);

  const currentInventory = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    return sortedMedications.map((med) => {
      const lastAnchor = getLastBalanceAnchor(transactions, med.id);
      const closeTime = lastAnchor ? getTransactionTimestamp(lastAnchor) : null;
      const baseStock = Number(lastAnchor?.totalMedicamento) || 0;
      const periodTransactions = transactions.filter(
        (t) =>
          t.medId === med.id &&
          !t.isCierre &&
          t.affectsGlobalStock !== false &&
          (closeTime === null || getTransactionTimestamp(t) > closeTime),
      );
      const stock = periodTransactions.reduce((acc, t) => (t.type === 'IN' ? acc + t.amount : acc - t.amount), baseStock);
      const weeklyOut = periodTransactions.reduce((acc, t) => {
        if (t.type !== 'OUT' || t.isExpiredDisposal) return acc;
        const when = t.createdAt ? new Date(t.createdAt) : parseDateTime(t.date);
        if (!when || when < cutoff) return acc;
        return acc + t.amount;
      }, 0);
      const minRecommended = weeklyOut;
      return { ...med, stock, weeklyOut, minRecommended };
    });
     
  }, [transactions, sortedMedications]);

  const stats = useMemo(
    () => ({
      totalStock: currentInventory.reduce((acc, curr) => acc + curr.stock, 0),
      lowStock: currentInventory.filter((m) => m.stock < 15).length,
    }),
    [currentInventory],
  );

  const kpiStats = useMemo(() => {
    // Solo salidas reales: los ajustes manuales de lotes y el descarte de
    // vencidos sacan existencias, pero no son consumo de los servicios.
    const isRealOut = (t) =>
      t.type === 'OUT' && !t.isCierre && t.affectsGlobalStock !== false && !t.isLotAdjustment && !t.isExpiredDisposal;

    // 1. Service Consumption (Top 5)
    const serviceConsumption = {};
    transactions.forEach((t) => {
      if (isRealOut(t) && t.service) {
        serviceConsumption[t.service] = (serviceConsumption[t.service] || 0) + t.amount;
      }
    });
    const topServices = Object.entries(serviceConsumption)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([name, value]) => ({ name, value }));

    // 2. Daily Consumption Trend (Last 7 Days)
    const today = new Date();
    const trend = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      trend.push({
        date: d,
        day: d.toLocaleDateString('es-CR', { weekday: 'short', timeZone: CR_TIMEZONE }).slice(0, 3).toUpperCase(),
        value: 0
      });
    }

    transactions.forEach((t) => {
      if (!isRealOut(t)) return;
      const tDate = t.createdAt ? new Date(t.createdAt) : parseDateTime(t.date);
      if (!tDate) return;
      const entry = trend.find((d) => d.date.toDateString() === tDate.toDateString());
      if (entry) entry.value += t.amount;
    });

    const totalTrend = trend.reduce((acc, curr) => acc + curr.value, 0);

    return { topServices, trend, totalTrend };
  }, [transactions]);

  const sortedExpedientes = useMemo(() => {
    return [...expedientes].sort((a, b) => {
      const aTime = a.createdAt ?? parseDateTime(a.fecha)?.getTime() ?? 0;
      const bTime = b.createdAt ?? parseDateTime(b.fecha)?.getTime() ?? 0;
      return bTime - aTime;
    });
  }, [expedientes]);

  const filteredExpedientes = useMemo(() => {
    const searchValue = toUpper(auditoriaSearch);
    let items = [...sortedExpedientes];
    if (searchValue) {
      items = items.filter((e) => {
        const haystack = [
          e.fecha,
          e.servicio,
          e.receta,
          e.cedula,
          e.medicamento,
          e.dosis,
          e.condicion,
          e.farmaceutico,
        ]
          .filter(Boolean)
          .join(' ');
        return toUpper(haystack).includes(searchValue);
      });
    }
    return items;
  }, [sortedExpedientes, auditoriaSearch]);

  const sortedBitacora = useMemo(() => {
    return [...bitacora].sort((a, b) => {
      const aTime = a.createdAt ?? parseDateTime(a.fecha)?.getTime() ?? 0;
      const bTime = b.createdAt ?? parseDateTime(b.fecha)?.getTime() ?? 0;
      return bTime - aTime;
    });
  }, [bitacora]);

  const { recentTransactions, historicTransactions } = useMemo(() => {
    const searchValue = toUpper(kardexSearch);
    const matchesSearch = (t) => {
      if (!searchValue) return true;
      const haystack = [
        t.service,
        t.cama,
        t.prescription,
        t.pharmacist,
        t.rxType,
        t.type,
        t.date,
        t.cierreTurno,
        t.totalRecetas,
        t.totalMedicamento,
      ]
        .filter(Boolean)
        .join(' ');
      return toUpper(haystack).includes(searchValue);
    };
    const medTransactions = transactions.filter((t) => t.medId === selectedMedId && matchesSearch(t));
    if (searchValue) {
      const allSorted = medTransactions.slice().sort(compareTransactionsDesc);
      return { recentTransactions: allSorted, historicTransactions: [] };
    }
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - 7);
    const recent = [];
    const historic = [];
    medTransactions.forEach((t) => {
      // Clasificacion por fecha MOSTRADA (date), no por createdAt: un movimiento
      // con fecha visible reciente no debe quedar oculto en el historico aunque
      // su createdAt este desfasado. El orden dentro de cada tabla y el calculo
      // de saldo siguen usando createdAt (compareTransactionsDesc / kardexBalanceById).
      const whenTs = getDisplayTimestamp(t);
      if (whenTs >= cutoff.getTime()) {
        recent.push(t);
      } else {
        historic.push(t);
      }
    });
    const sortByDate = (a, b) => compareTransactionsDesc(a, b);
    return { recentTransactions: recent.sort(sortByDate), historicTransactions: historic.sort(sortByDate) };
     
  }, [transactions, selectedMedId, kardexSearch]);
  const thirdShiftDispensedById = useMemo(
    () => medLoadStatus[selectedMedId] === 'complete'
      ? getThirdShiftDispensedByClosureId(transactions, selectedMedId)
      : {},
    [transactions, selectedMedId, medLoadStatus],
  );
  const getThirdShiftDispensedHint = (t) => {
    if (!isThirdShiftClosure(t)) return undefined;
    if (medLoadStatus[selectedMedId] !== 'complete') return 'Despachos disponibles al cargar el historial completo.';
    if (thirdShiftDispensedById[t.id] === undefined) return 'Sin cierre anterior de Tercer Turno para calcular los despachos.';
    return 'Unidades despachadas desde el cierre anterior de Tercer Turno hasta este cierre.';
  };
  const kardexBalanceById = useMemo(() => {
    const medItems = transactions
      .filter((t) => t.medId === selectedMedId)
      .slice()
      .sort(compareTransactionsAsc);
    let running = 0;
    const balanceMap = {};
    medItems.forEach((t) => {
      if (t.isCierre) {
        running = Number(t.totalMedicamento) || 0;
      } else if (t.affectsGlobalStock !== false) {
        const amount = Number(t.amount) || 0;
        running += t.type === 'IN' ? amount : -amount;
      }
      balanceMap[t.id] = running;
    });
    return balanceMap;
     
  }, [transactions, selectedMedId]);
  // Estado de la receta en el modal de rebajo: cuanto le queda y, si la cantidad
  // escrita no cabe, el aviso que se muestra y que bloquea el boton de guardar.
  const openRxUseStatus = useMemo(() => {
    const t = pendingOpenRxTransaction;
    if (!t) return null;
    const total = Number(t.rxQuantity) || 0;
    const remaining = getOpenRxRemaining(transactions, t.medId, t.prescription, t.rxQuantity);
    const amount = parseInt(openRxAmountValue, 10);
    const rx = t.prescription || '';
    let error = '';
    if (remaining <= 0) {
      error = `La receta ${rx} ya esta completa (${total} de ${total}). Si el paciente requiere mas unidades, registre un movimiento nuevo con su receta. Si el progreso no corresponde, corrijalo con click derecho sobre "X de Y".`;
    } else if (Number.isFinite(amount) && amount > remaining) {
      error = `A la receta ${rx} le ${remaining === 1 ? 'queda 1 unidad' : `quedan ${remaining} unidades`} de ${total}. No puede rebajar ${amount}.`;
    }
    return { total, used: total - remaining, remaining, error };
  }, [pendingOpenRxTransaction, transactions, openRxAmountValue]);
  // Progreso "X de Y" de recetas ABIERTAS precalculado en una sola pasada.
  // Antes se computaba por fila con un filter+sort sobre todas las transacciones
  // (O(n^2) en el render del Kardex); ahora se agrupa una vez por (receta, cantidad).
  // Aplica la misma regla que getOpenRxUsed en utils/inventory (suma de salidas
  // con override por ajuste manual), pero en una sola pasada para todo el
  // medicamento. Si cambia una, cambian las dos: que el chip y el corte de
  // "receta completa" midan distinto fue justo el origen del rebajo mudo.
  const rxProgressById = useMemo(() => {
    const groups = new Map();
    transactions
      .filter(
        (t) =>
          t.medId === selectedMedId &&
          t.type === 'OUT' &&
          t.rxType === 'ABIERTA',
      )
      .slice()
      .sort(compareTransactionsAsc)
      .forEach((t) => {
        const key = `${t.prescription}|${t.rxQuantity}`;
        const group = groups.get(key) || [];
        group.push(t);
        groups.set(key, group);
      });
    const progressMap = {};
    groups.forEach((items) => {
      let used = 0;
      items.forEach((t) => {
        used += Number(t.amount) || 0;
        if (t.rxAdjusted) {
          used = Number(t.rxUsed) || used;
        }
        const capped = Math.min(used, Number(t.rxQuantity) || 0);
        progressMap[t.id] = `${capped} de ${t.rxQuantity}`;
      });
    });
    return progressMap;
     
  }, [transactions, selectedMedId]);
  const totalReponerByCierreId = useMemo(() => {
    const medItems = transactions
      .filter((t) => t.medId === selectedMedId)
      .slice()
      .sort(compareTransactionsAsc);
    const map = {};
    const selectedMedication = medications.find((m) => m.id === selectedMedId);
    const quota = Number(selectedMedication?.quota) || 0;
    medItems.forEach((t) => {
      if (!isClosure24h(t)) return;
      const currentStockAtClose = Number(t.totalMedicamento) || 0;
      map[t.id] = computeTotalReponer(quota, currentStockAtClose);
    });
    return map;

  }, [transactions, selectedMedId, medications]);
  // Corte de inmutabilidad por medicamento. Un CIERRE 24 HORAS congela todo el
  // historial de SU medicamento hasta ese instante (incluido el cierre mismo):
  // no se puede editar ni eliminar. Lo posterior sigue siendo editable hasta el
  // proximo cierre de 24 horas.
  const closureCutoffByMedId = useMemo(
    () => mergeClosureCutoffs(getClosureCutoffByMedId(transactions), closureLocksByMedId),
    [transactions, closureLocksByMedId],
  );

  // Expedientes revisados desde el ultimo CIERRE 24 HORAS (el mas reciente entre
  // todos los medicamentos). Sin cierres registrados, se toman las ultimas 24 horas.
  const reviewsSinceClosure = useMemo(() => {
    const cutoffs = Object.values(closureCutoffByMedId).map(Number).filter((c) => Number.isFinite(c) && c > 0);
    const since = cutoffs.length > 0 ? Math.max(...cutoffs) : Date.now() - 24 * 60 * 60 * 1000;
    const count = expedientes.filter((e) => {
      const time = e.createdAt ?? parseDateTime(e.fecha)?.getTime();
      return Number.isFinite(time) && time > since;
    }).length;
    return { count, since };
  }, [expedientes, closureCutoffByMedId]);
  const isLockedTransaction = useCallback(
    (t) => isTransactionLocked(t, closureCutoffByMedId),
    [closureCutoffByMedId],
  );
  // Retrocompatibilidad: los cierres de 24 horas registrados antes de esta version
  // no dejaron candado en Firestore, y sin el las reglas de seguridad no tienen
  // con que bloquear. Cuando aparece un cierre cuyo corte supera al persistido, se
  // publica el candado. El ref evita reencolar el mismo valor en cada render.
  useEffect(() => {
    if (!authUser || suppressClosureLockSyncRef.current) return;
    const computed = getClosureCutoffByMedId(transactions);
    Object.entries(computed).forEach(([medId, cutoff]) => {
      const stored = Number(closureLocksByMedId[medId]);
      if (Number.isFinite(stored) && stored >= cutoff) return;
      if (Number(closureLockSyncRef.current[medId]) >= cutoff) return;
      closureLockSyncRef.current[medId] = cutoff;
      const ok = enqueueWrite({
        type: 'set',
        collection: 'closureLocks',
        id: medId,
        data: { id: medId, medId, cutoff, updatedAt: Date.now(), updatedBy: 'BACKFILL', reset: false },
      });
      if (ok) setClosureLocksByMedId((prev) => ({ ...prev, [medId]: cutoff }));
    });
    // enqueueWrite se redefine en cada render; depender de el reejecutaria el efecto
    // sin necesidad. El ref ya garantiza que cada corte se publique una sola vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, closureLocksByMedId, authUser]);
  // pendingCount es el trigger intencional: cuando cambia, recomputamos el set
  // a partir del ref (que no es reactivo). Es un patron deliberado.
  const pendingWriteKeySet = useMemo(() => {
    const set = new Set();
    (pendingWritesRef.current || []).forEach((w) => {
      set.add(`${w.collection}:${String(w.id)}`);
    });
    return set;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCount]);
  const syncMetrics = useMemo(() => {
    const counters = syncEvents.reduce(
      (acc, e) => {
        acc[e.type] = (acc[e.type] || 0) + 1;
        return acc;
      },
      {},
    );
    return {
      totalEvents: syncEvents.length,
      enqueueCount: counters.enqueue || 0,
      flushOkCount: counters.flush_ok || 0,
      flushErrorCount: (counters.flush_error || 0) + (counters.retry_scheduled || 0),
      blockedCount: (counters.blocked_by_quota || 0) + (counters.enqueue_blocked || 0),
    };
  }, [syncEvents]);
  const releaseGateChecks = useMemo(() => {
    const hasPending = pendingCount > 0;
    const hasSyncError = Boolean(syncError);
    const hasQueueRisk = queueOverflow || writeBlockedByStorage;
    const hasRecentBackup = backupAuditLog.length > 0;
    const activeMedications = medications.filter((m) => !m.archived);
    const integrityGate = summarizeLotIntegrityGate(activeMedications, lotInitializationByMedId, lotIntegrityAuditByMedId);
    const allInitialized = activeMedications.length > 0 && integrityGate.pending.length === 0;
    const checks = [
      { key: 'no_pending', label: 'Sin pendientes de sincronizacion', ok: !hasPending },
      { key: 'no_sync_error', label: 'Sin errores activos de sincronizacion', ok: !hasSyncError },
      { key: 'no_queue_risk', label: 'Sin riesgo de cola local', ok: !hasQueueRisk },
      { key: 'recent_backup', label: 'Respaldo verificado en sesion', ok: hasRecentBackup },
      {
        key: 'all_initialized',
        label: 'Todos los medicamentos inicializados',
        ok: allInitialized,
        details: allInitialized
          ? []
          : integrityGate.details.filter((line) => line.startsWith('Sin inicializar') || line.startsWith('No hay')),
      },
      {
        key: 'lot_integrity',
        label: 'Saldo global coincide con existencias por lote',
        ok: integrityGate.ok,
        details: integrityGate.details,
      },
    ];
    return {
      checks,
      approved: checks.every((c) => c.ok),
    };
  }, [pendingCount, syncError, queueOverflow, writeBlockedByStorage, backupAuditLog, medications, lotInitializationByMedId, lotIntegrityAuditByMedId]);
  const recentPage = useMemo(() => paginate(recentTransactions, kardexRecentPage), [recentTransactions, kardexRecentPage]);
  const historicPage = useMemo(() => paginate(historicTransactions, kardexHistoricPage), [historicTransactions, kardexHistoricPage]);
  const auditoriaPageData = useMemo(() => paginate(filteredExpedientes, auditoriaPage), [filteredExpedientes, auditoriaPage]);
  const bitacoraPageData = useMemo(() => paginate(sortedBitacora, bitacoraPage), [sortedBitacora, bitacoraPage]);
  const configMedicationRows = useMemo(() => {
    const query = toUpper(configMedSearch);
    return [...medications]
      .filter((m) => !query || toUpper(m.name).includes(query) || toUpper(m.id).includes(query))
      .sort((a, b) => {
        const aAuto = AUTO_MED_NAME_PATTERN.test(a.name || '');
        const bAuto = AUTO_MED_NAME_PATTERN.test(b.name || '');
        if (aAuto !== bAuto) return aAuto ? -1 : 1;
        return (a.name || '').localeCompare(b.name || '', 'es');
      });
  }, [medications, configMedSearch]);
  const recordsUsage = useMemo(() => {
    const limit = Math.max(1, maxRecordsLimit);
    const used = Math.max(totalTransactionsCount || 0, transactions.length);
    const pct = Math.min(100, Math.round((used / limit) * 100));
    return { used, limit, pct };
  }, [transactions.length, totalTransactionsCount, maxRecordsLimit]);
  const selectedCurrentStock = useMemo(
    () => currentInventory.find((m) => m.id === selectedMedId)?.stock ?? 0,
    [currentInventory, selectedMedId],
  );
  const totalReponerByMedId = useMemo(() => {
    const quotaByMedId = new Map(medications.map((m) => [m.id, Number(m.quota) || 0]));
    const latestByMedId = new Map();
    transactions.forEach((t) => {
      if (!isClosure24h(t)) return;
      const medId = t.medId;
      if (!medId) return;
      const ts = getTransactionTimestamp(t);
      const quota = quotaByMedId.get(medId) || 0;
      const currentStockAtClose = Number(t.totalMedicamento) || 0;
      const totalReponer = computeTotalReponer(quota, currentStockAtClose);
      const prev = latestByMedId.get(medId);
      if (!prev || ts >= prev.ts) {
        latestByMedId.set(medId, { ts, totalReponer });
      }
    });
    const map = {};
    latestByMedId.forEach((value, medId) => {
      map[medId] = value.totalReponer;
    });
    return map;
     
  }, [transactions, medications]);
  const requestInventory = useMemo(
    () =>
      currentInventory.map((med) => ({
        ...med,
        totalReponer: totalReponerByMedId[med.id] ?? 0,
      })),
    [currentInventory, totalReponerByMedId],
  );
  // Opcion B (#5): no bloquear el egreso, pero advertir si deja el saldo en
  // negativo. La confirmacion solo aparece cuando amount > stock disponible,
  // para no generar fatiga de clics en los rebajos normales.
  const confirmIfNegativeStock = async (medId, amount) => {
    const available = Number(currentInventory.find((m) => m.id === medId)?.stock) || 0;
    if (amount <= available) return true;
    const medName = medications.find((m) => m.id === medId)?.name || medId;
    return requestStyledConfirm(
      `Esta salida deja ${medName} en ${available - amount} (saldo actual ${available}, salida ${amount}). ¿Desea continuar?`,
    );
  };

  const prepareLotAllocations = async (medId, amount, excludedTransactionId = null) => {
    if (!lotInitializationByMedId[medId]?.completed) {
      // Migracion gradual: los medicamentos aun no conciliados mantienen el
      // flujo historico. En cuanto uno se inicializa, FEFO se vuelve obligatorio
      // para todas sus salidas. El bloqueo global corresponde al gate de fase 5.
      return [];
    }
    setCloudStatus('Verificando lotes FEFO...');
    const loaded = await loadAllForMed(medId);
    if (!Array.isArray(loaded)) {
      setCloudStatus('Sin conexion');
      alert('No se pudo verificar el historial completo de lotes. Intente de nuevo.');
      return null;
    }
    const completeTransactions = loaded.filter(
      (transaction) => excludedTransactionId === null || String(transaction.id) !== String(excludedTransactionId),
    );
    const allocation = allocateLotsFEFO(completeTransactions, medId, amount);
    setCloudStatus('Sincronizado');
    if (!allocation.ok) {
      if (allocation.code === 'INVALID_AMOUNT') {
        alert('La cantidad de la salida debe ser un entero mayor que cero.');
      } else {
        alert(
          `No hay existencias suficientes en lotes vigentes. Disponible: ${allocation.availableQuantity}; solicitado: ${allocation.requestedQuantity}. ` +
            'Revise la inicializacion, los ingresos o los lotes vencidos.',
        );
      }
      return null;
    }
    return allocation.allocations;
  };

  const verifyLotIntegrity = async (medId, { notify = true } = {}) => {
    if (!lotInitializationByMedId[medId]?.completed) {
      if (notify) alert('Inicialice los lotes de este medicamento antes de verificar su integridad.');
      return null;
    }
    setCloudStatus('Verificando integridad de lotes...');
    const loaded = await loadAllForMed(medId);
    if (!Array.isArray(loaded)) {
      setCloudStatus('Sin conexion');
      if (notify) alert('No se pudo cargar el historial completo para verificar los lotes.');
      return null;
    }
    const completeTransactions = loaded;
    const globalStock = computeMedStock(completeTransactions, medId);
    const lotSummary = getLotInventorySummary(completeTransactions, medId);
    const result = {
      verifiedAt: new Date().toISOString(),
      globalStock,
      lotStock: lotSummary.totalAvailable,
      usableStock: lotSummary.usableAvailable,
      expiredStock: lotSummary.expiredAvailable,
      lotCount: lotSummary.lotCount,
      match: globalStock === lotSummary.totalAvailable,
    };
    setLotIntegrityAuditByMedId((previous) => ({ ...previous, [medId]: result }));
    setCloudStatus('Sincronizado');
    if (notify) {
      alert(
        result.match
          ? `Integridad correcta. Saldo global y lotes: ${globalStock}. Vigente: ${result.usableStock}; vencido: ${result.expiredStock}.`
          : `Descuadre detectado. Saldo global: ${globalStock}; existencias por lote: ${result.lotStock}.`,
      );
    }
    return result;
  };

  const verifyAllLotIntegrity = async () => {
    if (lotIntegrityVerifying) return;
    const initialized = sortedMedications.filter((med) => lotInitializationByMedId[med.id]?.completed);
    if (initialized.length === 0) {
      alert('Todavia no hay medicamentos inicializados para verificar.');
      return;
    }
    setLotIntegrityVerifying(true);
    const mismatches = [];
    try {
      for (const med of initialized) {
        const result = await verifyLotIntegrity(med.id, { notify: false });
        if (!result?.match) {
          mismatches.push(
            result
              ? `${med.name}: saldo global ${result.globalStock} vs lotes ${result.lotStock}`
              : `${med.name}: no se pudo verificar`,
          );
        }
      }
      alert(
        mismatches.length === 0
          ? `Integridad verificada en ${initialized.length} medicamento(s).`
          : `Verificacion terminada con ${mismatches.length} medicamento(s) descuadrado(s):\n\n${mismatches.join('\n')}`,
      );
    } finally {
      setLotIntegrityVerifying(false);
    }
  };

  // Consulta de solo lectura: carga el historial COMPLETO del medicamento antes
  // de calcular el detalle por lote. Con la carga parcial del Kardex quedarian
  // rebajos fuera y el disponible por lote saldria inflado.
  const loadLotExplorer = async (medId) => {
    if (!medId || lotExplorerLoading) return;
    setLotExplorerLoading(true);
    setCloudStatus('Consultando lotes disponibles...');
    try {
      const loaded = await loadAllForMed(medId);
      if (!Array.isArray(loaded)) {
        setCloudStatus('Sin conexion');
        alert('No se pudo cargar el historial completo del medicamento para listar sus lotes. Intente de nuevo.');
        return;
      }
      const completeTransactions = loaded;
      const summary = getLotInventorySummary(completeTransactions, medId);
      setDisposalLotKeys(summary.lots.filter((lot) => lot.expired && lot.availableQuantity > 0).map(getExpiredLotKey));
      setLotExplorerResult({
        medId,
        medName: medications.find((med) => med.id === medId)?.name || medId,
        consultedAt: new Date().toISOString(),
        globalStock: computeMedStock(completeTransactions, medId),
        initialized: Boolean(lotInitializationByMedId[medId]?.completed),
        lots: [...summary.lots].sort(compareLotsFEFO),
        lotCount: summary.lotCount,
        totalAvailable: summary.totalAvailable,
        usableAvailable: summary.usableAvailable,
        expiredAvailable: summary.expiredAvailable,
      });
      setCloudStatus('Sincronizado');
    } finally {
      setLotExplorerLoading(false);
    }
  };

  // Descarte de vencidos: un egreso normal (si afecta el saldo global) cuyas
  // asignaciones consumen solo lotes vencidos. Saldo global y existencia por
  // lote bajan lo mismo, asi que la integridad se conserva. No cuenta como
  // consumo de servicios ni como despacho de turno (isExpiredDisposal).
  const applyExpiredDisposal = async () => {
    const medId = lotExplorerResult?.medId;
    if (!medId || disposalSaving) return;
    if (!lotInitializationByMedId[medId]?.completed) {
      alert('Inicialice los lotes de este medicamento antes de descartar vencidos.');
      return;
    }
    if (!authUser || !cloudReady) {
      alert('Conectese para registrar el descarte con el historial confirmado por el servidor.');
      return;
    }
    if (pendingCount > 0) {
      alert('Sincronice los movimientos pendientes antes de descartar vencidos.');
      return;
    }
    const pharmacist = toUpper(disposalPharmacist || pharmacists[0] || '');
    if (!pharmacist) {
      alert('Seleccione el farmaceutico responsable.');
      return;
    }
    const note = toUpper(disposalNote).trim();
    const lotKeys = [...disposalLotKeys];
    if (lotKeys.length === 0) {
      alert('Seleccione al menos un lote vencido para descartar.');
      return;
    }
    const selectedLots = lotExplorerResult.lots.filter(
      (lot) => lot.expired && lot.availableQuantity > 0 && lotKeys.includes(getExpiredLotKey(lot)),
    );
    const previewTotal = selectedLots.reduce((sum, lot) => sum + lot.availableQuantity, 0);
    const previewLots = condenseLotsByIdentity(selectedLots)
      .map((lot) => `${lot.lotNumber} (${formatLotExpirationDate(lot.expirationDate)}): ${lot.quantity}`)
      .join('; ');
    const confirmed = await requestStyledConfirm(
      `Confirme el descarte por vencimiento de ${previewTotal} unidad(es) de ${lotExplorerResult.medName}: ${previewLots}. ` +
        `El saldo pasara de ${lotExplorerResult.globalStock} a ${lotExplorerResult.globalStock - previewTotal}.`,
    );
    if (!confirmed) return;
    const authorized = await requestSecurityKey();
    if (!authorized) return;
    setDisposalSaving(true);
    setCloudStatus('Registrando descarte de vencidos...');
    try {
      // Reverificacion contra Firestore: un egreso o un ajuste registrado
      // mientras se revisaba cambiaria las cantidades a descartar.
      const latestLoaded = await loadAllForMed(medId);
      if (!Array.isArray(latestLoaded)) throw new Error('No se pudo reverificar el estado de lotes.');
      const plan = planExpiredDisposal(latestLoaded, medId, { lotKeys });
      const latestGlobalStock = computeMedStock(latestLoaded, medId);
      if (!plan.valid || plan.total !== previewTotal || latestGlobalStock !== lotExplorerResult.globalStock) {
        alert(
          'Las existencias del medicamento cambiaron mientras se revisaba el descarte. ' +
            'Se recargaron los lotes: revise la seleccion y vuelva a aplicarlo.',
        );
        await loadLotExplorer(medId);
        return;
      }
      const createdAt = Date.now();
      const now = new Date().toLocaleString('es-CR', {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hour12: true,
        timeZone: CR_TIMEZONE,
      });
      const lotsText = condenseLotsByIdentity(
        plan.allocations.map((item) => ({ ...item, availableQuantity: item.quantity })),
      )
        .map((lot) => `${lot.lotNumber} EXP ${formatLotExpirationDate(lot.expirationDate)} (${lot.quantity})`)
        .join(', ');
      const disposal = {
        id: createdAt,
        date: now,
        createdAt,
        medId,
        type: 'OUT',
        amount: plan.total,
        service: 'DESCARTE POR VENCIMIENTO',
        cama: '',
        prescription: '',
        dosis: '',
        rxType: 'CERRADA',
        rxQuantity: 0,
        rxUsed: 0,
        pharmacist,
        observacion: `DESCARTE POR VENCIMIENTO: ${lotsText}${note ? ` · ${note}` : ''}`,
        isExpiredDisposal: true,
        lotAllocations: plan.allocations,
      };
      const validation = validateLotAllocations(latestLoaded, disposal);
      if (!validation.valid) throw new Error(`Asignacion invalida: ${validation.errors.join(', ')}`);
      const batch = writeBatch(db);
      batch.set(doc(db, dataDocPath, 'transactions', String(disposal.id)), disposal);
      await batch.commit();
      setTransactions((prev) => mergeTransactionsById(prev, [disposal]));
      invalidateLotIntegrity(medId);
      logSyncEvent('expired_disposal', `medId=${medId} total=${plan.total} lots=${plan.allocations.length}`);
      setDisposalNote('');
      setCloudStatus('Sincronizado');
      alert(`Descarte registrado. Se sacaron ${plan.total} unidad(es) vencidas del inventario.`);
      await loadLotExplorer(medId);
    } catch (error) {
      console.error(error);
      setCloudStatus('Sin conexion');
      alert('No se pudo registrar el descarte. No se modifico nada.');
    } finally {
      setDisposalSaving(false);
    }
  };

  // Reporte PDF de existencias por lote.
  //
  // Solo cubre los medicamentos con lotes inicializados: son los unicos cuya
  // existencia por lote es completa. En los demas el renglon saldria vacio y
  // ademas obligaria a leer todo su historial sin necesidad.
  //
  // Carga el historial COMPLETO de cada medicamento antes de calcular, igual
  // que el explorador de lotes: con la carga parcial del Kardex quedan rebajos
  // fuera y el disponible por lote sale inflado. Respeta el interruptor
  // "Incluir agotados" de esta misma tarjeta.
  const generateLotStockPDF = async () => {
    if (lotReportGenerating) return;
    if (!authUser || !cloudReady) {
      alert('Conectese para generar el reporte con el historial confirmado por el servidor.');
      return;
    }
    const initializedMeds = sortedMedications.filter((med) => lotInitializationByMedId[med.id]?.completed);
    if (initializedMeds.length === 0) {
      alert('Todavia no hay medicamentos con lotes inicializados, que son los que incluye este reporte.');
      return;
    }
    setLotReportGenerating(true);
    setCloudStatus('Generando reporte de lotes...');
    try {
      const entries = [];
      for (const med of initializedMeds) {
        const loaded = await loadAllForMed(med.id);
        const initialized = Boolean(lotInitializationByMedId[med.id]?.completed);
        if (!Array.isArray(loaded)) {
          entries.push({ medId: med.id, medName: med.name, initialized, failed: true });
          continue;
        }
        entries.push({
          medId: med.id,
          medName: med.name,
          initialized,
          globalStock: computeMedStock(loaded, med.id),
          summary: getLotInventorySummary(loaded, med.id),
        });
      }
      const report = buildLotStockReport(entries, { includeDepleted: lotExplorerShowDepleted });
      await downloadLotStockReportPDF({
        report,
        generatedBy: authUser?.email || '',
        includeDepleted: lotExplorerShowDepleted,
        pendingCount,
      });
      setCloudStatus(report.totals.failures > 0 ? 'Sin conexion' : 'Sincronizado');
      if (report.totals.failures > 0) {
        alert(
          `El reporte se genero con ${report.totals.failures} medicamento(s) sin historial confirmado. ` +
            'Revise la conexion y vuelva a generarlo.',
        );
      }
    } finally {
      setLotReportGenerating(false);
    }
  };

  // Carga el estado real de lotes del medicamento para poder ajustarlo. Precarga
  // el recuento con lo que hay hoy: lo normal es corregir una cantidad o una
  // fecha puntual, no redigitar todo el inventario.
  const loadAdjustLotContext = async (medId) => {
    if (!medId || adjustLotLoading) return null;
    if (pendingCount > 0) {
      alert('Sincronice los movimientos pendientes antes de ajustar lotes.');
      return null;
    }
    setAdjustLotLoading(true);
    setCloudStatus('Cargando existencias por lote...');
    try {
      const loaded = await loadAllForMed(medId);
      if (!Array.isArray(loaded)) {
        setCloudStatus('Sin conexion');
        alert('No se pudo cargar el historial completo del medicamento. Intente de nuevo.');
        return null;
      }
      const completeTransactions = loaded;
      const lots = getAvailableLots(completeTransactions, medId, { includeExpired: true });
      // El recuento se declara por lote fisico: un mismo lote ingresado en varias
      // fechas es una sola fila. Los origenes sin condensar quedan en `lots` para
      // la correccion, que si apunta a un ingreso puntual.
      const condensedLots = condenseLotsByIdentity(lots);
      const context = {
        medId,
        medName: medications.find((med) => med.id === medId)?.name || medId,
        loadedAt: new Date().toISOString(),
        globalStock: computeMedStock(completeTransactions, medId),
        lotStock: lots.reduce((sum, lot) => sum + lot.availableQuantity, 0),
        lots,
        condensedCount: condensedLots.length,
      };
      setAdjustLotContext(context);
      setAdjustLotRows(
        condensedLots.map((lot) => ({
          lotNumber: lot.lotNumber,
          expirationDate: lot.expirationDate,
          quantity: String(lot.quantity),
        })),
      );
      setAdjustCorrectionSourceId(lots[0]?.sourceTransactionId || '');
      setAdjustCorrectionLotNumber(lots[0]?.lotNumber || '');
      setAdjustCorrectionExpirationDate(lots[0]?.expirationDate || '');
      setCloudStatus('Sincronizado');
      return context;
    } finally {
      setAdjustLotLoading(false);
    }
  };

  const resetAdjustLotState = () => {
    setAdjustLotContext(null);
    setAdjustLotRows([]);
    setAdjustCorrectionSourceId('');
    setAdjustCorrectionLotNumber('');
    setAdjustCorrectionExpirationDate('');
  };

  const invalidateLotIntegrity = (medId) => {
    setLotIntegrityAuditByMedId((previous) => {
      if (!previous[medId]) return previous;
      const next = { ...previous };
      delete next[medId];
      return next;
    });
  };

  // Recuento fisico: la suma de los lotes declarados pasa a ser el saldo. Se
  // escribe en un solo batch la liberacion de lo anterior, los lotes nuevos y el
  // ancla de saldo, para que global y lotes nunca queden desalineados a medias.
  const applyLotRecount = async () => {
    const medId = adjustLotContext?.medId;
    if (!medId || adjustLotSaving) return;
    if (!lotInitializationByMedId[medId]?.completed) return;
    if (pendingCount > 0) {
      alert('Sincronice los movimientos pendientes antes de ajustar lotes.');
      return;
    }
    const pharmacist = toUpper(adjustPharmacist || pharmacists[0] || '');
    if (!pharmacist) {
      alert('Seleccione el farmaceutico responsable.');
      return;
    }
    const draftPlan = planLotRecount(
      mergeTransactionsById(transactions, []).filter((item) => item.medId === medId),
      medId,
      adjustLotRows,
    );
    if (!draftPlan.valid) {
      alert(getLotInitializationErrorMessage(draftPlan.errors[0] || ''));
      return;
    }
    const expiredRows = draftPlan.rows.filter((row) => isLotExpired(row.expirationDate));
    if (expiredRows.length > 0) {
      const proceedExpired = await requestStyledConfirm(
        `El recuento incluye ${expiredRows.length} lote(s) vencido(s). Quedaran registrados para trazabilidad, pero no se usaran en egresos automaticos. ¿Desea continuar?`,
      );
      if (!proceedExpired) return;
    }
    const confirmed = await requestStyledConfirm(
      draftPlan.rows.length === 0
        ? `Confirme llevar ${adjustLotContext.medName} a CERO. Se liberaran ${draftPlan.currentLotStock} unidad(es) en ${draftPlan.releaseAllocations.length} lote(s) y el saldo quedara en 0.`
        : `Confirme el recuento de ${adjustLotContext.medName}: ${draftPlan.newTotal} unidad(es) en ${draftPlan.rows.length} lote(s). El saldo pasara de ${adjustLotContext.globalStock} a ${draftPlan.newTotal}.`,
    );
    if (!confirmed) return;
    const authorized = await requestSecurityKey();
    if (!authorized) return;
    setAdjustLotSaving(true);
    setCloudStatus('Aplicando recuento de lotes...');
    try {
      // Reverificacion contra Firestore: la app esta en uso real y un egreso
      // registrado mientras se contaba invalidaria el recuento.
      const latestLoaded = await loadAllForMed(medId);
      if (!Array.isArray(latestLoaded)) throw new Error('No se pudo reverificar el estado de lotes.');
      const completeTransactions = latestLoaded;
      const plan = planLotRecount(completeTransactions, medId, adjustLotRows);
      const latestGlobalStock = computeMedStock(completeTransactions, medId);
      if (!plan.valid) {
        alert('La distribucion dejo de ser valida. Revise las filas del recuento.');
        return;
      }
      if (plan.currentLotStock !== adjustLotContext.lotStock || latestGlobalStock !== adjustLotContext.globalStock) {
        alert(
          `El medicamento cambio mientras se contaba (saldo ${adjustLotContext.globalStock} -> ${latestGlobalStock}, lotes ${adjustLotContext.lotStock} -> ${plan.currentLotStock}). ` +
            'Se recargaron las existencias: revise el recuento y vuelva a aplicarlo.',
        );
        await loadAdjustLotContext(medId);
        return;
      }
      const createdAt = Date.now();
      const now = new Date().toLocaleString('es-CR', {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hour12: true,
        timeZone: CR_TIMEZONE,
      });
      const groupId = `lot-adjust-${medId}-${createdAt}`;
      const baseFields = {
        date: now,
        medId,
        cama: '',
        prescription: '',
        dosis: '',
        rxType: 'CERRADA',
        rxQuantity: 0,
        rxUsed: 0,
        pharmacist,
        service: 'AJUSTE MANUAL DE LOTES',
        isLotAdjustment: true,
        affectsGlobalStock: false,
        adjustmentGroupId: groupId,
      };
      const releaseTransaction =
        plan.currentLotStock > 0
          ? {
              ...baseFields,
              id: `${createdAt}-release`,
              createdAt,
              type: 'OUT',
              amount: plan.currentLotStock,
              observacion: 'LIBERACION DE EXISTENCIAS POR RECUENTO; NO AFECTA EL SALDO GLOBAL',
              lotAllocations: plan.releaseAllocations,
            }
          : null;
      const lotTransactions = plan.rows.map((row, index) => ({
        ...baseFields,
        id: `${createdAt}-lot-${index}`,
        createdAt: createdAt + index + 1,
        type: 'IN',
        amount: row.quantity,
        observacion: 'EXISTENCIA DECLARADA EN RECUENTO; NO AFECTA EL SALDO GLOBAL',
        lotNumber: row.lotNumber,
        expirationDate: row.expirationDate,
      }));
      const anchorTransaction = {
        id: createdAt + plan.rows.length + 2,
        date: now,
        createdAt: createdAt + plan.rows.length + 2,
        medId,
        type: 'IN',
        amount: 0,
        service: 'AJUSTE MANUAL DE SALDO',
        cama: '',
        prescription: '',
        rxType: 'CERRADA',
        rxQuantity: 0,
        rxUsed: 0,
        pharmacist,
        observacion: `RECUENTO DE LOTES: ${plan.newTotal} UNIDAD(ES) EN ${plan.rows.length} LOTE(S)`,
        isCierre: true,
        cierreTurno: 'AJUSTE MANUAL SALDO',
        totalRecetas: 0,
        totalMedicamento: plan.newTotal,
        adjustmentGroupId: groupId,
      };
      const written = [...(releaseTransaction ? [releaseTransaction] : []), ...lotTransactions, anchorTransaction];
      const batch = writeBatch(db);
      written.forEach((item) => batch.set(doc(db, dataDocPath, 'transactions', String(item.id)), item));
      await batch.commit();
      setTransactions((prev) => mergeTransactionsById(prev, written));
      invalidateLotIntegrity(medId);
      logSyncEvent('lot_recount', `medId=${medId} total=${plan.newTotal} lots=${plan.rows.length}`);
      setCloudStatus('Sincronizado');
      alert(`Recuento aplicado. Saldo y existencia por lotes quedaron en ${plan.newTotal}.`);
      await loadAdjustLotContext(medId);
    } catch (error) {
      console.error(error);
      setCloudStatus('Sin conexion');
      alert('No se pudo aplicar el recuento. No se modifico nada.');
    } finally {
      setAdjustLotSaving(false);
    }
  };

  // La correccion de lote reescribe el ingreso de origen y los egresos ya
  // asignados a el. Si alguno quedo dentro de un periodo cerrado, la correccion
  // estaria modificando historial inmutable, asi que se bloquea.
  const findClosureLockedInPlan = (items, plan) => {
    const ids = new Set([
      String(plan?.origin?.sourceTransactionId),
      ...(plan?.affectedTransactions || []).map((item) => String(item.id)),
    ]);
    return (items || []).filter((t) => ids.has(String(t.id)) && isLockedTransaction(t));
  };

  const blockIfClosureLockedPlan = (items, plan) => {
    const locked = findClosureLockedInPlan(items, plan);
    if (locked.length === 0) return false;
    alert(
      'No se puede corregir este lote.\n\n' +
      `${locked.length} de los movimientos afectados son anteriores a un CIERRE 24 HORAS y el periodo ya esta cerrado.\n` +
      'Registre un ajuste de saldo en el periodo abierto en lugar de reescribir el historial.',
    );
    return true;
  };

  // Correccion de digitacion: reescribe el origen y el snapshot que quedo en los
  // egresos ya asignados. No mueve cantidades, por lo que no lleva ancla.
  const applyLotCorrection = async () => {
    const medId = adjustLotContext?.medId;
    if (!medId || adjustLotSaving) return;
    if (!lotInitializationByMedId[medId]?.completed) return;
    if (pendingCount > 0) {
      alert('Sincronice los movimientos pendientes antes de ajustar lotes.');
      return;
    }
    const draftPlan = planLotCorrection(
      transactions.filter((item) => item.medId === medId),
      medId,
      adjustCorrectionSourceId,
      { lotNumber: adjustCorrectionLotNumber, expirationDate: adjustCorrectionExpirationDate },
    );
    if (!draftPlan.valid) {
      const [error] = draftPlan.errors;
      alert(
        error === 'NO_CHANGES'
          ? 'No hay cambios que aplicar: el lote y la fecha son los mismos.'
          : error === 'MISSING_LOT_NUMBER'
            ? 'Ingrese el numero de lote corregido.'
            : error === 'INVALID_EXPIRATION_DATE'
              ? 'Ingrese una fecha de expiracion valida.'
              : 'No se encontro el lote seleccionado. Recargue las existencias.',
      );
      return;
    }
    if (blockIfClosureLockedPlan(transactions, draftPlan)) return;
    const confirmed = await requestStyledConfirm(
      `Confirme la correccion del lote ${draftPlan.origin.lotNumber} (${formatLotExpirationDate(draftPlan.origin.expirationDate)}) a ` +
        `${draftPlan.lotNumber} (${formatLotExpirationDate(draftPlan.expirationDate)}). ` +
        `Se actualizaran tambien ${draftPlan.affectedTransactions.length} egreso(s) ya asignados a ese lote.`,
    );
    if (!confirmed) return;
    const authorized = await requestSecurityKey();
    if (!authorized) return;
    setAdjustLotSaving(true);
    setCloudStatus('Corrigiendo lote...');
    try {
      const latestLoaded = await loadAllForMed(medId);
      if (!Array.isArray(latestLoaded)) throw new Error('No se pudo reverificar el lote.');
      const completeTransactions = latestLoaded;
      const plan = planLotCorrection(completeTransactions, medId, adjustCorrectionSourceId, {
        lotNumber: adjustCorrectionLotNumber,
        expirationDate: adjustCorrectionExpirationDate,
      });
      if (!plan.valid) {
        alert('El lote cambio mientras se editaba. Recargue las existencias e intente de nuevo.');
        await loadAdjustLotContext(medId);
        return;
      }
      // Reverificacion sobre el historial completo: la lista en memoria pudo no
      // incluir egresos viejos ya congelados.
      if (blockIfClosureLockedPlan(completeTransactions, plan)) return;
      const batch = writeBatch(db);
      batch.set(
        doc(db, dataDocPath, 'transactions', String(plan.origin.sourceTransactionId)),
        { lotNumber: plan.lotNumber, expirationDate: plan.expirationDate },
        { merge: true },
      );
      plan.affectedTransactions.forEach((item) => {
        batch.set(doc(db, dataDocPath, 'transactions', String(item.id)), { lotAllocations: item.lotAllocations }, { merge: true });
      });
      await batch.commit();
      setTransactions((prev) =>
        prev.map((item) => {
          if (String(item.id) === String(plan.origin.sourceTransactionId)) {
            return { ...item, lotNumber: plan.lotNumber, expirationDate: plan.expirationDate };
          }
          const patch = plan.affectedTransactions.find((entry) => String(entry.id) === String(item.id));
          return patch ? { ...item, lotAllocations: patch.lotAllocations } : item;
        }),
      );
      invalidateLotIntegrity(medId);
      logSyncEvent('lot_correction', `medId=${medId} lot=${plan.lotNumber} touched=${plan.affectedTransactions.length}`);
      setCloudStatus('Sincronizado');
      alert(`Lote corregido. Se actualizaron ${plan.affectedTransactions.length} egreso(s) relacionados.`);
      await loadAdjustLotContext(medId);
    } catch (error) {
      console.error(error);
      setCloudStatus('Sin conexion');
      alert('No se pudo corregir el lote. No se modifico nada.');
    } finally {
      setAdjustLotSaving(false);
    }
  };

  const openLotInitialization = async (medId) => {
    if (!medId || lotInitializationByMedId[medId]?.completed) return;
    if (pendingCount > 0) {
      alert('Sincronice los movimientos pendientes antes de inicializar lotes.');
      return;
    }
    setCloudStatus('Verificando saldo completo...');
    const loaded = await loadAllForMed(medId);
    if (!Array.isArray(loaded)) {
      setCloudStatus('Sin conexion');
      alert('No se pudo cargar el historial completo del medicamento. Intente de nuevo.');
      return;
    }
    const completeTransactions = loaded;
    const targetStock = computeMedStock(completeTransactions, medId);
    if (targetStock < 0) {
      alert('El medicamento tiene saldo negativo. Debe corregirlo antes de inicializar lotes.');
      return;
    }
    setLotInitializationMedId(medId);
    setLotInitializationTargetStock(targetStock);
    setLotInitializationRows(targetStock > 0 ? [{ lotNumber: '', expirationDate: '', quantity: '' }] : []);
    setLotInitializationPharmacist(pharmacists[0] || '');
    setModalType('lot-initialization');
    setShowModal(true);
    setCloudStatus('Sincronizado');
  };

  const updateLotInitializationRow = (index, field, value) => {
    setLotInitializationRows((prev) => prev.map((row, rowIndex) => (rowIndex === index ? { ...row, [field]: value } : row)));
  };

  const adjustRecountTotal = useMemo(
    () => adjustLotRows.reduce((sum, row) => sum + (Number.parseInt(row.quantity, 10) || 0), 0),
    [adjustLotRows],
  );

  const lotInitializationValidation = useMemo(
    () => validateLotInitialization(lotInitializationRows, lotInitializationTargetStock),
    [lotInitializationRows, lotInitializationTargetStock],
  );

  // Guardia para el cierre: el total a grabar (totalMedicamento) se calcula sobre
  // los movimientos cargados. Si el historial del medicamento no esta completo,
  // ese total podria salir sobre datos parciales y corromper el ancla de saldo.
  const ensureMedFullyLoadedForCierre = async () => {
    const status = medLoadStatus[selectedMedId];
    if (status === 'loading') {
      alert('Cargando el historial completo del medicamento. Espere unos segundos e intente de nuevo.');
      return false;
    }
    if (status === 'complete') return true;
    // 'idle'/'error' (p. ej. indice Firestore aun no creado): no podemos garantizar
    // que el historial este completo. Avisar y exigir confirmacion explicita.
    return requestStyledConfirm(
      'No se pudo verificar el historial COMPLETO de este medicamento (posible indice de Firestore faltante). ' +
        'El total del cierre podria calcularse sobre datos parciales y descuadrar el saldo. ¿Desea continuar de todos modos?',
    );
  };

  // Cierre desde el Dashboard: misma ventana y mismas guardias que el boton
  // "Cierre Inventario" del Kardex. Como el Dashboard no carga el historial
  // completo de cada medicamento, se carga aqui antes de abrir la ventana.
  const openCierreFromDashboard = async (medId) => {
    if (pendingCount > 0) {
      alert('No puede realizar cierre con pendientes de sincronizacion.');
      return;
    }
    setSelectedMedId(medId);
    if (medLoadStatus[medId] === 'loading') {
      alert('Cargando el historial completo del medicamento. Espere unos segundos e intente de nuevo.');
      return;
    }
    if (medLoadStatus[medId] !== 'complete') {
      const loaded = await loadAllForMed(medId);
      if (!Array.isArray(loaded)) {
        const proceed = await requestStyledConfirm(
          'No se pudo verificar el historial COMPLETO de este medicamento (posible indice de Firestore faltante). ' +
            'El total del cierre podria calcularse sobre datos parciales y descuadrar el saldo. ¿Desea continuar de todos modos?',
        );
        if (!proceed) return;
      }
    }
    setModalType('cierre');
    setCierreTurnoValue('SEGUNDO TURNO');
    setShowCatalogMenu(false);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const now = new Date().toLocaleString('es-CR', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: true,
      timeZone: CR_TIMEZONE,
    });

    if (modalType === 'lot-initialization') {
      if (lotInitializationByMedId[lotInitializationMedId]?.completed || lotInitializationSaving) return;
      const pharmacist = toUpper(formData.get('lotInitializationPharmacist'));
      const validation = validateLotInitialization(lotInitializationRows, lotInitializationTargetStock);
      if (!pharmacist) {
        alert('Seleccione el farmaceutico responsable.');
        return;
      }
      if (!validation.valid) {
        alert('La distribucion no es valida. Revise lotes, fechas, cantidades y la diferencia pendiente.');
        return;
      }
      const expiredRows = validation.rows.filter((row) => isLotExpired(row.expirationDate));
      if (expiredRows.length > 0) {
        const proceedExpired = await requestStyledConfirm(
          `La distribucion incluye ${expiredRows.length} lote(s) vencido(s). Se registraran para trazabilidad, pero no se usaran automaticamente. ¿Desea continuar?`,
        );
        if (!proceedExpired) return;
      }
      const confirmed = await requestStyledConfirm(
        `Confirme la inicializacion unica de ${medications.find((med) => med.id === lotInitializationMedId)?.name || lotInitializationMedId} con ${validation.total} unidades en ${validation.rows.length} lote(s).`,
      );
      if (!confirmed) return;
      setLotInitializationSaving(true);
      try {
        const latestLoaded = await loadAllForMed(lotInitializationMedId);
        if (!Array.isArray(latestLoaded)) throw new Error('No se pudo verificar el saldo final.');
        const completeTransactions = latestLoaded;
        const latestStock = computeMedStock(completeTransactions, lotInitializationMedId);
        if (latestStock !== lotInitializationTargetStock) {
          alert(`El saldo cambio de ${lotInitializationTargetStock} a ${latestStock}. Vuelva a abrir el asistente para conciliarlo.`);
          return;
        }
        const groupId = `lot-init-${lotInitializationMedId}-${Date.now()}`;
        const createdAt = Date.now();
        const initializationTransactions = validation.rows.map((row, index) => ({
          id: `${createdAt}-${index}`,
          date: now,
          createdAt: createdAt + index,
          medId: lotInitializationMedId,
          type: 'IN',
          amount: row.quantity,
          service: 'INICIALIZACION DE LOTES',
          cama: '',
          prescription: '',
          dosis: '',
          rxType: 'CERRADA',
          rxQuantity: 0,
          rxUsed: 0,
          observacion: 'DISTRIBUCION INICIAL DE EXISTENCIAS; NO AFECTA EL SALDO GLOBAL',
          pharmacist,
          lotNumber: row.lotNumber,
          expirationDate: row.expirationDate,
          isLotInitialization: true,
          affectsGlobalStock: false,
          initializationGroupId: groupId,
        }));
        const completedState = {
          completed: true,
          completedAt: new Date().toISOString(),
          completedBy: pharmacist,
          targetStock: validation.target,
          distributedQuantity: validation.total,
          lotCount: validation.rows.length,
          groupId,
        };
        const nextInitializationState = { ...lotInitializationByMedId, [lotInitializationMedId]: completedState };
        const batch = writeBatch(db);
        initializationTransactions.forEach((item) => {
          batch.set(doc(db, dataDocPath, 'transactions', String(item.id)), item);
        });
        batch.set(doc(db, dataDocPath), { lotInitializationByMedId: nextInitializationState }, { merge: true });
        await batch.commit();
        setTransactions((prev) => mergeTransactionsById(prev, initializationTransactions));
        setLotInitializationByMedId(nextInitializationState);
      } catch (error) {
        console.error(error);
        alert('No se pudo completar la inicializacion. No se marco el medicamento como inicializado.');
        return;
      } finally {
        setLotInitializationSaving(false);
      }
    } else if (modalType === 'kardex') {
      const rxType = isQuickIngreso ? 'CERRADA' : formData.get('rxType');
      const rxQuantity = rxType === 'ABIERTA' ? parseInt(formData.get('rxQuantity'), 10) || 0 : 0;
      const amount = parseInt(formData.get('amount'), 10) || 0;
      const medId = formData.get('medicationId');
      const prescription = isQuickIngreso ? '' : toUpper(formData.get('prescription'));
      const lotNumber = isQuickIngreso ? toUpper(formData.get('lotNumber')) : '';
      const expirationDate = isQuickIngreso ? String(formData.get('expirationDate') || '') : '';
      if (isQuickIngreso) {
        const validation = validateLotEntry({ amount, lotNumber, expirationDate });
        if (validation.errors.includes('INVALID_AMOUNT')) {
          alert('La cantidad del ingreso debe ser un entero mayor que cero.');
          return;
        }
        if (validation.errors.includes('MISSING_LOT_NUMBER')) {
          alert('Ingrese el numero de lote.');
          return;
        }
        if (validation.errors.includes('INVALID_EXPIRATION_DATE')) {
          alert('Ingrese una fecha de expiracion valida.');
          return;
        }
        if (isLotExpired(expirationDate)) {
          const proceed = await requestStyledConfirm(
            `El lote ${lotNumber} ya esta vencido (${expirationDate}). ¿Desea registrar el ingreso de todos modos?`,
          );
          if (!proceed) return;
        }
      }
      const rxUsed =
        rxType === 'ABIERTA' && rxQuantity > 0 ? nextOpenRxUse(transactions, medId, prescription, rxQuantity, amount) : 0;
      if (!isQuickIngreso) {
        const proceed = await confirmIfNegativeStock(medId, amount);
        if (!proceed) return;
      }
      const lotAllocations = isQuickIngreso ? null : await prepareLotAllocations(medId, amount);
      if (!isQuickIngreso && !lotAllocations) return;
      const newTransaction = {
        id: Date.now(),
        date: now,
        createdAt: Date.now(),
        medId,
        type: isQuickIngreso ? 'IN' : 'OUT',
        amount,
        service: isQuickIngreso ? 'INGRESO A INVENTARIO' : toUpper(formData.get('service')),
        cama: isQuickIngreso ? '' : toUpper(formData.get('cama')),
        prescription,
        dosis: toUpper(formData.get('dosis')),
        rxType,
        rxQuantity,
        rxUsed,
        observacion: isQuickIngreso ? '' : toUpper(formData.get('observacion')),
        pharmacist: toUpper(formData.get('pharmacist') || pharmacists[0] || ''),
        ...(isQuickIngreso ? { lotNumber, expirationDate } : {}),
        ...(!isQuickIngreso ? { lotAllocations } : {}),
      };
      const okKardex = enqueueWrite({ type: 'set', collection: 'transactions', id: newTransaction.id, data: newTransaction });
      if (!okKardex) {
        notifyWriteFailed(isQuickIngreso ? 'el ingreso' : 'el rebajo');
        return;
      }
      setTransactions((previous) => mergeTransactionsById(previous, [newTransaction]));
    } else if (modalType === 'kardex-edit') {
      const current = transactions.find((t) => t.id === editingTransactionId);
      if (!current) {
        alert('No se encontro el movimiento que desea editar.');
        return;
      }
      // Corte temprano: el movimiento pertenece a un periodo ya cerrado.
      if (isLockedTransaction(current)) {
        notifyClosureLocked('modificar este movimiento');
        setShowModal(false);
        return;
      }
      const isIncome = current.type === 'IN';
      const rxType = isIncome ? 'CERRADA' : formData.get('rxType');
      const rxQuantity = rxType === 'ABIERTA' ? parseInt(formData.get('rxQuantity'), 10) || 0 : 0;
      const amount = parseInt(formData.get('amount'), 10) || 0;
      const medId = formData.get('medicationId');
      const prescription = isIncome ? '' : toUpper(formData.get('prescription'));
      const lotNumber = isIncome ? toUpper(formData.get('lotNumber')) : '';
      const expirationDate = isIncome ? String(formData.get('expirationDate') || '') : '';
      if (isIncome) {
        const validation = validateLotEntry({ amount, lotNumber, expirationDate });
        if (validation.errors.includes('INVALID_AMOUNT')) {
          alert('La cantidad del ingreso debe ser un entero mayor que cero.');
          return;
        }
        if (validation.errors.includes('MISSING_LOT_NUMBER') || validation.errors.includes('INVALID_EXPIRATION_DATE')) {
          alert('Ingrese un numero de lote y una fecha de expiracion validos.');
          return;
        }
        const editState = getLotOriginEditState(transactions, current, { medId, amount, lotNumber, expirationDate });
        if (!editState.allowed) {
          const usedQuantity = editState.usedQuantity;
          alert(`Este ingreso ya tiene ${usedQuantity} unidades asignadas a egresos. No se puede cambiar medicamento, cantidad, lote ni expiracion.`);
          return;
        }
        if (isLotExpired(expirationDate) && expirationDate !== current.expirationDate) {
          const proceed = await requestStyledConfirm(
            `El lote ${lotNumber} ya esta vencido (${expirationDate}). ¿Desea guardar el cambio de todos modos?`,
          );
          if (!proceed) return;
        }
      }
      const lotAllocations = isIncome ? null : await prepareLotAllocations(medId, amount, editingTransactionId);
      if (!isIncome && !lotAllocations) return;
      const rxUsed =
        rxType !== 'ABIERTA'
          ? 0
          : current?.rxType === 'ABIERTA'
            ? Math.min(Math.max(Number(current?.rxUsed) || 0, amount), rxQuantity)
            : Math.max(
                amount || 1,
                Math.min(
                  nextOpenRxUse(
                    transactions.filter((t) => t.id !== editingTransactionId),
                    medId,
                    prescription,
                    rxQuantity,
                    amount,
                  ),
                  rxQuantity || 1,
                ),
              );
      const updated = {
        ...current,
        id: editingTransactionId,
        // Conservar la fecha original: editar el contenido de un movimiento no
        // debe moverlo a otro periodo ni cambiar la fecha mostrada en el Kardex.
        date: current?.date || now,
        createdAt: current?.createdAt ?? parseDateTime(current?.date || now)?.getTime() ?? Date.now(),
        medId,
        type: isIncome ? 'IN' : 'OUT',
        amount,
        service: isIncome ? 'INGRESO A INVENTARIO' : toUpper(formData.get('service')),
        cama: isIncome ? '' : toUpper(formData.get('cama')),
        prescription,
        dosis: isIncome ? '' : toUpper(formData.get('dosis')),
        rxType,
        rxQuantity,
        rxUsed,
        observacion: isIncome ? '' : toUpper(formData.get('observacion')),
        pharmacist: toUpper(formData.get('pharmacist')),
        ...(isIncome ? { lotNumber, expirationDate } : {}),
        ...(!isIncome ? { lotAllocations } : {}),
      };
      const okKardexEdit = enqueueWrite({ type: 'set', collection: 'transactions', id: updated.id, data: updated });
      if (!okKardexEdit) {
        notifyWriteFailed('la edicion');
        return;
      }
      setTransactions((previous) => previous.map((t) => (t.id === editingTransactionId ? updated : t)));
    } else if (modalType === 'auditoria') {
      const newExp = {
        id: Date.now(),
        fecha: now,
        createdAt: Date.now(),
        servicio: toUpper(formData.get('servicio')),
        cedula: toUpper(formData.get('cedula')),
        receta: toUpper(formData.get('receta')),
        medicamento: toUpper(formData.get('medicamento')),
        dosis:
          dosisType === 'INFUSION'
            ? `INFUSION: ${formData.get('inf_amps')} AMPOLLAS EN ${formData.get('inf_vol')} CC A ${formData.get('inf_vel')} CC/HR DURACION: ${formData.get('inf_dur')} HRS`
            : toUpper(formData.get('dosis')),
        condicion: toUpper(formData.get('condicion')),
        farmaceutico: toUpper(formData.get('farmaceutico')),
      };
      const okExp = enqueueWrite({ type: 'set', collection: 'expedientes', id: newExp.id, data: newExp });
      if (!okExp) {
        notifyWriteFailed('el expediente');
        return;
      }
      setExpedientes([newExp, ...expedientes]);
    } else if (modalType === 'auditoria-edit') {
      const current = expedientes.find((e) => e.id === editingExpedienteId);
      const updated = {
        id: editingExpedienteId,
        fecha: current?.fecha || now,
        createdAt: current?.createdAt ?? parseDateTime(current?.fecha || now)?.getTime() ?? Date.now(),
        servicio: toUpper(formData.get('servicio')),
        cedula: toUpper(formData.get('cedula')),
        receta: toUpper(formData.get('receta')),
        medicamento: toUpper(formData.get('medicamento')),
        dosis:
          dosisType === 'INFUSION'
            ? `INFUSION: ${formData.get('inf_amps')} AMPOLLAS EN ${formData.get('inf_vol')} CC A ${formData.get('inf_vel')} CC/HR DURACION: ${formData.get('inf_dur')} HRS`
            : toUpper(formData.get('dosis')),
        condicion: toUpper(formData.get('condicion')),
        farmaceutico: toUpper(formData.get('farmaceutico')),
      };
      const okExpEdit = enqueueWrite({ type: 'set', collection: 'expedientes', id: updated.id, data: updated });
      if (!okExpEdit) {
        notifyWriteFailed('la edicion del expediente');
        return;
      }
      setExpedientes(expedientes.map((e) => (e.id === editingExpedienteId ? updated : e)));
    } else if (modalType === 'auditoria-rate-change') {
      const parent = expedientes.find((e) => e.id === editingExpedienteId);
      if (parent) {
        const newRate = formData.get('new_rate');
        const newDuration = formData.get('new_duration');
        const newDosis = `CAMBIO VELOCIDAD: ${newRate} CC/HR - NUEVA DURACION: ${newDuration} HRS`;
        const newEntry = {
          ...parent,
          id: Date.now(),
          fecha: now,
          createdAt: Date.now(),
          dosis: toUpper(newDosis),
          condicion: 'CAMBIO VELOCIDAD INFUSION',
          farmaceutico: toUpper(formData.get('farmaceutico')),
        };
        const okRateChg = enqueueWrite({ type: 'set', collection: 'expedientes', id: newEntry.id, data: newEntry });
        if (!okRateChg) {
          notifyWriteFailed('el cambio de velocidad');
          return;
        }
        setExpedientes([newEntry, ...expedientes]);
      }
    } else if (modalType === 'cierre') {
      if (pendingCount > 0) {
        alert('No puede guardar cierre con pendientes de sincronizacion.');
        return;
      }
      if (medLoadStatus[selectedMedId] === 'loading') {
        alert('Cargando el historial completo del medicamento. Espere a que termine antes de cerrar.');
        return;
      }
      let verifiedClosingStock = Number(selectedCurrentStock) || 0;
      if (lotInitializationByMedId[selectedMedId]?.completed) {
        const integrity = await verifyLotIntegrity(selectedMedId, { notify: false });
        if (!integrity?.match) {
          alert('No puede guardar el cierre: el saldo global no coincide con las existencias por lote. Revise la integridad en Configuracion.');
          return;
        }
        verifiedClosingStock = integrity.globalStock;
      }
      const cierreTurno = toUpper(formData.get('turno'));
      const computedTotalMedicamento = verifiedClosingStock;
      if (cierreTurno === CLOSURE_24H_TURNO) {
        const lockedCount = transactions.filter((t) => t.medId === selectedMedId).length;
        const medName = medications.find((m) => m.id === selectedMedId)?.name || selectedMedId;
        const confirmClosure = await requestStyledConfirm(
          `Este CIERRE 24 HORAS congelara el historial de ${medName}: ` +
            `${lockedCount} movimiento(s) anteriores quedaran inmutables (no se podran editar ni eliminar), ` +
            'incluido el cierre mismo. ¿Desea continuar?',
        );
        if (!confirmClosure) return;
      }
      // El corte se fija despues de confirmar, para que un movimiento registrado
      // mientras el dialogo estaba abierto no quede del lado equivocado del cierre.
      const closureCreatedAt = Date.now();
      const newCierre = {
        id: closureCreatedAt,
        date: now,
        createdAt: closureCreatedAt,
        medId: selectedMedId,
        type: 'IN',
        amount: 0,
        service: 'CIERRE DE INVENTARIO',
        cama: '',
        prescription: '',
        rxType: 'CERRADA',
        rxQuantity: 0,
        rxUsed: 0,
        pharmacist: toUpper(formData.get('farmaceutico')),
        isCierre: true,
        cierreTurno,
        totalRecetas: parseInt(formData.get('totalRecetas'), 10) || 0,
        totalMedicamento: computedTotalMedicamento,
      };
      const okCierre = enqueueWrite({ type: 'set', collection: 'transactions', id: newCierre.id, data: newCierre });
      if (!okCierre) {
        notifyWriteFailed('el cierre');
        return;
      }
      setTransactions((previous) => mergeTransactionsById(previous, [newCierre]));
      if (cierreTurno === CLOSURE_24H_TURNO) {
        // El candado persistido es lo que leen las reglas de Firestore: sin el,
        // el bloqueo solo existiria en pantalla. Va por la misma cola que el
        // cierre, asi que respeta el modo sin conexion.
        const okLock = enqueueWrite({
          type: 'set',
          collection: 'closureLocks',
          id: selectedMedId,
          data: {
            id: selectedMedId,
            medId: selectedMedId,
            cutoff: closureCreatedAt,
            closureId: newCierre.id,
            updatedAt: closureCreatedAt,
            updatedBy: newCierre.pharmacist,
            reset: false,
          },
        });
        if (!okLock) notifyWriteFailed('el bloqueo del cierre de 24 horas');
        else setClosureLocksByMedId((prev) => ({ ...prev, [selectedMedId]: closureCreatedAt }));
      }
    } else if (modalType === 'cross-check') {
      const selectedVerifier = toUpper(formData.get('crossCheckPharmacist'));
      if (!editingTransactionId || !selectedVerifier) return;
      const updatedTransactions = transactions.map((t) =>
        t.id === editingTransactionId
          ? {
              ...t,
              crossCheckPharmacist: selectedVerifier,
              crossCheckedAt: now,
            }
          : t,
      );
      const updatedTx = updatedTransactions.find((t) => t.id === editingTransactionId);
      if (updatedTx) {
        const okCross = enqueueWrite({ type: 'set', collection: 'transactions', id: updatedTx.id, data: updatedTx });
        if (!okCross) {
          notifyWriteFailed('la verificacion cruzada');
          return;
        }
      }
      setTransactions((previous) => previous.map((item) => item.id === editingTransactionId
        ? { ...item, crossCheckPharmacist: selectedVerifier, crossCheckedAt: now }
        : item));
    } else if (modalType === 'open-rx-use') {
      if (!pendingOpenRxTransaction) return;
      const selectedPharmacist = toUpper(formData.get('openRxPharmacist'));
      const selectedAmount = parseInt(formData.get('openRxAmount'), 10);
      if (!selectedPharmacist) return;
      if (!Number.isFinite(selectedAmount) || selectedAmount <= 0) return;
      // false = la receta no admite esa cantidad; el modal sigue abierto con el aviso.
      const used = await handleOpenRxUse(pendingOpenRxTransaction, selectedPharmacist, selectedAmount);
      if (used === false) return;
      setPendingOpenRxTransaction(null);
      setOpenRxAmountValue('');
    } else if (modalType === 'open-rx-adjust') {
      if (!pendingOpenRxAdjustTransaction) return;
      const selectedPharmacist = toUpper(formData.get('openRxAdjustPharmacist'));
      const selectedValue = parseInt(formData.get('openRxAdjustValue'), 10);
      if (!selectedPharmacist) return;
      if (!Number.isFinite(selectedValue) || selectedValue < 0) return;
      const rxQuantity = Number(pendingOpenRxAdjustTransaction.rxQuantity) || 0;
      if (rxQuantity > 0 && selectedValue > rxQuantity) {
        alert(`El nuevo dato no puede ser mayor a ${rxQuantity}.`);
        return;
      }
      const currentRxUsed = Number(pendingOpenRxAdjustTransaction.rxUsed) || 0;
      const updated = {
        ...pendingOpenRxAdjustTransaction,
        rxUsed: selectedValue,
        rxAdjusted: true,
        rxAdjustedAt: now,
        rxAdjustedBy: selectedPharmacist,
        rxAdjustedFrom: currentRxUsed,
      };
      const okOpenRxAdj = enqueueWrite({ type: 'set', collection: 'transactions', id: updated.id, data: updated });
      if (!okOpenRxAdj) {
        notifyWriteFailed('el ajuste de receta abierta');
        return;
      }
      setTransactions((previous) => previous.map((t) => (t.id === updated.id ? updated : t)));
      setPendingOpenRxAdjustTransaction(null);
      setOpenRxAdjustValue('');
    } else if (modalType === 'auditoria-repeat') {
      if (!pendingRepeatExpediente) return;
      const selectedCondition = toUpper(formData.get('repeatCondicion'));
      const selectedPharmacist = toUpper(formData.get('repeatFarmaceutico'));
      if (!selectedCondition || !selectedPharmacist) return;
      const baseDosis = pendingRepeatExpediente.dosis || '';
      const isInfusion = baseDosis.toString().startsWith('INFUSION');
      const nextDosis = isInfusion
        ? `INFUSION: ${formData.get('repeat_inf_amps')} AMPOLLAS EN ${formData.get('repeat_inf_vol')} CC A ${formData.get('repeat_inf_vel')} CC/HR DURACION: ${formData.get('repeat_inf_dur')} HRS`
        : baseDosis;
      const duplicated = {
        ...pendingRepeatExpediente,
        id: Date.now(),
        fecha: now,
        createdAt: Date.now(),
        dosis: nextDosis,
        condicion: selectedCondition,
        farmaceutico: selectedPharmacist,
      };
      const okRepeat = enqueueWrite({ type: 'set', collection: 'expedientes', id: duplicated.id, data: duplicated });
      if (!okRepeat) {
        notifyWriteFailed('la repeticion del expediente');
        return;
      }
      setExpedientes([duplicated, ...expedientes]);
      setPendingRepeatExpediente(null);
    } else if (modalType === 'bitacora') {
      const newEntry = {
        id: Date.now(),
        fecha: now,
        createdAt: Date.now(),
        servicio: toUpper(formData.get('servicio')),
        titulo: toUpper(formData.get('titulo')),
        detalle: toUpper(formData.get('detalle')),
        responsable: toUpper(formData.get('responsable')),
      };
      const okBitacora = enqueueWrite({ type: 'set', collection: 'bitacora', id: newEntry.id, data: newEntry });
      if (!okBitacora) {
        notifyWriteFailed('la entrada de bitacora');
        return;
      }
      setBitacora([newEntry, ...bitacora]);
    } else if (modalType === 'med-add') {
      const newId = `med-${Date.now()}`;
      const newMed = {
        id: newId,
        name: toUpper(formData.get('medName')),
        type: formData.get('medType'),
        unitPrice: parseCurrency(formData.get('unitPrice')),
        quota: parseInt(formData.get('quota'), 10) || 0,
      };
      setMedications([newMed, ...medications]);
      setSelectedMedId(newId);
    } else if (modalType === 'med-edit') {
      const updated = {
        id: editingMedId,
        name: toUpper(formData.get('medName')),
        type: formData.get('medType'),
        unitPrice: parseCurrency(formData.get('unitPrice')),
        quota: parseInt(formData.get('quota'), 10) || 0,
      };
      setMedications(medications.map((m) => (m.id === editingMedId ? updated : m)));
    } else if (modalType === 'service-add') {
      const newService = toUpper(formData.get('serviceName'));
      const nextServices = [newService, ...services.filter((s) => s !== newService)];
      const okSvc = enqueueWrite({
        type: 'set',
        collection: 'catalog_services',
        id: toCatalogId(newService),
        data: { id: toCatalogId(newService), name: newService, createdAt: Date.now() },
      });
      if (!okSvc) {
        notifyWriteFailed('el servicio');
        return;
      }
      setServices(nextServices);
    } else if (modalType === 'pharmacist-add') {
      const newPharmacist = toUpper(formData.get('pharmacistName'));
      const nextPharmacists = [newPharmacist, ...pharmacists.filter((p) => p !== newPharmacist)];
      const okPharm = enqueueWrite({
        type: 'set',
        collection: 'catalog_pharmacists',
        id: toCatalogId(newPharmacist),
        data: { id: toCatalogId(newPharmacist), name: newPharmacist, createdAt: Date.now() },
      });
      if (!okPharm) {
        notifyWriteFailed('el farmaceutico');
        return;
      }
      setPharmacists(nextPharmacists);
    } else if (modalType === 'condition-add') {
      const newCondition = toUpper(formData.get('conditionName'));
      const nextCondiciones = [newCondition, ...condiciones.filter((c) => c !== newCondition)];
      const okCond = enqueueWrite({
        type: 'set',
        collection: 'catalog_condiciones',
        id: toCatalogId(newCondition),
        data: { id: toCatalogId(newCondition), name: newCondition, createdAt: Date.now() },
      });
      if (!okCond) {
        notifyWriteFailed('la condicion');
        return;
      }
      setCondiciones(nextCondiciones);
    } else if (modalType === 'reintegro') {
      const rxQuantity = 0;
      const rxType = 'CERRADA';
      const amount = parseInt(formData.get('amount'), 10) || 0;
      const medId = formData.get('medicationId');
      const receta = toUpper(formData.get('receta'));
      const motivo = toUpper(formData.get('motivo'));
      const lotNumber = toUpper(formData.get('lotNumber'));
      const expirationDate = String(formData.get('expirationDate') || '');
      const lotValidation = validateLotEntry({ amount, lotNumber, expirationDate });
      if (!lotValidation.valid) {
        alert('Ingrese una cantidad, un numero de lote y una fecha de expiracion validos para el reintegro.');
        return;
      }
      if (isLotExpired(expirationDate)) {
        const proceedExpired = await requestStyledConfirm(
          `El lote ${lotNumber} esta vencido (${expirationDate}). ¿Desea registrar el reintegro de todos modos?`,
        );
        if (!proceedExpired) return;
      }
      const prescription = `RECETA ${receta} - ${motivo}`;
      const newTransaction = {
        id: Date.now(),
        date: now,
        createdAt: Date.now(),
        medId,
        type: 'IN',
        amount,
        service: 'REINTEGRO',
        cama: '',
        prescription, // Storing combined Receta + Motivo
        rxType,
        rxQuantity,
        rxUsed: 0,
        pharmacist: toUpper(formData.get('farmaceutico') || pharmacists[0] || ''),
        lotNumber,
        expirationDate,
      };
      const okReint = enqueueWrite({ type: 'set', collection: 'transactions', id: newTransaction.id, data: newTransaction });
      if (!okReint) {
        notifyWriteFailed('el reintegro');
        return;
      }
      setTransactions((previous) => mergeTransactionsById(previous, [newTransaction]));
    }
    setShowModal(false);
    setEditingMedId(null);
    setEditingTransactionId(null);
    setEditingExpedienteId(null);
    setRxTypeValue('CERRADA');
    setDosisType('UNICA');
    setPendingOpenRxTransaction(null);
    setPendingOpenRxAdjustTransaction(null);
    setOpenRxAmountValue('');
    setOpenRxAdjustValue('');
  };

  const getKardexRowClass = (t) => {
    if (t.isCierre) {
      return isClosure24h(t) ? '!bg-rose-50 hover:!bg-rose-50' : '!bg-amber-50 hover:!bg-amber-50';
    }
    if (t.type === 'IN' && t.service === 'INGRESO A INVENTARIO') {
      return '!bg-emerald-50 hover:!bg-emerald-50';
    }
    return '';
  };

  const getTransactionLabel = (t) => {
    const formatShiftLabel = (value) => {
      const v = toUpper(value);
      if (v === 'PRIMER' || v === 'PRIMER TURNO') return 'PRIMER TURNO';
      if (v === 'SEGUNDO' || v === 'SEGUNDO TURNO') return 'SEGUNDO TURNO';
      if (v === 'TERCERO' || v === 'TERCER TURNO') return 'TERCER TURNO';
      return value || '';
    };
    if (t.isCierre) {
      return `CIERRE ${formatShiftLabel(t.cierreTurno)} - ${t.date}`;
    }
    const medName = medications.find((m) => m.id === t.medId)?.name || t.medId;
    const tipo = t.type === 'IN' ? 'INGRESO' : 'SALIDA';
    const receta = t.prescription ? `RECETA ${t.prescription}` : 'SIN RECETA';
    return `${tipo} ${t.amount} - ${medName} (${receta}) ${t.date}`;
  };

  const editingTransaction = transactions.find((t) => t.id === editingTransactionId);
  const editingLotUsedQuantity =
    editingTransaction?.type === 'IN'
      ? getLotUsage(transactions, editingTransaction.medId)[String(editingTransaction.id)] || 0
      : 0;

  if (authLoading) {
    return (
      <div className="fixed inset-0 bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl px-6 py-4 shadow-lg border border-slate-200">
          <p className="text-sm font-bold text-slate-700">Cargando sistema...</p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <LoginScreen
        {...{
          authEmail, authError, authPassword, handleAuth, handleGoogleAuth, setAuthEmail, setAuthPassword,
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row font-sans text-slate-900 overflow-hidden">
      {writeBlockedByStorage && (
         <StorageBlockedBanner
           {...{
             flushWriteQueue, logSyncEvent, setSyncError, setWriteBlockedByStorage,
           }}
         />
       )}
      {/* Sidebar - Clean & Professional */}
      <Sidebar
        {...{
          activeTab, setActiveTab,
        }}
      />

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-10 overflow-y-auto max-h-screen">
        <AppHeader
          {...{
            activeTab, authUser, cloudStatus, flushWriteQueue, isFlushingRef, pendingCount, pendingWritesRef,
            queueOverflow, retryTimeoutRef, setBitacora, setCloudStatus, setCondiciones, setDosisType,
            setExpedientes, setIsQuickIngreso, setMedications, setModalType, setPendingCount, setPharmacists,
            setRxTypeValue, setSelectedMedId, setServices, setShowCatalogMenu, setShowModal, setSyncError,
            setSyncErrors, setTransactions, setWriteBlockedByStorage, showCatalogMenu, syncError, syncErrors,
            writeBlockedByStorage,
          }}
        />

        {activeTab === 'dashboard' && (
           <DashboardView
             {...{
               kpiStats, openCierreFromDashboard, requestInventory, reviewsSinceClosure, setActiveTab,
               setSelectedMedId, stats,
             }}
           />
         )}

        {activeTab === 'kardex' && (
           <KardexView
             {...{
               collectionLoadState, currentInventory, dataDocPath, enqueueWrite, ensureMedFullyLoadedForCierre,
               getCurrentOpenRxAmount, getKardexRowClass, getRxProgress, getThirdShiftDispensedHint,
               getTransactionLabel, historicPage, historicTransactions, isLockedTransaction, kardexBalanceById,
               kardexSearch, kardexSearchRef, loadAllForMed, loadMoreCollection, medications, medLoadStatus,
               notifyWriteFailed, pendingCount, pendingWriteKeySet, pharmacists, recentPage, recentTransactions,
               requestSecurityKey, requestStyledConfirm, rxProgressById, selectedMedId, setCierreTurnoValue,
               setCrossCheckPharmacistValue, setEditingMedId, setEditingTransactionId, setIsQuickIngreso,
               setKardexHistoricPage, setKardexRecentPage, setKardexSearch, setMedications, setModalType,
               setObservationView, setOpenRxAdjustPharmacistValue, setOpenRxAdjustValue, setOpenRxAmountValue,
               setOpenRxPharmacistValue, setPendingOpenRxAdjustTransaction, setPendingOpenRxTransaction,
               setRxTypeValue, setSelectedMedId, setShowCatalogMenu, setShowHistoric, setShowModal,
               setTransactions, showHistoric, sortedMedications, thirdShiftDispensedById,
               totalReponerByCierreId, toUpper, transactions,
             }}
           />
         )}

        {activeTab === 'auditoria' && (
           <AuditoriaView
             {...{
               auditoriaPageData, auditoriaSearch, collectionLoadState, condiciones, enqueueWrite, expedientes,
               loadMoreCollection, notifyWriteFailed, pharmacists, setAuditoriaPage, setAuditoriaSearch,
               setEditingExpedienteId, setExpedientes, setIsQuickIngreso, setModalType,
               setPendingRepeatExpediente, setRepeatConditionValue, setRepeatPharmacistValue, setShowModal,
               sortedExpedientes,
             }}
           />
         )}

        {activeTab === 'bitacora' && (
           <BitacoraView
             {...{
               bitacora, bitacoraPageData, collectionLoadState, loadMoreCollection, setBitacora,
               setBitacoraPage, sortedBitacora,
             }}
           />
         )}

        {activeTab === 'solicitud' && (
           <SolicitudView
             {...{
               generateRequestPDF, handleRequestChange, pharmacists, requestInventory, requestPharmacist,
               requestQuantities, selectedRequestMeds, setRequestPharmacist, toggleRequestMed,
             }}
           />
         )}
        {activeTab === 'config' && (
           <ConfigView
             {...{
               adjustBalanceValue, adjustCorrectionExpirationDate, adjustCorrectionLotNumber,
               adjustCorrectionSourceId, adjustLotContext, adjustLotLoading, adjustLotMode, adjustLotRows,
               adjustLotSaving, adjustMedId, adjustPharmacist, adjustRecountTotal, applyExpiredDisposal,
               applyLotCorrection, applyLotRecount, applyManualBalanceAdjustment, backupInProgress,
               configMedicationRows, configMedNameDraft, configMedSearch, dataDocPath, disposalLotKeys,
               disposalNote, disposalPharmacist, disposalSaving, downloadDatabaseBackup,
               downloadFentanylNotebookMarkdown, downloadManualMarkdown, editingConfigMedId,
               generateLotStockPDF, loadAdjustLotContext, loadLotExplorer, lotExplorerLoading, lotExplorerMedId,
               lotExplorerResult, lotExplorerShowDepleted, lotInitializationByMedId, lotIntegrityAuditByMedId,
               lotIntegrityVerifying, lotReportGenerating, maxRecordsDraft, medications, openLotInitialization,
               pendingCount, pharmacists, recordsUsage, releaseGateChecks, resetAdjustLotState, restoreAuditLog,
               restoreDatabaseBackup, restoreInputRef, saveConfigMedicationName, saveMaxRecordsLimit,
               setAdjustBalanceValue, setAdjustCorrectionExpirationDate, setAdjustCorrectionLotNumber,
               setAdjustCorrectionSourceId, setAdjustLotMode, setAdjustLotRows, setAdjustMedId,
               setAdjustPharmacist, setConfigMedNameDraft, setConfigMedSearch, setDisposalLotKeys,
               setDisposalNote, setDisposalPharmacist, setEditingConfigMedId, setLotExplorerMedId,
               setLotExplorerResult, setLotExplorerShowDepleted, setMaxRecordsDraft, setMedications,
               sortedMedications, startConfigMedicationEdit, verifyAllLotIntegrity, verifyLotIntegrity,
             }}
           />
         )}

      </main>

      {authUser && (authLoading || cloudLoading || !cloudReady) && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-40">
          <div className="bg-white rounded-xl px-6 py-4 shadow-lg border border-slate-200">
            <p className="text-sm font-bold text-slate-700">Cargando datos...</p>
          </div>
        </div>
      )}
      {securityPromptOpen && (
         <SecurityPromptModal
           {...{
             resolveSecurityPrompt, securityPromptValue, setSecurityPromptValue,
           }}
         />
       )}
      {confirmPromptOpen && (
         <ConfirmPromptModal
           {...{
             confirmPromptMessage, resolveStyledConfirm,
           }}
         />
       )}
      {observationView && (
         <ObservationModal
           {...{
             observationView, setObservationView,
           }}
         />
       )}

      {/* Simplified Modal */}
      {showModal && (
         <TransactionModal
           {...{
             catalogSearch, cierreTurnoValue, condiciones, crossCheckPharmacistValue, dosisType,
             editingExpedienteId, editingLotUsedQuantity, editingMedId, editingTransaction,
             editingTransactionId, enqueueWrite, expedientes, handleSave, historyReadMetrics, isQuickIngreso,
             lotInitializationMedId, lotInitializationPharmacist, lotInitializationRows,
             lotInitializationSaving, lotInitializationTargetStock, lotInitializationValidation, medications,
             modalType, notifyWriteFailed, openRxAdjustPharmacistValue, openRxAdjustValue, openRxAmountValue,
             openRxPharmacistValue, openRxUseStatus, parseInfusionDose, pendingCount,
             pendingOpenRxAdjustTransaction, pendingOpenRxTransaction, pendingRepeatExpediente, pharmacists,
             repeatConditionValue, repeatPharmacistValue, rxTypeValue, selectedCurrentStock, selectedMedId,
             services, setCatalogSearch, setCierreTurnoValue, setCondiciones, setCrossCheckPharmacistValue,
             setDosisType, setEditingExpedienteId, setEditingMedId, setEditingTransactionId, setIsQuickIngreso,
             setLotInitializationMedId, setLotInitializationPharmacist, setLotInitializationRows,
             setOpenRxAdjustPharmacistValue, setOpenRxAdjustValue, setOpenRxAmountValue,
             setOpenRxPharmacistValue, setPendingOpenRxAdjustTransaction, setPendingOpenRxTransaction,
             setPharmacists, setRepeatConditionValue, setRepeatPharmacistValue, setRxTypeValue, setServices,
             setShowModal, sortedMedications, syncErrors, syncEvents, syncMetrics, toCatalogId, toUpper,
             transactions, updateLotInitializationRow,
           }}
         />
       )
      }
    </div >
  );
};

export default App;

