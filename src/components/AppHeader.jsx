import { signOut } from 'firebase/auth';
import { PlusCircle } from 'lucide-react';
import {
  INITIAL_CONDICIONES, INITIAL_MEDICATIONS, INITIAL_PHARMACISTS, INITIAL_SERVICES,
} from '../constants';
import { auth } from '../firebase';

export default function AppHeader({
  activeTab, authUser, cloudStatus, flushWriteQueue, isFlushingRef, pendingCount, pendingWritesRef,
  queueOverflow, retryTimeoutRef, setBitacora, setCloudStatus, setCondiciones, setDosisType,
  setExpedientes, setIsQuickIngreso, setMedications, setModalType, setPendingCount, setPharmacists,
  setRxTypeValue, setSelectedMedId, setServices, setShowCatalogMenu, setShowModal, setSyncError,
  setSyncErrors, setTransactions, setWriteBlockedByStorage, showCatalogMenu, syncError, syncErrors,
  writeBlockedByStorage,
}) {
  return (
    <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">
          {activeTab === 'dashboard'
            ? 'Resumen Operativo'
            : activeTab === 'kardex'
              ? 'Kardex de Sustancias Controladas'
              : activeTab === 'auditoria'
                ? 'Auditoria de Expedientes'
                : activeTab === 'bitacora'
                  ? 'Bitacora de Jornada'
                  : activeTab === 'solicitud'
                    ? 'Solicitud de Reposicion'
                    : activeTab === 'config'
                      ? 'Configuracion'
                    : 'Resumen Operativo'}
        </h2>
        <p className="text-slate-500 text-sm">Control centralizado y validacion farmacoterapeutica.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(pendingCount > 0 || syncError || queueOverflow) && (
          <span className="text-[10px] font-bold uppercase tracking-wider px-3 py-2 rounded-lg bg-rose-600 text-white">
            Datos sin sincronizar
          </span>
        )}
        <span
          className={`text-[10px] font-bold uppercase tracking-wider px-3 py-2 rounded-lg border ${cloudStatus === 'Sincronizado'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : cloudStatus === 'Sin conexion'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : cloudStatus === 'Carga parcial'
                ? 'border-amber-200 bg-amber-50 text-amber-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
        >
          {cloudStatus}
        </span>
        {pendingCount > 0 && (
          <span className="text-[10px] font-bold uppercase tracking-wider px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
            Pendientes: {pendingCount}
          </span>
        )}
        {pendingCount > 0 && (
          <button
            onClick={flushWriteQueue}
            className="bg-amber-600 text-white px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-amber-700"
          >
            Reintentar
          </button>
        )}
        {queueOverflow && (
          <span className="text-[10px] font-bold uppercase tracking-wider px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700">
            Cola llena (200)
          </span>
        )}
        {writeBlockedByStorage && (
          <span className="text-[10px] font-bold uppercase tracking-wider px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700">
            Escrituras bloqueadas por almacenamiento local
          </span>
        )}
        {syncError && (
          <span className="text-[10px] font-bold uppercase tracking-wider px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700">
            {syncError}
          </span>
        )}
        {syncErrors.length > 0 && (
          <button
            onClick={() => setModalType('sync-log')}
            className="bg-white border border-slate-200 text-slate-700 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
          >
            Ver Log
          </button>
        )}
        {syncErrors.length > 0 && (
          <button
            onClick={() => {
              pendingWritesRef.current = [];
              setPendingCount(0);
              setSyncErrors([]);
              setSyncError('');
              setWriteBlockedByStorage(false);
              localStorage.removeItem('pharmaPendingWrites');
            }}
            className="bg-white border border-slate-200 text-slate-700 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
          >
            Limpiar Cola
          </button>
        )}
        {authUser && (
          <button
            onClick={async () => {
              if (pendingCount > 0) {
                alert('No puede salir con pendientes de sincronizacion. Sincronice o limpie cola primero.');
                return;
              }
              await signOut(auth);
              setTransactions([]);
              setExpedientes([]);
              setBitacora([]);
              setMedications(INITIAL_MEDICATIONS);
              setServices(INITIAL_SERVICES);
              setPharmacists(INITIAL_PHARMACISTS);
              setCondiciones(INITIAL_CONDICIONES);
              setSelectedMedId(INITIAL_MEDICATIONS[0].id);
              setPendingCount(0);
              setSyncErrors([]);
              setWriteBlockedByStorage(false);
              pendingWritesRef.current = [];
              isFlushingRef.current = false;
              if (retryTimeoutRef.current) {
                clearTimeout(retryTimeoutRef.current);
                retryTimeoutRef.current = null;
              }
              setCloudStatus('Sin sesion');
              localStorage.removeItem('pharmaControlData');
              localStorage.removeItem('pharmaPendingWrites');
            }}
            className="bg-white border border-slate-200 text-slate-700 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
          >
            Salir
          </button>
        )}
        <div className="relative">
          <button
            onClick={() => setShowCatalogMenu((prev) => !prev)}
            className="bg-white border border-slate-200 text-slate-700 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
          >
            Catalogos
          </button>
          {showCatalogMenu && (
            <div className="absolute right-0 mt-2 w-64 rounded-lg border border-slate-200 bg-white shadow-lg z-20">
              <div className="px-3 py-2 text-[10px] font-bold uppercase text-slate-400">Servicios</div>
              <button
                onClick={() => {
                  setShowCatalogMenu(false);
                  setIsQuickIngreso(false);
                  setModalType('service-add');
                  setShowModal(true);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Nuevo Servicio
              </button>
              <button
                onClick={() => {
                  setShowCatalogMenu(false);
                  setIsQuickIngreso(false);
                  setModalType('service-manage');
                  setShowModal(true);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Eliminar Servicio
              </button>
              <div className="px-3 py-2 text-[10px] font-bold uppercase text-slate-400 border-t border-slate-100">Farmaceuticos</div>
              <button
                onClick={() => {
                  setShowCatalogMenu(false);
                  setIsQuickIngreso(false);
                  setModalType('pharmacist-add');
                  setShowModal(true);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Nuevo Farmaceutico
              </button>
              <button
                onClick={() => {
                  setShowCatalogMenu(false);
                  setIsQuickIngreso(false);
                  setModalType('pharmacist-manage');
                  setShowModal(true);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Eliminar Farmaceutico
              </button>
              <div className="px-3 py-2 text-[10px] font-bold uppercase text-slate-400 border-t border-slate-100">Condiciones</div>
              <button
                onClick={() => {
                  setShowCatalogMenu(false);
                  setIsQuickIngreso(false);
                  setModalType('condition-add');
                  setShowModal(true);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Nueva Condicion
              </button>
              <button
                onClick={() => {
                  setShowCatalogMenu(false);
                  setIsQuickIngreso(false);
                  setModalType('condition-manage');
                  setShowModal(true);
                }}
                className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Eliminar Condicion
              </button>
            </div>
          )}
        </div>
        <button
          onClick={() => {
            setModalType(activeTab === 'auditoria' ? 'auditoria' : activeTab === 'bitacora' ? 'bitacora' : 'kardex');
            setIsQuickIngreso(false);
            setShowCatalogMenu(false);
            setRxTypeValue('CERRADA');
            setDosisType('UNICA');
            setShowModal(true);
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg font-semibold text-sm flex items-center gap-2 transition-all shadow-sm active:scale-95"
        >
          <PlusCircle size={18} /> Nuevo Registro
        </button>
      </div>
    </header>
  );
}
