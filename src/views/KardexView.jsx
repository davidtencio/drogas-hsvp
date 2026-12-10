import { doc, setDoc } from 'firebase/firestore';
import { ArrowDownLeft, ArrowUpRight, Bell, FileText, Filter, Lock } from 'lucide-react';
import { Pagination } from '../components/ui';
import { CLOSURE_LOCK_HINT } from '../constants';
import { db } from '../firebase';
import { isClosure24h } from '../utils/inventory';
import { formatLotExpirationDate, formatLotTooltip, groupLotAllocations } from '../utils/lots';

export default function KardexView({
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
  setTransactions, showHistoric, sortedMedications, thirdShiftDispensedById, totalReponerByCierreId,
  toUpper, transactions,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-blue-50 p-2 rounded-lg text-blue-600">
            <Filter size={18} />
          </div>
          <select
            value={selectedMedId}
            onChange={(e) => setSelectedMedId(e.target.value)}
            className="bg-transparent border-0 font-bold text-slate-800 focus:ring-0 text-sm cursor-pointer"
          >
            {sortedMedications.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 px-4 max-w-md">
          <input
            ref={kardexSearchRef}
            value={kardexSearch}
            onChange={(e) => setKardexSearch(e.target.value)}
            placeholder="Buscar receta, servicio, farmaceutico..."
            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 focus:ring-2 focus:ring-blue-600 outline-none"
          />
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div className="flex gap-2">
            <button
              onClick={async () => {
                const hasKey = await requestSecurityKey();
                if (!hasKey) return;
                setModalType('med-add');
                setIsQuickIngreso(false);
                setShowModal(true);
              }}
              className="bg-slate-900 text-white px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-slate-800"
            >
              Nuevo Medicamento
            </button>
            <button
              onClick={() => {
                setIsQuickIngreso(true);
                setModalType('kardex');
                setShowCatalogMenu(false);
                setShowModal(true);
              }}
              className="bg-emerald-600 text-white px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-emerald-700"
            >
              Ingreso Medicamento
            </button>
            <button
              onClick={async () => {
                if (pendingCount > 0) {
                  alert('No puede realizar cierre con pendientes de sincronizacion.');
                  return;
                }
                const fullyLoaded = await ensureMedFullyLoadedForCierre();
                if (!fullyLoaded) return;
                setModalType('cierre');
                setCierreTurnoValue('SEGUNDO TURNO');
                setShowCatalogMenu(false);
                setShowModal(true);
              }}
              className="bg-amber-500 text-white px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-amber-600"
            >
              Cierre Inventario
            </button>
            <button
              onClick={() => {
                setModalType('reintegro');
                setShowCatalogMenu(false);
                setShowModal(true);
              }}
              className="bg-indigo-600 text-white px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-700"
            >
              Reintegro
            </button>
            <button
              onClick={() => {
                setEditingMedId(selectedMedId);
                setModalType('med-edit');
                setIsQuickIngreso(false);
                setShowModal(true);
              }}
              className="bg-white border border-slate-200 text-slate-700 px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
            >
              Editar
            </button>
            <button
              onClick={async () => {
                const hasKey = await requestSecurityKey();
                if (!hasKey) return;
                // Archivar en lugar de borrar: el historial de una sustancia controlada
                // (y en especial el congelado por CIERRE 24 HORAS) es inmutable. Borrar
                // solo el medicamento dejaba sus movimientos en Firestore y la carga
                // inicial lo "recuperaba" a partir de ellos al refrescar.
                const med = medications.find((m) => m.id === selectedMedId);
                if (!med) return;
                const stock = Number(currentInventory.find((m) => m.id === selectedMedId)?.stock) || 0;
                if (stock !== 0) {
                  alert(
                    `No se puede archivar ${med.name}.\n\n` +
                    `Su saldo actual es ${stock}. Lleve el saldo a 0 antes de archivarlo para no ocultar existencias.`,
                  );
                  return;
                }
                const confirmArchive = window.confirm(
                  `Archivar ${med.name}?\n\nDejara de aparecer en Dashboard, Kardex, cierres y reportes. ` +
                  'Su historial se conserva y puede reactivarse desde Configuracion.',
                );
                if (!confirmArchive) return;
                const updated = medications.map((m) =>
                  m.id === selectedMedId ? { ...m, archived: true, archivedAt: Date.now() } : m,
                );
                const nextSelected = sortedMedications.find((m) => m.id !== selectedMedId)?.id || '';
                setMedications(updated);
                setSelectedMedId(nextSelected);
                // Escritura directa: la sincronizacion automatica del documento raiz se
                // omite mientras haya pendientes en cola, y el archivado no debe perderse.
                try {
                  await setDoc(doc(db, dataDocPath), { medications: updated, selectedMedId: nextSelected }, { merge: true });
                } catch (error) {
                  console.error(error);
                  alert('No se pudo guardar el archivado en la nube. Revise la conexion e intente de nuevo.');
                }
              }}
              className="bg-rose-600 text-white px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-rose-700"
            >
              Archivar
            </button>
          </div>
          <div className="text-right">
            <p className="text-slate-400 font-bold uppercase text-[9px]">Saldo Actual</p>
            <p className="font-bold text-blue-600 text-lg">{currentInventory.find((m) => m.id === selectedMedId)?.stock}</p>
            {medLoadStatus[selectedMedId] === 'loading' && (
              <p className="text-[8px] font-bold uppercase tracking-wider text-amber-600">Cargando historial...</p>
            )}
            {medLoadStatus[selectedMedId] === 'complete' && (
              <p className="text-[8px] font-bold uppercase tracking-wider text-emerald-600">Historial completo</p>
            )}
            {medLoadStatus[selectedMedId] === 'error' && (
              <button
                type="button"
                onClick={() => loadAllForMed(selectedMedId)}
                className="text-[8px] font-bold uppercase tracking-wider text-rose-600 underline hover:text-rose-700"
                title="No se pudo cargar el historial completo. Click para reintentar."
              >
                Historial parcial - Reintentar
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Fecha</th>
              <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Movimiento</th>
              <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Saldo</th>
              <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Servicio / Cama</th>
              <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Tipo de Receta</th>
              <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Receta</th>
              <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Acciones</th>
              <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Farmaceutico</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {recentPage.items.map((t) => (
              <tr
                key={t.id}
                className={`hover:bg-slate-50/50 ${getKardexRowClass(t)}`}
              >
                <td className="px-6 py-4 text-slate-500 text-center">{t.date}</td>
                <td className="px-6 py-4 text-center">
                  {t.isCierre ? (
                    <span className="font-bold uppercase text-amber-700">
                      {isClosure24h(t) ? 'CIERRE' : 'INVENTARIO'}
                    </span>
                  ) : (
                    <div className="flex flex-col items-center gap-1">
                      <span
                        className={`font-bold inline-flex items-center gap-1 ${t.type === 'IN' ? 'text-emerald-600' : 'text-rose-600'}`}
                        title={t.type === 'OUT' ? formatLotTooltip(t) : undefined}
                        aria-label={t.type === 'OUT' ? `${t.amount} unidades. ${formatLotTooltip(t)}` : undefined}
                      >
                        {t.type === 'IN' ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                        {t.amount}
                      </span>
                      {t.type === 'IN' && t.lotNumber && (
                        <span className="text-[9px] font-bold text-slate-500 uppercase">
                          Lote {t.lotNumber} · Exp. {formatLotExpirationDate(t.expirationDate)}
                        </span>
                      )}
                      {t.type === 'OUT' && Array.isArray(t.lotAllocations) && t.lotAllocations.length > 0 && (
                        <span className="cursor-help text-[9px] font-bold uppercase text-blue-600" title={formatLotTooltip(t)}>
                          {groupLotAllocations(t).length} lote(s) · ver detalle
                        </span>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-6 py-4 text-center">
                  <span className="inline-flex items-center justify-center min-w-[72px] px-2 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700">
                    {kardexBalanceById[t.id] ?? 0}
                  </span>
                </td>
                <td className="px-6 py-4 font-medium text-slate-700 text-center">
                  {t.isCierre ? (
                    <span className="font-bold text-slate-700">{(() => {
                      const v = toUpper(t.cierreTurno);
                      if (v === 'PRIMER' || v === 'PRIMER TURNO') return 'PRIMER TURNO';
                      if (v === 'SEGUNDO' || v === 'SEGUNDO TURNO') return 'SEGUNDO TURNO';
                      if (v === 'TERCERO' || v === 'TERCER TURNO') return 'TERCER TURNO';
                      return t.cierreTurno;
                    })()}</span>
                  ) : (
                    <>
                      {t.service} {t.cama && <span className="text-slate-400 font-normal">/ {t.cama}</span>}
                    </>
                  )}
                </td>
                <td className="px-6 py-4 text-center">
                  {t.isCierre ? (
                    isClosure24h(t) ? (
                      <span className="text-xs font-bold uppercase text-slate-600">Total Reponer: {totalReponerByCierreId[t.id] ?? 0}</span>
                    ) : (
                      <span className="text-xs font-bold uppercase text-slate-600" title={getThirdShiftDispensedHint(t)}>
                        Total Medicamento: {t.totalMedicamento}
                        {thirdShiftDispensedById[t.id] !== undefined && (
                          <>{' '}<span className="font-bold text-[#2563EB] whitespace-nowrap">({thirdShiftDispensedById[t.id]})</span></>
                        )}
                      </span>
                    )
                  ) : t.rxType === 'ABIERTA' && t.rxQuantity > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPendingOpenRxTransaction(t);
                        setOpenRxPharmacistValue(pharmacists[0] || t.pharmacist || '');
                        setOpenRxAmountValue(String(getCurrentOpenRxAmount(transactions, t)));
                        setModalType('open-rx-use');
                        setShowModal(true);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setPendingOpenRxAdjustTransaction(t);
                        setOpenRxAdjustValue(String(t.rxUsed || 0));
                        setOpenRxAdjustPharmacistValue(pharmacists[0] || t.pharmacist || '');
                        setModalType('open-rx-adjust');
                        setShowModal(true);
                      }}
                      className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      title="Click: registrar rebajo | Click derecho: ajustar X de Y"
                    >
                      <span className="inline-flex items-center gap-1">
                        {t.rxAdjusted && <span className="text-rose-600 text-[10px]" title={`Ajustado por ${t.rxAdjustedBy || 'N/A'}: ${t.rxAdjustedFrom ?? 0} -> ${t.rxUsed ?? 0} (${t.rxAdjustedAt || 'sin fecha'})`}>▲</span>}
                        {rxProgressById[t.id] ?? getRxProgress(t)}
                      </span>
                    </button>
                  ) : (
                    <span className="text-xs font-bold uppercase text-slate-500">{t.rxType === 'ABIERTA' ? 'Abierta' : 'Cerrada'}</span>
                  )}
                </td>
                <td className="px-6 py-4 font-mono text-xs text-blue-600 text-center">
                  <div className="flex flex-col items-center">
                    <span className="inline-flex items-center gap-1">
                      {t.isCierre ? `RECETAS: ${t.totalRecetas}` : t.prescription || '---'}
                      {!t.isCierre && t.observacion && (
                        <button
                          type="button"
                          onClick={() => setObservationView(t)}
                          title={t.observacion}
                          aria-label="Ver observacion"
                          className="text-amber-500 hover:text-amber-600"
                        >
                          <FileText size={13} />
                        </button>
                      )}
                    </span>
                    {!t.isCierre && t.dosis && (
                      <span className="text-[10px] text-slate-400 font-bold uppercase mt-1">{t.dosis}</span>
                    )}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex gap-2 justify-center items-center min-w-[150px] mx-auto">
                    {!t.isCierre && !isLockedTransaction(t) && (
                      <button
                        onClick={() => {
                          setEditingTransactionId(t.id);
                          setModalType('kardex-edit');
                          setRxTypeValue(t.rxType || 'CERRADA');
                          setIsQuickIngreso(t.type === 'IN');
                          setShowModal(true);
                        }}
                        className="bg-white border border-slate-200 text-slate-700 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
                      >
                        Editar
                      </button>
                    )}
                    {t.isCierre && !isLockedTransaction(t) && (
                      <span
                        aria-hidden="true"
                        className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border border-transparent invisible"
                      >
                        Editar
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTransactionId(t.id);
                        setCrossCheckPharmacistValue(t.crossCheckPharmacist || pharmacists[0] || '');
                        setModalType('cross-check');
                        setShowModal(true);
                      }}
                      className={`p-1 rounded-md border ${
                        t.crossCheckPharmacist
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                          : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                      title={t.crossCheckPharmacist ? `Validado por ${t.crossCheckPharmacist}` : 'Control cruzado de saldo'}
                      aria-label="Control cruzado"
                    >
                      <Bell size={14} />
                    </button>
                    {isLockedTransaction(t) ? (
                      <span
                        className="flex items-center gap-1 bg-slate-100 border border-slate-300 text-slate-500 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider"
                        title={CLOSURE_LOCK_HINT}
                      >
                        <Lock size={12} /> Cerrado
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          requestStyledConfirm(`Eliminar movimiento: ${getTransactionLabel(t)}?`).then((confirmDelete) => {
                            if (!confirmDelete) return;
                            const okDel = enqueueWrite({ type: 'delete', collection: 'transactions', id: t.id });
                            if (!okDel) {
                              notifyWriteFailed('la eliminacion');
                              return;
                            }
                            setTransactions((previous) => previous.filter((tx) => tx.id !== t.id));
                          });
                        }}
                        className="bg-rose-600 text-white px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-rose-700"
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                </td>
                <td className="px-6 py-4 text-center text-[10px] font-bold text-slate-400 uppercase">
                  <div className="flex flex-col items-center gap-1">
                    <span>{t.pharmacist}</span>
                    <span className={`text-[9px] ${pendingWriteKeySet.has(`transactions:${String(t.id)}`) ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {pendingWriteKeySet.has(`transactions:${String(t.id)}`) ? 'PENDIENTE' : 'SYNC'}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
            {recentTransactions.length === 0 && (
              <tr>
                <td className="px-6 py-6 text-center text-xs text-slate-400" colSpan={8}>
                  Sin rebajos en la ultima semana.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <Pagination
          page={recentPage.page}
          totalPages={recentPage.totalPages}
          onPrev={() => setKardexRecentPage((prev) => Math.max(prev - 1, 1))}
          onNext={() => setKardexRecentPage((prev) => Math.min(prev + 1, recentPage.totalPages))}
        />
        {collectionLoadState.transactions.hasMore && (
          <div className="px-6 pb-4">
            <button
              type="button"
              onClick={() => loadMoreCollection('transactions', setTransactions)}
              disabled={collectionLoadState.transactions.loading}
              className="w-full bg-white border border-slate-200 text-slate-700 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {collectionLoadState.transactions.loading ? 'Cargando...' : 'Cargar mas movimientos'}
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <h3 className="font-bold text-slate-700 text-sm">Historico (anteriores a 7 dias)</h3>
          <button
            type="button"
            onClick={() => setShowHistoric((prev) => !prev)}
            className="text-xs font-bold text-blue-600 uppercase tracking-wider"
          >
            {showHistoric ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>
        <div className="px-6 py-2 border-b border-slate-100 bg-white">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Mostrando {transactions.length} movimientos cargados
          </p>
        </div>
        {showHistoric && (
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Fecha</th>
                <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Movimiento</th>
                <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Saldo</th>
                <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Servicio / Cama</th>
                <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Tipo de Receta</th>
                <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Receta</th>
                <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Acciones</th>
                <th className="px-6 py-3 font-bold text-slate-500 text-[10px] uppercase text-center">Farmaceutico</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {historicPage.items.map((t) => (
                <tr key={t.id} className={`hover:bg-slate-50/50 ${getKardexRowClass(t)}`}>
                  <td className="px-6 py-4 text-slate-500 text-center">{t.date}</td>
                  <td className="px-6 py-4 text-center">
                    {t.isCierre ? (
                      <span className="font-bold uppercase text-amber-700">
                        {isClosure24h(t) ? 'CIERRE' : 'INVENTARIO'}
                      </span>
                    ) : (
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={`font-bold inline-flex items-center gap-1 ${t.type === 'IN' ? 'text-emerald-600' : 'text-rose-600'}`}
                          title={t.type === 'OUT' ? formatLotTooltip(t) : undefined}
                          aria-label={t.type === 'OUT' ? `${t.amount} unidades. ${formatLotTooltip(t)}` : undefined}
                        >
                          {t.type === 'IN' ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                          {t.amount}
                        </span>
                        {t.type === 'IN' && t.lotNumber && (
                          <span className="text-[9px] font-bold text-slate-500 uppercase">
                            Lote {t.lotNumber} · Exp. {formatLotExpirationDate(t.expirationDate)}
                          </span>
                        )}
                        {t.type === 'OUT' && Array.isArray(t.lotAllocations) && t.lotAllocations.length > 0 && (
                          <span className="cursor-help text-[9px] font-bold uppercase text-blue-600" title={formatLotTooltip(t)}>
                            {groupLotAllocations(t).length} lote(s) · ver detalle
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className="inline-flex items-center justify-center min-w-[72px] px-2 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700">
                      {kardexBalanceById[t.id] ?? 0}
                    </span>
                  </td>
                  <td className="px-6 py-4 font-medium text-slate-700 text-center">
                    {t.isCierre ? (
                      <span className="font-bold text-slate-700">{(() => {
                        const v = toUpper(t.cierreTurno);
                        if (v === 'PRIMER' || v === 'PRIMER TURNO') return 'PRIMER TURNO';
                        if (v === 'SEGUNDO' || v === 'SEGUNDO TURNO') return 'SEGUNDO TURNO';
                        if (v === 'TERCERO' || v === 'TERCER TURNO') return 'TERCER TURNO';
                        return t.cierreTurno;
                      })()}</span>
                    ) : (
                      <>
                        {t.service} {t.cama && <span className="text-slate-400 font-normal">/ {t.cama}</span>}
                      </>
                    )}
                  </td>
                  <td className="px-6 py-4 text-center">
                    {t.isCierre ? (
                      isClosure24h(t) ? (
                        <span className="text-xs font-bold uppercase text-slate-600">Total Reponer: {totalReponerByCierreId[t.id] ?? 0}</span>
                      ) : (
                        <span className="text-xs font-bold uppercase text-slate-600" title={getThirdShiftDispensedHint(t)}>
                          Total Medicamento: {t.totalMedicamento}
                          {thirdShiftDispensedById[t.id] !== undefined && (
                            <>{' '}<span className="font-bold text-[#2563EB] whitespace-nowrap">({thirdShiftDispensedById[t.id]})</span></>
                          )}
                        </span>
                      )
                    ) : t.rxType === 'ABIERTA' && t.rxQuantity > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingOpenRxTransaction(t);
                          setOpenRxPharmacistValue(pharmacists[0] || t.pharmacist || '');
                          setOpenRxAmountValue(String(getCurrentOpenRxAmount(transactions, t)));
                          setModalType('open-rx-use');
                          setShowModal(true);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setPendingOpenRxAdjustTransaction(t);
                          setOpenRxAdjustValue(String(t.rxUsed || 0));
                          setOpenRxAdjustPharmacistValue(pharmacists[0] || t.pharmacist || '');
                          setModalType('open-rx-adjust');
                          setShowModal(true);
                        }}
                        className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        title="Click: registrar rebajo | Click derecho: ajustar X de Y"
                      >
                        <span className="inline-flex items-center gap-1">
                          {t.rxAdjusted && <span className="text-rose-600 text-[10px]" title={`Ajustado por ${t.rxAdjustedBy || 'N/A'}: ${t.rxAdjustedFrom ?? 0} -> ${t.rxUsed ?? 0} (${t.rxAdjustedAt || 'sin fecha'})`}>▲</span>}
                          {rxProgressById[t.id] ?? getRxProgress(t)}
                        </span>
                      </button>
                    ) : (
                      <span className="text-xs font-bold uppercase text-slate-500">{t.rxType === 'ABIERTA' ? 'Abierta' : 'Cerrada'}</span>
                    )}
                  </td>
                  <td className="px-6 py-4 font-mono text-xs text-blue-600 text-center">
                    <span className="inline-flex items-center gap-1">
                      {t.isCierre ? `RECETAS: ${t.totalRecetas}` : t.prescription || '---'}
                      {!t.isCierre && t.observacion && (
                        <button
                          type="button"
                          onClick={() => setObservationView(t)}
                          title={t.observacion}
                          aria-label="Ver observacion"
                          className="text-amber-500 hover:text-amber-600"
                        >
                          <FileText size={13} />
                        </button>
                      )}
                    </span>
                  </td>
                <td className="px-6 py-4">
                    <div className="flex gap-2 justify-center items-center min-w-[150px] mx-auto">
                      {!t.isCierre && !isLockedTransaction(t) && (
                        <button
                          onClick={() => {
                            setEditingTransactionId(t.id);
                            setModalType('kardex-edit');
                            setRxTypeValue(t.rxType || 'CERRADA');
                            setIsQuickIngreso(t.type === 'IN');
                            setShowModal(true);
                          }}
                          className="bg-white border border-slate-200 text-slate-700 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
                        >
                          Editar
                        </button>
                      )}
                      {t.isCierre && !isLockedTransaction(t) && (
                        <span
                          aria-hidden="true"
                          className="px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border border-transparent invisible"
                        >
                          Editar
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTransactionId(t.id);
                          setCrossCheckPharmacistValue(t.crossCheckPharmacist || pharmacists[0] || '');
                          setModalType('cross-check');
                          setShowModal(true);
                        }}
                        className={`p-1 rounded-md border ${
                          t.crossCheckPharmacist
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                            : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                        title={t.crossCheckPharmacist ? `Validado por ${t.crossCheckPharmacist}` : 'Control cruzado de saldo'}
                        aria-label="Control cruzado"
                      >
                        <Bell size={14} />
                      </button>
                      {isLockedTransaction(t) ? (
                        <span
                          className="flex items-center gap-1 bg-slate-100 border border-slate-300 text-slate-500 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider"
                          title={CLOSURE_LOCK_HINT}
                        >
                          <Lock size={12} /> Cerrado
                        </span>
                      ) : (
                        <button
                          onClick={() => {
                            requestStyledConfirm(`Eliminar movimiento: ${getTransactionLabel(t)}?`).then((confirmDelete) => {
                              if (!confirmDelete) return;
                              const okDel = enqueueWrite({ type: 'delete', collection: 'transactions', id: t.id });
                              if (!okDel) {
                                notifyWriteFailed('la eliminacion');
                                return;
                              }
                              setTransactions((previous) => previous.filter((tx) => tx.id !== t.id));
                            });
                          }}
                          className="bg-rose-600 text-white px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-rose-700"
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-center text-[10px] font-bold text-slate-400 uppercase">
                    <div className="flex flex-col items-center gap-1">
                      <span>{t.pharmacist}</span>
                      <span className={`text-[9px] ${pendingWriteKeySet.has(`transactions:${String(t.id)}`) ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {pendingWriteKeySet.has(`transactions:${String(t.id)}`) ? 'PENDIENTE' : 'SYNC'}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
              {historicTransactions.length === 0 && (
                <tr>
                  <td className="px-6 py-6 text-center text-xs text-slate-400" colSpan={8}>
                    Sin historico anterior.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
        {showHistoric && (
          <Pagination
            page={historicPage.page}
            totalPages={historicPage.totalPages}
            onPrev={() => setKardexHistoricPage((prev) => Math.max(prev - 1, 1))}
            onNext={() => setKardexHistoricPage((prev) => Math.min(prev + 1, historicPage.totalPages))}
          />
        )}
      </div>
    </div>
  );
}
