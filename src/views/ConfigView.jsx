import { doc, setDoc } from 'firebase/firestore';
import { FileText } from 'lucide-react';
import { InputLabel, SelectLabel } from '../components/ui';
import { AUTO_MED_NAME_PATTERN, forceUppercaseInput } from '../constants';
import { db } from '../firebase';
import {
  condenseLotsByIdentity, formatLotExpirationDate, getDaysUntilExpiration, getExpiredLotKey,
} from '../utils/lots';

export default function ConfigView({
  adjustBalanceValue, adjustCorrectionExpirationDate, adjustCorrectionLotNumber,
  adjustCorrectionSourceId, adjustLotContext, adjustLotLoading, adjustLotMode, adjustLotRows,
  adjustLotSaving, adjustMedId, adjustPharmacist, adjustRecountTotal, applyExpiredDisposal,
  applyLotCorrection, applyLotRecount, applyManualBalanceAdjustment, backupInProgress,
  configMedicationRows, configMedNameDraft, configMedSearch, dataDocPath, disposalLotKeys,
  disposalNote, disposalPharmacist, disposalSaving, downloadDatabaseBackup,
  downloadFentanylNotebookMarkdown, downloadManualMarkdown, editingConfigMedId, generateLotStockPDF,
  loadAdjustLotContext, loadLotExplorer, lotExplorerLoading, lotExplorerMedId, lotExplorerResult,
  lotExplorerShowDepleted, lotInitializationByMedId, lotIntegrityAuditByMedId,
  lotIntegrityVerifying, lotReportGenerating, maxRecordsDraft, medications, openLotInitialization,
  pendingCount, pharmacists, recordsUsage, releaseGateChecks, resetAdjustLotState, restoreAuditLog,
  restoreDatabaseBackup, restoreInputRef, saveConfigMedicationName, saveMaxRecordsLimit,
  setAdjustBalanceValue, setAdjustCorrectionExpirationDate, setAdjustCorrectionLotNumber,
  setAdjustCorrectionSourceId, setAdjustLotMode, setAdjustLotRows, setAdjustMedId,
  setAdjustPharmacist, setConfigMedNameDraft, setConfigMedSearch, setDisposalLotKeys,
  setDisposalNote, setDisposalPharmacist, setEditingConfigMedId, setLotExplorerMedId,
  setLotExplorerResult, setLotExplorerShowDepleted, setMaxRecordsDraft, setMedications,
  sortedMedications, startConfigMedicationEdit, verifyAllLotIntegrity, verifyLotIntegrity,
}) {
  return (
    <div className="space-y-4">
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-bold text-slate-800 text-sm">Configuracion de Medicamentos</h3>
        <p className="text-xs text-slate-500 mt-1">
          Renombre los medicamentos para corregir etiquetas y mostrar el nombre real en todo el sistema.
        </p>
        <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500">Uso de Registros</p>
              <p className="text-sm font-bold text-slate-800">
                {recordsUsage.used.toLocaleString('es-CR')} / {recordsUsage.limit.toLocaleString('es-CR')} ({recordsUsage.pct}%)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="1000"
                step="1000"
                value={maxRecordsDraft}
                onChange={(e) => setMaxRecordsDraft(e.target.value)}
                className="w-36 bg-white border border-slate-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-600 outline-none font-medium"
              />
              <button
                type="button"
                onClick={saveMaxRecordsLimit}
                className="bg-slate-900 text-white px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-800"
              >
                Actualizar Limite
              </button>
            </div>
          </div>
          <div className="mt-3 h-3 w-full bg-slate-200 rounded-full overflow-hidden">
            <div
              style={{ width: `${recordsUsage.pct}%` }}
              className={`h-full ${recordsUsage.pct >= 90 ? 'bg-rose-600' : recordsUsage.pct >= 70 ? 'bg-amber-500' : 'bg-emerald-600'}`}
            />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadDatabaseBackup}
            disabled={backupInProgress || pendingCount > 0}
            className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {backupInProgress ? 'Generando respaldo...' : 'Descargar Base JSON'}
          </button>
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="bg-blue-600 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-blue-700"
          >
            Cargar y Restaurar JSON
          </button>
          <button
            type="button"
            onClick={downloadManualMarkdown}
            className="bg-violet-600 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-violet-700"
          >
            Descargar Manual (Markdown)
          </button>
          <button
            type="button"
            onClick={downloadFentanylNotebookMarkdown}
            className="bg-fuchsia-700 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-fuchsia-800"
          >
            Informe Fentanilo (NotebookLM)
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => restoreDatabaseBackup(e.target.files?.[0])}
          />
        </div>
        <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
          <p className="text-[10px] font-bold uppercase text-slate-500">Auditoria de Restauraciones (ultimas 20)</p>
          <div className="mt-2 space-y-2 max-h-40 overflow-y-auto">
            {restoreAuditLog.map((r, idx) => (
              <div key={`${r.at}-${idx}`} className="text-[10px] text-slate-700 border border-slate-200 bg-white rounded-md px-2 py-1">
                [{r.at}] {r.fileName} v{r.backupVersion} - TX:{r.summary?.transactions ?? 0} EXP:{r.summary?.expedientes ?? 0}
              </div>
            ))}
            {restoreAuditLog.length === 0 && <p className="text-[10px] text-slate-400">Sin restauraciones registradas en esta sesion.</p>}
          </div>
        </div>
        <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500">Inicializacion unica de lotes</p>
              <p className="text-xs text-slate-500 mt-1">Distribuya el saldo actual de cada medicamento antes de activar descargas FEFO.</p>
            </div>
            <span className="text-[10px] font-bold text-slate-600">
              {sortedMedications.filter((med) => lotInitializationByMedId[med.id]?.completed).length} / {sortedMedications.length}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
            {sortedMedications.map((med) => {
              const state = lotInitializationByMedId[med.id];
              const integrity = lotIntegrityAuditByMedId[med.id];
              return (
                <div key={med.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-700 truncate">{med.name}</p>
                    <p className="text-[10px] text-slate-500">
                      {state?.completed ? `Saldo conciliado: ${state.targetStock}` : 'El saldo se verificara al abrir'}
                    </p>
                  </div>
                  {state?.completed ? (
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[9px] font-bold uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                        Inicializado · {state.lotCount} lote(s)
                      </span>
                      <button
                        type="button"
                        onClick={() => verifyLotIntegrity(med.id)}
                        disabled={lotIntegrityVerifying || pendingCount > 0}
                        className={`text-[9px] font-bold uppercase rounded border px-2 py-1 disabled:opacity-50 ${
                          integrity?.match
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : integrity
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : 'border-blue-200 bg-blue-50 text-blue-700'
                        }`}
                      >
                        {integrity?.match ? `Integridad OK · ${integrity.lotStock}` : integrity ? 'Descuadrado' : 'Verificar integridad'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openLotInitialization(med.id)}
                      disabled={pendingCount > 0}
                      className="text-[9px] font-bold uppercase text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded px-2 py-1"
                    >
                      Inicializar
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={verifyAllLotIntegrity}
            disabled={lotIntegrityVerifying || pendingCount > 0}
            className="mt-3 w-full rounded-lg border border-blue-200 bg-blue-50 py-2 text-[10px] font-bold uppercase text-blue-700 disabled:opacity-50"
          >
            {lotIntegrityVerifying ? 'Verificando...' : 'Verificar integridad de todos los inicializados'}
          </button>
        </div>
        <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase text-slate-500">Gate de Release (Fase 5)</p>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md border ${
                releaseGateChecks.approved
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {releaseGateChecks.approved ? 'Aprobado' : 'Bloqueado'}
            </span>
          </div>
          <div className="mt-2 space-y-2">
            {releaseGateChecks.checks.map((check) => (
              <div key={check.key} className="rounded-md border border-slate-200 bg-white px-2 py-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-slate-700">{check.label}</span>
                  <span className={`text-[10px] font-bold ${check.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {check.ok ? 'OK' : 'FALLA'}
                  </span>
                </div>
                {!check.ok &&
                  (check.details || []).map((line) => (
                    <p key={line} className="text-[10px] text-rose-700 mt-1 leading-snug">
                      {line}
                    </p>
                  ))}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4">
          <InputLabel
            label="Buscar por nombre o id"
            name="configMedSearch"
            value={configMedSearch}
            onChange={(e) => setConfigMedSearch(e.target.value)}
          />
        </div>
      </div>
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">Lotes y Expiraciones Disponibles</h3>
            <p className="text-xs text-slate-500 mt-1">
              Consulta de solo lectura. Muestra el detalle por lote en orden FEFO con el historial completo del medicamento.
            </p>
          </div>
          <button
            type="button"
            onClick={generateLotStockPDF}
            disabled={lotReportGenerating}
            title="Existencias por lote de los medicamentos inicializados, en PDF"
            className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-2 transition-all shadow-sm h-10 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileText size={16} /> {lotReportGenerating ? 'Generando...' : 'Reporte PDF'}
          </button>
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-2">
            <SelectLabel
              label="Medicamento"
              name="lotExplorerMedId"
              options={sortedMedications.map((m) => ({ value: m.id, label: m.name }))}
              isObject
              value={lotExplorerMedId}
              onChange={(e) => {
                setLotExplorerMedId(e.target.value);
                setLotExplorerResult(null);
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => loadLotExplorer(lotExplorerMedId)}
            disabled={lotExplorerLoading}
            className="bg-blue-600 text-white px-4 py-3 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {lotExplorerLoading ? 'Consultando...' : 'Consultar Lotes'}
          </button>
          <label className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-600 pb-3">
            <input
              type="checkbox"
              checked={lotExplorerShowDepleted}
              onChange={(e) => setLotExplorerShowDepleted(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Incluir agotados
          </label>
        </div>
        {lotExplorerResult && lotExplorerResult.medId === lotExplorerMedId && (
          <div className="mt-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {[
                { label: 'Saldo global', value: lotExplorerResult.globalStock, tone: 'text-slate-800' },
                { label: 'Total en lotes', value: lotExplorerResult.totalAvailable, tone: lotExplorerResult.totalAvailable === lotExplorerResult.globalStock ? 'text-emerald-700' : 'text-rose-700' },
                { label: 'Vigente', value: lotExplorerResult.usableAvailable, tone: 'text-emerald-700' },
                { label: 'Vencido', value: lotExplorerResult.expiredAvailable, tone: lotExplorerResult.expiredAvailable > 0 ? 'text-rose-700' : 'text-slate-800' },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <p className="text-[10px] font-bold uppercase text-slate-500">{item.label}</p>
                  <p className={`text-sm font-bold ${item.tone}`}>{item.value}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-slate-500">
              {lotExplorerResult.medName} · {lotExplorerResult.lotCount} lote(s) con existencia · consultado{' '}
              {new Date(lotExplorerResult.consultedAt).toLocaleString('es-CR')}
            </p>
            {lotExplorerResult.totalAvailable !== lotExplorerResult.globalStock && (
              <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                El saldo global ({lotExplorerResult.globalStock}) no coincide con la existencia por lotes (
                {lotExplorerResult.totalAvailable}).
                {lotExplorerResult.initialized
                  ? ' Revise la integridad del medicamento.'
                  : ' Este medicamento aun no esta inicializado, por lo que solo se contabilizan los ingresos con lote.'}
              </p>
            )}
            <div className="mt-3 rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500 grid grid-cols-12 gap-2">
                <div className="col-span-3">Lote</div>
                <div className="col-span-2">Expira</div>
                <div className="col-span-3">Estado</div>
                <div className="col-span-2 text-right">Recibido / Usado</div>
                <div className="col-span-2 text-right">Disponible</div>
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {lotExplorerResult.lots
                  .filter((lot) => lotExplorerShowDepleted || lot.availableQuantity > 0)
                  .map((lot) => {
                    const daysLeft = getDaysUntilExpiration(lot.expirationDate);
                    const expiringSoon = !lot.expired && daysLeft !== null && daysLeft <= 90;
                    return (
                      <div key={lot.sourceTransactionId} className="px-3 py-2 grid grid-cols-12 gap-2 items-center text-xs">
                        <div className="col-span-3 min-w-0">
                          <p className="font-bold text-slate-800 truncate">{lot.lotNumber}</p>
                          <p className="text-[10px] text-slate-500">
                            {lot.isLotInitialization ? 'Carga inicial' : lot.isLotAdjustment ? 'Ajuste manual' : 'Ingreso'}
                          </p>
                        </div>
                        <div className="col-span-2 font-semibold text-slate-700">{formatLotExpirationDate(lot.expirationDate)}</div>
                        <div className="col-span-3">
                          <span
                            className={`text-[9px] font-bold uppercase rounded border px-2 py-1 ${
                              lot.expired
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : expiringSoon
                                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {lot.expired
                              ? `Vencido hace ${Math.abs(daysLeft ?? 0)} d`
                              : daysLeft === 0
                                ? 'Vence hoy'
                                : `Vence en ${daysLeft} d`}
                          </span>
                        </div>
                        <div className="col-span-2 text-right text-slate-600">
                          {lot.receivedQuantity} / {lot.usedQuantity}
                        </div>
                        <div className={`col-span-2 text-right font-bold ${lot.availableQuantity > 0 ? 'text-slate-800' : 'text-slate-400'}`}>
                          {lot.availableQuantity}
                        </div>
                      </div>
                    );
                  })}
                {lotExplorerResult.lots.filter((lot) => lotExplorerShowDepleted || lot.availableQuantity > 0).length === 0 && (
                  <p className="px-3 py-4 text-[10px] text-slate-400">
                    Este medicamento no tiene lotes con trazabilidad registrada.
                  </p>
                )}
              </div>
            </div>
            {lotExplorerResult.expiredAvailable > 0 && (() => {
              const expiredLots = condenseLotsByIdentity(
                lotExplorerResult.lots.filter((lot) => lot.expired && lot.availableQuantity > 0),
              );
              const selectedTotal = expiredLots
                .filter((lot) => disposalLotKeys.includes(getExpiredLotKey(lot)))
                .reduce((sum, lot) => sum + lot.quantity, 0);
              return (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/60 p-4">
                  <h4 className="font-bold text-rose-800 text-xs uppercase tracking-wider">Descartar medicamento vencido</h4>
                  <p className="text-[11px] text-rose-700 mt-1">
                    Registra un egreso &quot;DESCARTE POR VENCIMIENTO&quot; que saca del inventario los lotes vencidos
                    seleccionados. Baja el saldo global y la existencia por lote en la misma cantidad y no cuenta
                    como consumo de servicios.
                  </p>
                  {!lotExplorerResult.initialized ? (
                    <p className="mt-3 text-[11px] text-rose-800">
                      Inicialice los lotes de este medicamento para poder descartar vencidos. Mientras tanto use
                      el ajuste manual de saldo.
                    </p>
                  ) : (
                    <>
                      <div className="mt-3 space-y-1">
                        {expiredLots.map((lot) => {
                          const key = getExpiredLotKey(lot);
                          return (
                            <label key={key} className="flex items-center gap-2 text-xs text-slate-800">
                              <input
                                type="checkbox"
                                checked={disposalLotKeys.includes(key)}
                                onChange={(e) =>
                                  setDisposalLotKeys((prev) =>
                                    e.target.checked ? [...new Set([...prev, key])] : prev.filter((item) => item !== key),
                                  )
                                }
                                className="h-4 w-4 rounded border-slate-300"
                              />
                              <span className="font-bold">{lot.lotNumber}</span>
                              <span className="text-slate-500">exp. {formatLotExpirationDate(lot.expirationDate)}</span>
                              <span className="ml-auto font-bold">{lot.quantity} und.</span>
                            </label>
                          );
                        })}
                      </div>
                      <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                        <SelectLabel
                          label="Farmaceutico"
                          name="disposalPharmacist"
                          options={pharmacists}
                          value={disposalPharmacist}
                          onChange={(e) => setDisposalPharmacist(e.target.value)}
                        />
                        <InputLabel
                          label="Observacion (acta, destino)"
                          name="disposalNote"
                          value={disposalNote}
                          onChange={(e) => setDisposalNote(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={applyExpiredDisposal}
                          disabled={disposalSaving || selectedTotal === 0}
                          className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-3 rounded-lg text-xs font-bold uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {disposalSaving ? 'Registrando...' : `Descartar ${selectedTotal} und.`}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-bold text-slate-800 text-sm">Ajuste Manual de Saldo</h3>
        <p className="text-xs text-slate-500 mt-1">
          Corrige el saldo base de un medicamento. En los medicamentos con lotes inicializados el ajuste tambien
          restablece lotes y fechas de expiracion, para que saldo y trazabilidad queden cuadrados.
        </p>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <SelectLabel
            label="Medicamento"
            name="adjustMedId"
            options={sortedMedications.map((m) => ({ value: m.id, label: m.name }))}
            isObject
            value={adjustMedId}
            onChange={(e) => {
              setAdjustMedId(e.target.value);
              resetAdjustLotState();
            }}
          />
          {!lotInitializationByMedId[adjustMedId]?.completed && (
            <InputLabel
              label="Nuevo Saldo"
              name="adjustBalance"
              type="number"
              min="0"
              value={adjustBalanceValue}
              onChange={(e) => setAdjustBalanceValue(e.target.value)}
            />
          )}
          <SelectLabel
            label="Farmaceutico"
            name="adjustPharmacist"
            options={pharmacists}
            value={adjustPharmacist}
            onChange={(e) => setAdjustPharmacist(e.target.value)}
          />
          {lotInitializationByMedId[adjustMedId]?.completed ? (
            <button
              type="button"
              onClick={() => loadAdjustLotContext(adjustMedId)}
              disabled={adjustLotLoading || adjustLotSaving}
              className="bg-slate-900 text-white px-4 py-3 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {adjustLotLoading ? 'Cargando...' : adjustLotContext ? 'Recargar Existencias' : 'Cargar Existencias'}
            </button>
          ) : (
            <button
              type="button"
              onClick={applyManualBalanceAdjustment}
              className="bg-amber-600 text-white px-4 py-3 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-amber-700"
            >
              Aplicar Ajuste
            </button>
          )}
        </div>
        {lotInitializationByMedId[adjustMedId]?.completed && !adjustLotContext && (
          <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Este medicamento usa lotes. Cargue las existencias actuales para hacer un recuento o corregir un lote.
          </p>
        )}
        {lotInitializationByMedId[adjustMedId]?.completed && adjustLotContext?.medId === adjustMedId && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-2">
                {[
                  { key: 'recuento', label: 'Recuento de existencias' },
                  { key: 'correccion', label: 'Corregir lote o expira' },
                ].map((mode) => (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => setAdjustLotMode(mode.key)}
                    className={`text-[10px] font-bold uppercase tracking-wider rounded-lg border px-3 py-2 ${
                      adjustLotMode === mode.key
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] font-bold uppercase text-slate-500">
                Saldo actual {adjustLotContext.globalStock} · Lotes {adjustLotContext.lotStock}
              </p>
            </div>

            {adjustLotMode === 'recuento' && (
              <div className="mt-4">
                <p className="text-xs text-slate-500">
                  Declare los lotes que existen fisicamente. La suma pasa a ser el saldo del medicamento y lo anterior
                  se libera. Sin filas, el ajuste lleva el saldo a cero y no pide lote ni expiracion.
                </p>
                {adjustLotContext.lots.length > adjustLotContext.condensedCount && (
                  <p className="mt-2 text-[10px] font-semibold uppercase text-slate-500">
                    {adjustLotContext.lots.length} ingreso(s) agrupados en {adjustLotContext.condensedCount} lote(s)
                    fisico(s) por numero y expiracion
                  </p>
                )}
                <div className="mt-3 space-y-2">
                  {adjustLotRows.map((row, index) => (
                    <div key={index} className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-5">
                        <InputLabel
                          label="Lote"
                          name={`adjustLotNumber-${index}`}
                          value={row.lotNumber}
                          onInput={forceUppercaseInput}
                          onChange={(e) =>
                            setAdjustLotRows((prev) =>
                              prev.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, lotNumber: e.target.value.toUpperCase() } : item,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="col-span-4">
                        <InputLabel
                          label="Expira"
                          name={`adjustLotExpiration-${index}`}
                          type="date"
                          value={row.expirationDate}
                          onChange={(e) =>
                            setAdjustLotRows((prev) =>
                              prev.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, expirationDate: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </div>
                      <div className="col-span-2">
                        <InputLabel
                          label="Cantidad"
                          name={`adjustLotQuantity-${index}`}
                          type="number"
                          min="1"
                          value={row.quantity}
                          onChange={(e) =>
                            setAdjustLotRows((prev) =>
                              prev.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, quantity: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdjustLotRows((prev) => prev.filter((_, itemIndex) => itemIndex !== index))}
                        className="col-span-1 h-[46px] rounded-lg border border-rose-200 bg-rose-50 text-[10px] font-bold uppercase text-rose-700 hover:bg-rose-100"
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                  {adjustLotRows.length === 0 && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      Sin lotes declarados: el ajuste llevara el saldo a cero y liberara las{' '}
                      {adjustLotContext.lotStock} unidad(es) registradas.
                    </p>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setAdjustLotRows((prev) => [...prev, { lotNumber: '', expirationDate: '', quantity: '' }])
                    }
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold uppercase text-slate-600 hover:bg-slate-100"
                  >
                    Agregar lote
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustLotRows([])}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[10px] font-bold uppercase text-slate-600 hover:bg-slate-100"
                  >
                    Vaciar (llevar a cero)
                  </button>
                  <span className="text-[10px] font-bold uppercase text-slate-500">
                    Saldo resultante: {adjustRecountTotal} · Diferencia:{' '}
                    <span className={adjustRecountTotal === adjustLotContext.globalStock ? 'text-slate-500' : 'text-amber-700'}>
                      {adjustRecountTotal - adjustLotContext.globalStock > 0 ? '+' : ''}
                      {adjustRecountTotal - adjustLotContext.globalStock}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={applyLotRecount}
                    disabled={adjustLotSaving || adjustLotLoading}
                    className="ml-auto bg-amber-600 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {adjustLotSaving ? 'Aplicando...' : 'Aplicar Recuento'}
                  </button>
                </div>
              </div>
            )}

            {adjustLotMode === 'correccion' && (
              <div className="mt-4">
                <p className="text-xs text-slate-500">
                  Corrige el numero de lote o la fecha de expiracion sin tocar cantidades. Los egresos ya asignados a
                  ese lote se actualizan tambien, para que el Kardex historico no conserve el dato erroneo.
                </p>
                {adjustLotContext.lots.length === 0 ? (
                  <p className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-500">
                    Este medicamento no tiene lotes con existencia para corregir.
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                    <div className="md:col-span-2">
                      <SelectLabel
                        label="Lote a corregir"
                        name="adjustCorrectionSourceId"
                        isObject
                        options={adjustLotContext.lots.map((lot) => ({
                          value: lot.sourceTransactionId,
                          label: `${lot.lotNumber} · ${formatLotExpirationDate(lot.expirationDate)} · ${lot.availableQuantity} u`,
                        }))}
                        value={adjustCorrectionSourceId}
                        onChange={(e) => {
                          const lot = adjustLotContext.lots.find((item) => item.sourceTransactionId === e.target.value);
                          setAdjustCorrectionSourceId(e.target.value);
                          setAdjustCorrectionLotNumber(lot?.lotNumber || '');
                          setAdjustCorrectionExpirationDate(lot?.expirationDate || '');
                        }}
                      />
                    </div>
                    <InputLabel
                      label="Lote corregido"
                      name="adjustCorrectionLotNumber"
                      value={adjustCorrectionLotNumber}
                      onInput={forceUppercaseInput}
                      onChange={(e) => setAdjustCorrectionLotNumber(e.target.value.toUpperCase())}
                    />
                    <InputLabel
                      label="Expira corregida"
                      name="adjustCorrectionExpirationDate"
                      type="date"
                      value={adjustCorrectionExpirationDate}
                      onChange={(e) => setAdjustCorrectionExpirationDate(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={applyLotCorrection}
                      disabled={adjustLotSaving || adjustLotLoading}
                      className="md:col-start-4 bg-amber-600 text-white px-4 py-3 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {adjustLotSaving ? 'Aplicando...' : 'Aplicar Correccion'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-3 border-b border-slate-100 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 grid grid-cols-12 gap-3">
          <div className="col-span-3">ID</div>
          <div className="col-span-5">Nombre</div>
          <div className="col-span-2 text-center">Tipo</div>
          <div className="col-span-2 text-right">Accion</div>
        </div>
        <div className="divide-y divide-slate-100">
          {configMedicationRows.map((med) => (
            <div key={med.id} className="px-6 py-3 grid grid-cols-12 gap-3 items-center">
              <div className="col-span-3 text-xs font-semibold text-slate-500">{med.id}</div>
              <div className="col-span-5">
                {editingConfigMedId === med.id ? (
                  <input
                    value={configMedNameDraft}
                    onChange={(e) => setConfigMedNameDraft(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-600 outline-none font-medium uppercase"
                  />
                ) : (
                  <span className={`text-sm font-semibold ${AUTO_MED_NAME_PATTERN.test(med.name || '') ? 'text-rose-600' : med.archived ? 'text-slate-400' : 'text-slate-700'}`}>
                    {med.name}
                    {med.archived && (
                      <span className="ml-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5">
                        Archivado
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div className="col-span-2 text-center text-xs font-bold text-slate-500 uppercase">{med.type}</div>
              <div className="col-span-2 flex justify-end gap-2">
                {editingConfigMedId === med.id ? (
                  <>
                    <button
                      type="button"
                      onClick={saveConfigMedicationName}
                      className="bg-emerald-600 text-white px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-emerald-700"
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingConfigMedId(null);
                        setConfigMedNameDraft('');
                      }}
                      className="bg-slate-200 text-slate-700 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-slate-300"
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    {med.archived && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Reactivar ${med.name}? Volvera a aparecer en Dashboard y Kardex.`)) return;
                          const updated = medications.map((m) => {
                            if (m.id !== med.id) return m;
                            const { archived: _archived, archivedAt: _archivedAt, ...rest } = m;
                            return rest;
                          });
                          setMedications(updated);
                          try {
                            await setDoc(doc(db, dataDocPath), { medications: updated }, { merge: true });
                          } catch (error) {
                            console.error(error);
                            alert('No se pudo guardar la reactivacion en la nube. Revise la conexion e intente de nuevo.');
                          }
                        }}
                        className="bg-emerald-600 text-white px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-emerald-700"
                      >
                        Reactivar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startConfigMedicationEdit(med)}
                      className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-blue-700"
                    >
                      Renombrar
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {configMedicationRows.length === 0 && (
            <div className="px-6 py-6 text-xs text-slate-400">No hay medicamentos que coincidan con la busqueda.</div>
          )}
        </div>
      </div>
    </div>
  );
}
