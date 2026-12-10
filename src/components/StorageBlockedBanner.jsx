

export default function StorageBlockedBanner({
  flushWriteQueue, logSyncEvent, setSyncError, setWriteBlockedByStorage,
}) {
  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-rose-600 text-white px-4 py-3 shadow-lg border-b-2 border-rose-800">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <div className="flex-1">
          <p className="text-sm font-bold uppercase tracking-wider">
            ESCRITURAS BLOQUEADAS - Almacenamiento local sin espacio
          </p>
          <p className="text-xs mt-0.5 opacity-90">
            Los nuevos rebajos/ingresos NO se estan guardando. Sincronice pendientes o libere espacio antes de continuar.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (typeof flushWriteQueue === 'function') flushWriteQueue();
            }}
            className="bg-white text-rose-700 px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider hover:bg-rose-50"
          >
            Reintentar Sincronizacion
          </button>
          <button
            type="button"
            onClick={() => {
              try { localStorage.removeItem('pharmaControlData'); } catch { /* noop */ }
              setWriteBlockedByStorage(false);
              setSyncError('');
              logSyncEvent('manual_unblock', 'Cache local purgado por usuario.');
            }}
            className="bg-rose-900 text-white px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider hover:bg-rose-950"
          >
            Liberar Cache Local
          </button>
        </div>
      </div>
    </div>
  );
}
