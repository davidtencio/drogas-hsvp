import { PlusCircle, Search } from 'lucide-react';
import { Pagination } from '../components/ui';

export default function AuditoriaView({
  auditoriaPageData, auditoriaSearch, collectionLoadState, condiciones, enqueueWrite, expedientes,
  loadMoreCollection, notifyWriteFailed, pharmacists, setAuditoriaPage, setAuditoriaSearch,
  setEditingExpedienteId, setExpedientes, setIsQuickIngreso, setModalType,
  setPendingRepeatExpediente, setRepeatConditionValue, setRepeatPharmacistValue, setShowModal,
  sortedExpedientes,
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center bg-slate-50/50">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="text"
            placeholder="Buscar expedientes..."
            value={auditoriaSearch}
            onChange={(e) => setAuditoriaSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>
      </div>
      <div className="px-6 py-2 border-b border-slate-100 bg-white">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Mostrando {expedientes.length} revisiones cargadas
        </p>
      </div>
      <table className="w-full text-left text-sm border-collapse">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200">
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Fecha</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Servicio</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Receta</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Cedula</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Farmaco / Dosis</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Estado</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Acciones</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Farmaceutico</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {auditoriaPageData.items.map((e) => (
            <tr key={e.id} className="hover:bg-slate-50/50">
              <td className="px-6 py-4 text-slate-500 text-center">{e.fecha}</td>
              <td className="px-6 py-4 text-center text-xs font-bold text-slate-700">{e.servicio}</td>
              <td className="px-6 py-4 font-mono text-xs text-blue-600 text-center">{e.receta || '---'}</td>
              <td className="px-6 py-4 font-mono font-bold text-slate-700 text-center">{e.cedula}</td>
              <td className="px-6 py-4 text-center">
                <p className="font-mono font-bold text-slate-800">{e.medicamento}</p>
                <p className="text-[10px] text-slate-400">{e.dosis}</p>
              </td>
              <td className="px-6 py-4 text-center">
                <span
                  className={`px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider ${e.condicion === 'VALIDACION' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-rose-50 text-rose-700 border border-rose-100'
                    }`}
                >
                  {e.condicion}
                </span>
              </td>
              <td className="px-6 py-4">
                <div className="flex gap-2 justify-center items-center min-w-[170px] mx-auto">
                  <button
                    onClick={() => {
                      setEditingExpedienteId(e.id);
                      setModalType('auditoria-edit');
                      setIsQuickIngreso(false);
                      setShowModal(true);
                    }}
                    className="bg-white border border-slate-200 text-slate-700 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingRepeatExpediente(e);
                      setRepeatConditionValue(e.condicion || condiciones[0] || '');
                      setRepeatPharmacistValue(e.farmaceutico || pharmacists[0] || '');
                      setModalType('auditoria-repeat');
                      setShowModal(true);
                    }}
                    className="bg-blue-600 text-white px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-blue-700"
                    title="Repetir revision"
                  >
                    Repetir
                  </button>
                  {e.dosis && e.dosis.toString().startsWith('INFUSION') && (
                    <button
                      onClick={() => {
                        setEditingExpedienteId(e.id);
                        setModalType('auditoria-rate-change');
                        setShowModal(true);
                      }}
                      className="bg-blue-600 text-white px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-blue-700 flex items-center justify-center"
                      title="Registrar Cambio de Velocidad"
                    >
                      <PlusCircle size={14} />
                    </button>
                  )}
                  {!(e.dosis && e.dosis.toString().startsWith('INFUSION')) && (
                    <span
                      aria-hidden="true"
                      className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border border-transparent invisible flex items-center justify-center"
                    >
                      <PlusCircle size={14} />
                    </span>
                  )}
                  <button
                    onClick={() => {
                      const confirmDelete = window.confirm(
                        `Eliminar expediente de ${e.cedula} (${e.medicamento}) - Receta ${e.receta || '---'}?`,
                      );
                      if (!confirmDelete) return;
                      const okDel = enqueueWrite({ type: 'delete', collection: 'expedientes', id: e.id });
                      if (!okDel) {
                        notifyWriteFailed('la eliminacion del expediente');
                        return;
                      }
                      setExpedientes(expedientes.filter((exp) => exp.id !== e.id));
                    }}
                    className="bg-rose-600 text-white px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-rose-700"
                  >
                    Eliminar
                  </button>
                </div>
              </td>
              <td className="px-6 py-4 text-center text-[10px] font-bold text-slate-400 uppercase">{e.farmaceutico}</td>
            </tr>
          ))}
          {sortedExpedientes.length === 0 && (
            <tr>
              <td className="px-6 py-6 text-center text-xs text-slate-400" colSpan={8}>
                Sin registros en auditoria.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <Pagination
        page={auditoriaPageData.page}
        totalPages={auditoriaPageData.totalPages}
        onPrev={() => setAuditoriaPage((prev) => Math.max(prev - 1, 1))}
        onNext={() => setAuditoriaPage((prev) => Math.min(prev + 1, auditoriaPageData.totalPages))}
      />
      {collectionLoadState.expedientes.hasMore && (
        <div className="px-6 pb-4">
          <button
            type="button"
            onClick={() => loadMoreCollection('expedientes', setExpedientes)}
            disabled={collectionLoadState.expedientes.loading}
            className="w-full bg-white border border-slate-200 text-slate-700 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {collectionLoadState.expedientes.loading ? 'Cargando...' : 'Cargar mas revisiones'}
          </button>
        </div>
      )}
    </div>
  );
}
