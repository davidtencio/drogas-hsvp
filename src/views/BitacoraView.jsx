import { Pagination } from '../components/ui';

export default function BitacoraView({
  bitacora, bitacoraPageData, collectionLoadState, loadMoreCollection, setBitacora, setBitacoraPage,
  sortedBitacora,
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-2 border-b border-slate-100 bg-white">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Mostrando {bitacora.length} registros cargados
        </p>
      </div>
      <table className="w-full text-left text-sm border-collapse">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200">
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Fecha</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Servicio</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Situacion</th>
            <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Responsable</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {bitacoraPageData.items.map((b) => (
            <tr key={b.id} className="hover:bg-slate-50/50">
              <td className="px-6 py-4 text-slate-500 text-center">{b.fecha}</td>
              <td className="px-6 py-4 text-center text-xs font-bold text-slate-700">{b.servicio}</td>
              <td className="px-6 py-4 text-center">
                <p className="font-bold text-slate-800">{b.titulo}</p>
                <p className="text-[10px] text-slate-400">{b.detalle}</p>
              </td>
              <td className="px-6 py-4 text-center text-[10px] font-bold text-slate-400 uppercase">{b.responsable}</td>
            </tr>
          ))}
          {sortedBitacora.length === 0 && (
            <tr>
              <td className="px-6 py-6 text-center text-xs text-slate-400" colSpan={4}>
                Sin registros en la bitacora.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <Pagination
        page={bitacoraPageData.page}
        totalPages={bitacoraPageData.totalPages}
        onPrev={() => setBitacoraPage((prev) => Math.max(prev - 1, 1))}
        onNext={() => setBitacoraPage((prev) => Math.min(prev + 1, bitacoraPageData.totalPages))}
      />
      {collectionLoadState.bitacora.hasMore && (
        <div className="px-6 pb-4">
          <button
            type="button"
            onClick={() => loadMoreCollection('bitacora', setBitacora)}
            disabled={collectionLoadState.bitacora.loading}
            className="w-full bg-white border border-slate-200 text-slate-700 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {collectionLoadState.bitacora.loading ? 'Cargando...' : 'Cargar mas bitacora'}
          </button>
        </div>
      )}
    </div>
  );
}
