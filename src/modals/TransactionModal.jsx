import { InputLabel, SelectLabel } from '../components/ui';
import { forceUppercaseInput, getLotInitializationErrorMessage, MED_TYPES } from '../constants';
import { CLOSURE_24H_TURNO, formatCurrency, parseCurrency } from '../utils/inventory';

export default function TransactionModal({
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
}) {
  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl w-full max-w-xl max-h-[90vh] shadow-2xl overflow-y-auto border border-slate-200">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="font-bold text-slate-800 uppercase tracking-tight text-sm">
            {modalType === 'lot-initialization'
              ? 'Inicializacion de Lotes'
              : modalType === 'auditoria'
              ? 'Nuevo Registro de Auditoria'
              : modalType === 'kardex'
                ? 'Nuevo Registro de Kardex'
                : modalType === 'kardex-edit'
                  ? 'Editar Movimiento'
                  : modalType === 'auditoria-edit'
                    ? 'Editar Expediente'
                  : modalType === 'auditoria-rate-change'
                      ? 'Cambio de Velocidad Infusion'
                      : modalType === 'auditoria-repeat'
                        ? 'Repetir Revision'
                      : modalType === 'bitacora'
                        ? 'Nuevo Registro de Bitacora'
                        : modalType === 'cierre'
                          ? 'Cierre de Inventario'
                          : modalType === 'open-rx-use'
                            ? 'Registrar Rebajo Receta Abierta'
                          : modalType === 'open-rx-adjust'
                            ? 'Ajustar Progreso Receta Abierta'
                          : modalType === 'cross-check'
                            ? 'Control Cruzado de Saldo'
                          : modalType === 'sync-log'
                            ? 'Log de Sincronizacion'
                            : modalType === 'med-edit'
                              ? 'Editar Medicamento'
                              : modalType === 'service-add'
                                ? 'Nuevo Servicio'
                                : modalType === 'service-manage'
                                  ? 'Eliminar Servicio'
                                  : modalType === 'pharmacist-add'
                                    ? 'Nuevo Farmaceutico'
                                    : modalType === 'pharmacist-manage'
                                      ? 'Eliminar Farmaceutico'
                                      : modalType === 'condition-add'
                                        ? 'Nueva Condicion'
                                        : modalType === 'condition-manage'
                                          ? 'Eliminar Condicion'
                                          : modalType === 'reintegro'
                                            ? 'Reintegro de Medicamento'
                                            : 'Nuevo Medicamento'}
          </h3>
          <button
            onClick={() => {
              setShowModal(false);
              setEditingMedId(null);
              setEditingTransactionId(null);
              setEditingExpedienteId(null);
              setIsQuickIngreso(false);
              setRxTypeValue('CERRADA');
              setDosisType('UNICA');
              setPendingOpenRxTransaction(null);
              setPendingOpenRxAdjustTransaction(null);
              setOpenRxAmountValue('');
              setOpenRxAdjustValue('');
              setLotInitializationMedId('');
              setLotInitializationRows([]);
              setLotInitializationPharmacist('');
            }}
            className="bg-white border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-slate-50"
          >
            Cerrar
          </button>
        </div>

        <form
          onSubmit={
            modalType === 'pharmacist-manage' ||
              modalType === 'condition-manage' ||
              modalType === 'service-manage' ||
              modalType === 'sync-log'
              ? (e) => e.preventDefault()
              : handleSave
          }
          className="p-8 space-y-4"
        >
          {modalType === 'lot-initialization' ? (
            <>
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <p className="text-[10px] font-bold uppercase text-blue-700">Medicamento</p>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  {medications.find((med) => med.id === lotInitializationMedId)?.name || lotInitializationMedId}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-md bg-white p-2">
                    <p className="text-[9px] font-bold uppercase text-slate-500">Saldo</p>
                    <p className="text-sm font-bold text-slate-800">{lotInitializationTargetStock}</p>
                  </div>
                  <div className="rounded-md bg-white p-2">
                    <p className="text-[9px] font-bold uppercase text-slate-500">Distribuido</p>
                    <p className="text-sm font-bold text-slate-800">{lotInitializationValidation.total}</p>
                  </div>
                  <div className="rounded-md bg-white p-2">
                    <p className="text-[9px] font-bold uppercase text-slate-500">Diferencia</p>
                    <p className={`text-sm font-bold ${lotInitializationValidation.difference === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {lotInitializationValidation.difference}
                    </p>
                  </div>
                </div>
              </div>

              {lotInitializationTargetStock === 0 ? (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  Este medicamento no tiene saldo. Puede confirmar la inicializacion sin agregar lotes.
                </p>
              ) : (
                <div className="space-y-3">
                  {lotInitializationRows.map((row, index) => (
                    <div key={row.id || index} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[10px] font-bold uppercase text-slate-600">Lote {index + 1}</p>
                        <button
                          type="button"
                          onClick={() => setLotInitializationRows((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}
                          className="text-[9px] font-bold uppercase text-rose-600 hover:text-rose-700"
                        >
                          Eliminar
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <InputLabel
                          label="Numero de lote"
                          name={`initialLotNumber-${index}`}
                          required
                          value={row.lotNumber}
                          onChange={(event) => updateLotInitializationRow(index, 'lotNumber', event.target.value.toUpperCase())}
                          className="uppercase"
                        />
                        <InputLabel
                          label="Expira"
                          name={`initialExpiration-${index}`}
                          type="date"
                          required
                          value={row.expirationDate}
                          onChange={(event) => updateLotInitializationRow(index, 'expirationDate', event.target.value)}
                        />
                        <InputLabel
                          label="Cantidad"
                          name={`initialAmount-${index}`}
                          type="number"
                          min="1"
                          step="1"
                          required
                          value={row.quantity}
                          onChange={(event) => updateLotInitializationRow(index, 'quantity', event.target.value)}
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setLotInitializationRows((rows) => [...rows, { id: crypto.randomUUID(), lotNumber: '', expirationDate: '', quantity: '' }])}
                    className="w-full rounded-lg border border-dashed border-blue-300 py-2 text-[10px] font-bold uppercase text-blue-700 hover:bg-blue-50"
                  >
                    Agregar otro lote
                  </button>
                </div>
              )}

              {!lotInitializationValidation.valid && lotInitializationValidation.errors.length > 0 && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {getLotInitializationErrorMessage(lotInitializationValidation.errors[0])}
                </div>
              )}
              <SelectLabel
                label="Farmaceutico responsable"
                name="lotInitializationPharmacist"
                options={pharmacists}
                value={lotInitializationPharmacist}
                onChange={(event) => setLotInitializationPharmacist(event.target.value)}
                required
              />
            </>
          ) : modalType === 'auditoria' || modalType === 'auditoria-edit' ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <InputLabel
                  label="Cedula Paciente"
                  name="cedula"
                  required
                  className="uppercase"
                  defaultValue={expedientes.find((e) => e.id === editingExpedienteId)?.cedula || ''}
                />
                <InputLabel
                  label="N Receta"
                  name="receta"
                  required
                  className="uppercase"
                  defaultValue={expedientes.find((e) => e.id === editingExpedienteId)?.receta || ''}
                />
              </div>
              <SelectLabel
                label="Servicio"
                name="servicio"
                options={services}
                defaultValue={expedientes.find((e) => e.id === editingExpedienteId)?.servicio || services[0]}
              />
              <SelectLabel
                label="Medicamento"
                name="medicamento"
                options={sortedMedications.map((m) => m.name)}
                defaultValue={expedientes.find((e) => e.id === editingExpedienteId)?.medicamento || sortedMedications[0]?.name}
              />

              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Configuracion Dosis</label>
                <div className="flex bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setDosisType('UNICA')}
                    className={`flex-1 text-xs font-bold py-1.5 rounded-md transition-all ${dosisType === 'UNICA' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                      }`}
                  >
                    Dosis y Frecuencia
                  </button>
                  <button
                    type="button"
                    onClick={() => setDosisType('INFUSION')}
                    className={`flex-1 text-xs font-bold py-1.5 rounded-md transition-all ${dosisType === 'INFUSION' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                      }`}
                  >
                    Infusion Continua
                  </button>
                </div>
              </div>

              {dosisType === 'UNICA' ? (
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Dosis y Via</label>
                  <textarea
                    name="dosis"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-600 outline-none h-20 uppercase"
                    required
                    defaultValue={expedientes.find((e) => e.id === editingExpedienteId)?.dosis || ''}
                  ></textarea>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2 bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-500 uppercase">Ampollas</label>
                    <input name="inf_amps" type="number" step="0.5" className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600" required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-500 uppercase">Diluyente (cc)</label>
                    <input name="inf_vol" type="number" className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600" required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-500 uppercase">Velocidad (cc/hr)</label>
                    <input name="inf_vel" type="number" step="0.1" className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600" required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-500 uppercase">Duracion (hr)</label>
                    <input name="inf_dur" type="number" step="0.5" className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600" required />
                  </div>
                </div>

              )}
              <div className="grid grid-cols-2 gap-4">
                <SelectLabel
                  label="Condicion"
                  name="condicion"
                  options={condiciones}
                  defaultValue={expedientes.find((e) => e.id === editingExpedienteId)?.condicion || condiciones[0]}
                />
                <SelectLabel
                  label="Farmaceutico"
                  name="farmaceutico"
                  options={pharmacists}
                  defaultValue={expedientes.find((e) => e.id === editingExpedienteId)?.farmaceutico || pharmacists[0]}
                />
              </div>
            </>
          ) : modalType === 'auditoria-rate-change' ? (
            <>
              <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 flex flex-col gap-2 mb-4">
                <p className="text-xs font-bold text-slate-700">
                  PACIENTE: <span className="text-blue-600">{expedientes.find((e) => e.id === editingExpedienteId)?.cedula}</span>
                </p>
                <p className="text-xs font-bold text-slate-700">
                  HUMANO: <span className="text-blue-600">{expedientes.find((e) => e.id === editingExpedienteId)?.medicamento}</span>
                </p>
                <p className="text-[10px] text-slate-500 uppercase">
                  DOSIS ACTUAL: {expedientes.find((e) => e.id === editingExpedienteId)?.dosis}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Nueva Velocidad (cc/hr)</label>
                  <input
                    name="new_rate"
                    type="number"
                    step="0.1"
                    className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600"
                    required
                    autoFocus
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Nueva Duracion (hr)</label>
                  <input
                    name="new_duration"
                    type="number"
                    step="0.5"
                    className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
              </div>
              <SelectLabel
                label="Farmaceutico"
                name="farmaceutico"
                options={pharmacists}
                defaultValue={pharmacists[0]}
              />
            </>
          ) : modalType === 'cierre' ? (
            <>
              <SelectLabel
                label="Turno"
                name="turno"
                options={['PRIMER TURNO', 'SEGUNDO TURNO', 'TERCER TURNO', CLOSURE_24H_TURNO]}
                defaultValue={cierreTurnoValue}
                onChange={(e) => setCierreTurnoValue(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-4">
                <InputLabel label="Total de Recetas" name="totalRecetas" type="number" required />
                <InputLabel
                  label="Total de Medicamento"
                  name="totalMedicamento"
                  type="number"
                  value={selectedCurrentStock}
                  readOnly
                />
              </div>
              <SelectLabel label="Farmaceutico" name="farmaceutico" options={pharmacists} />
            </>
          ) : modalType === 'cross-check' ? (
            <>
              <SelectLabel
                label="Farmaceutico Verificador"
                name="crossCheckPharmacist"
                options={pharmacists}
                defaultValue={crossCheckPharmacistValue}
                onChange={(e) => setCrossCheckPharmacistValue(e.target.value)}
                required
              />
            </>
          ) : modalType === 'open-rx-use' ? (
            <>
              {openRxUseStatus && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                  <p className="text-[10px] font-bold uppercase text-blue-700">Receta</p>
                  <p className="mt-1 text-sm font-bold text-slate-800">{pendingOpenRxTransaction?.prescription}</p>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-md bg-white p-2">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Prescrito</p>
                      <p className="text-sm font-bold text-slate-800">{openRxUseStatus.total}</p>
                    </div>
                    <div className="rounded-md bg-white p-2">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Rebajado</p>
                      <p className="text-sm font-bold text-slate-800">{openRxUseStatus.used}</p>
                    </div>
                    <div className="rounded-md bg-white p-2">
                      <p className="text-[9px] font-bold uppercase text-slate-400">Disponible</p>
                      <p className={`text-sm font-bold ${openRxUseStatus.remaining > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {openRxUseStatus.remaining}
                      </p>
                    </div>
                  </div>
                </div>
              )}
              <InputLabel
                label="Cantidad a Rebajar"
                name="openRxAmount"
                type="number"
                min="1"
                max={openRxUseStatus?.remaining > 0 ? openRxUseStatus.remaining : undefined}
                value={openRxAmountValue}
                onChange={(e) => setOpenRxAmountValue(e.target.value)}
                required
              />
              {openRxUseStatus?.error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {openRxUseStatus.error}
                </div>
              )}
              <SelectLabel
                label="Farmaceutico que Realiza Rebajo"
                name="openRxPharmacist"
                options={pharmacists}
                defaultValue={openRxPharmacistValue}
                onChange={(e) => setOpenRxPharmacistValue(e.target.value)}
                required
              />
            </>
          ) : modalType === 'open-rx-adjust' ? (
            <>
              <InputLabel
                label="Dato Actual"
                name="openRxAdjustCurrent"
                value={String(pendingOpenRxAdjustTransaction?.rxUsed ?? 0)}
                disabled
              />
              <InputLabel
                label="Nuevo Dato"
                name="openRxAdjustValue"
                type="number"
                min="0"
                max={String(pendingOpenRxAdjustTransaction?.rxQuantity ?? 0)}
                value={openRxAdjustValue}
                onChange={(e) => setOpenRxAdjustValue(e.target.value)}
                required
              />
              <SelectLabel
                label="Farmaceutico"
                name="openRxAdjustPharmacist"
                options={pharmacists}
                defaultValue={openRxAdjustPharmacistValue}
                onChange={(e) => setOpenRxAdjustPharmacistValue(e.target.value)}
                required
              />
            </>
          ) : modalType === 'auditoria-repeat' ? (
            <>
              {pendingRepeatExpediente?.dosis?.toString().startsWith('INFUSION') && (
                <div className="grid grid-cols-4 gap-2 bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-500 uppercase">Ampollas</label>
                    <input name="repeat_inf_amps" type="number" step="0.5" className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600" defaultValue={parseInfusionDose(pendingRepeatExpediente?.dosis)?.amps || ''} required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-500 uppercase">Diluyente (cc)</label>
                    <input name="repeat_inf_vol" type="number" className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600" defaultValue={parseInfusionDose(pendingRepeatExpediente?.dosis)?.vol || ''} required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-500 uppercase">Velocidad (cc/hr)</label>
                    <input name="repeat_inf_vel" type="number" step="0.1" className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600" defaultValue={parseInfusionDose(pendingRepeatExpediente?.dosis)?.vel || ''} required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-slate-500 uppercase">Duracion (hr)</label>
                    <input name="repeat_inf_dur" type="number" step="0.5" className="w-full bg-white border border-slate-200 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-blue-600" defaultValue={parseInfusionDose(pendingRepeatExpediente?.dosis)?.dur || ''} required />
                  </div>
                </div>
              )}
              <SelectLabel
                label="Condicion"
                name="repeatCondicion"
                options={condiciones}
                defaultValue={repeatConditionValue}
                onChange={(e) => setRepeatConditionValue(e.target.value)}
                required
              />
              <SelectLabel
                label="Farmaceutico"
                name="repeatFarmaceutico"
                options={pharmacists}
                defaultValue={repeatPharmacistValue}
                onChange={(e) => setRepeatPharmacistValue(e.target.value)}
                required
              />
            </>
          ) : modalType === 'bitacora' ? (
            <>
              <SelectLabel label="Servicio" name="servicio" options={services} />
              <InputLabel label="Titulo" name="titulo" required />
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">Detalle</label>
                <textarea
                  name="detalle"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-600 outline-none h-24"
                  required
                ></textarea>
              </div>
              <SelectLabel label="Responsable" name="responsable" options={pharmacists} />
            </>
          ) : modalType === 'kardex' || modalType === 'kardex-edit' ? (
            <>
              <SelectLabel
                label="Medicamento"
                name="medicationId"
                options={sortedMedications.map((m) => ({ value: m.id, label: m.name }))}
                isObject
                defaultValue={transactions.find((t) => t.id === editingTransactionId)?.medId || selectedMedId}
              />
              {isQuickIngreso ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <InputLabel
                      label="Cantidad"
                      name="amount"
                      type="number"
                      min="1"
                      step="1"
                      required
                      readOnly={editingLotUsedQuantity > 0}
                      defaultValue={editingTransaction?.amount || ''}
                    />
                    <InputLabel
                      label="Numero de lote"
                      name="lotNumber"
                      required
                      readOnly={editingLotUsedQuantity > 0}
                      className="uppercase"
                      onInput={forceUppercaseInput}
                      defaultValue={editingTransaction?.lotNumber || ''}
                    />
                  </div>
                  <InputLabel
                    label="Fecha de expiracion"
                    name="expirationDate"
                    type="date"
                    required
                    readOnly={editingLotUsedQuantity > 0}
                    defaultValue={editingTransaction?.expirationDate || ''}
                  />
                  {editingLotUsedQuantity > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                      Este ingreso ya tiene {editingLotUsedQuantity} unidades asignadas. La cantidad, el medicamento, el lote y la expiracion no pueden modificarse.
                    </div>
                  )}
                  <SelectLabel
                    label="Farmaceutico"
                    name="pharmacist"
                    options={pharmacists}
                    defaultValue={editingTransaction?.pharmacist || pharmacists[0]}
                    required
                  />
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <SelectLabel
                      label="Tipo de Receta"
                      name="rxType"
                      options={[
                        { value: 'CERRADA', label: 'Cerrada' },
                        { value: 'ABIERTA', label: 'Abierta' },
                      ]}
                      isObject
                      defaultValue={transactions.find((t) => t.id === editingTransactionId)?.rxType || 'CERRADA'}
                      onChange={(e) => setRxTypeValue(e.target.value)}
                    />
                    {rxTypeValue === 'ABIERTA' ? (
                      <InputLabel
                        label="Cantidad Receta"
                        name="rxQuantity"
                        type="number"
                        required
                        defaultValue={transactions.find((t) => t.id === editingTransactionId)?.rxQuantity || ''}
                      />
                    ) : (
                      <div />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <InputLabel
                      label="Cantidad"
                      name="amount"
                      type="number"
                      required
                      defaultValue={transactions.find((t) => t.id === editingTransactionId)?.amount || ''}
                    />
                    <InputLabel
                      label="Dosis"
                      name="dosis"
                      className="uppercase"
                      defaultValue={transactions.find((t) => t.id === editingTransactionId)?.dosis || ''}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <SelectLabel
                      label="Servicio"
                      name="service"
                      options={services}
                      defaultValue={transactions.find((t) => t.id === editingTransactionId)?.service || services[0]}
                    />
                    <InputLabel
                      label="Cama"
                      name="cama"
                      defaultValue={transactions.find((t) => t.id === editingTransactionId)?.cama || ''}
                    />
                  </div>
                  <InputLabel
                    label="N Receta / Comprobante"
                    name="prescription"
                    defaultValue={transactions.find((t) => t.id === editingTransactionId)?.prescription || ''}
                  />

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase">Observaciones (opcional)</label>
                    <textarea
                      name="observacion"
                      rows={2}
                      defaultValue={transactions.find((t) => t.id === editingTransactionId)?.observacion || ''}
                      placeholder="Notas adicionales sobre este movimiento..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-600 outline-none font-medium uppercase resize-none"
                    />
                  </div>

                  <SelectLabel
                    label="Farmaceutico"
                    name="pharmacist"
                    options={pharmacists}
                    defaultValue={transactions.find((t) => t.id === editingTransactionId)?.pharmacist || pharmacists[0]}
                  />
                </>
              )}
            </>
          ) : modalType === 'reintegro' ? (
            <>
              <SelectLabel
                label="Medicamento"
                name="medicationId"
                options={sortedMedications.map((m) => ({ value: m.id, label: m.name }))}
                isObject
                defaultValue={selectedMedId}
              />
              <div className="grid grid-cols-2 gap-4">
                <InputLabel label="Cantidad a Reintegrar" name="amount" type="number" required />
                <InputLabel label="N Receta" name="receta" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <InputLabel
                  label="Numero de lote"
                  name="lotNumber"
                  className="uppercase"
                  onInput={forceUppercaseInput}
                  required
                />
                <InputLabel label="Fecha de expiracion" name="expirationDate" type="date" required />
              </div>
              <InputLabel label="Motivo del Reintegro" name="motivo" required placeholder="Especifique la razon..." />
              <SelectLabel label="Farmaceutico" name="farmaceutico" options={pharmacists} />
            </>
          ) : modalType === 'sync-log' ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-slate-700">
                <p className="font-bold">Historial en tiempo real · sesion actual</p>
                <p>Suscripciones iniciadas: {historyReadMetrics?.subscriptions ?? 0}</p>
                <p>Documentos iniciales: {historyReadMetrics?.initialDocuments ?? 0}</p>
                <p>Documentos nuevos o modificados: {historyReadMetrics?.changedDocuments ?? 0}</p>
                <p>Eliminaciones recibidas: {historyReadMetrics?.removedDocuments ?? 0}</p>
                <p>Consultas reutilizadas sin descargar todo el historial: {historyReadMetrics?.reuses ?? 0}</p>
                <p className="mt-2">Son documentos observados en este equipo, no lecturas facturadas. No incluyen otras consultas, equipos ni costos de reconexion. Compare el consumo diario en Firebase.</p>
              </div>
              <p className="text-xs text-slate-500">Ultimos errores de sincronizacion (max 50).</p>
              <div className="grid grid-cols-2 gap-2 text-[10px] font-bold uppercase">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">Eventos: {syncMetrics.totalEvents}</div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">Pendientes: {pendingCount}</div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-700">Flush OK: {syncMetrics.flushOkCount}</div>
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">Errores/Retry: {syncMetrics.flushErrorCount}</div>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {syncErrors.map((err, idx) => (
                  <div key={`${err.id}-${idx}`} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    <span className="text-xs font-bold text-slate-700">
                      [{err.time}] {err.collection}/{err.id} ({err.type})
                    </span>
                  </div>
                ))}
                {syncErrors.length === 0 && <p className="text-xs text-slate-400">Sin errores registrados.</p>}
              </div>
              <p className="text-xs text-slate-500">Eventos recientes de sincronizacion (max 200).</p>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {syncEvents.map((evt, idx) => (
                  <div key={`${evt.at}-${evt.type}-${idx}`} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    <span className="text-xs font-bold text-slate-700">
                      [{evt.at}] {evt.type} - {evt.detail}
                    </span>
                  </div>
                ))}
                {syncEvents.length === 0 && <p className="text-xs text-slate-400">Sin eventos registrados.</p>}
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-full bg-slate-900 text-white py-3 rounded-lg font-bold text-sm shadow-sm hover:bg-slate-800 transition-all uppercase tracking-widest mt-4"
              >
                Cerrar
              </button>
            </div>
          ) : modalType === 'service-add' ? (
            <>
              <InputLabel label="Nombre del Servicio" name="serviceName" required />
            </>
          ) : modalType === 'pharmacist-add' ? (
            <>
              <InputLabel label="Nombre del Farmaceutico" name="pharmacistName" required />
            </>
          ) : modalType === 'service-manage' ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">Eliminar un servicio no afecta el historial.</p>
              <InputLabel
                label="Buscar"
                name="catalogSearch"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
              />
              <div className="space-y-2">
                {services
                  .filter((name) => toUpper(name).includes(toUpper(catalogSearch)))
                  .map((name) => (
                    <div key={name} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <span className="text-xs font-bold text-slate-700">{name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const confirmDelete = window.confirm(`Eliminar servicio: ${name}?`);
                          if (!confirmDelete) return;
                          const okDel = enqueueWrite({ type: 'delete', collection: 'catalog_services', id: toCatalogId(name) });
                          if (!okDel) {
                            notifyWriteFailed('la eliminacion del servicio');
                            return;
                          }
                          setServices(services.filter((s) => s !== name));
                        }}
                        className="bg-rose-600 text-white px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-rose-700"
                      >
                        Eliminar
                      </button>
                    </div>
                  ))}
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-full bg-slate-900 text-white py-3 rounded-lg font-bold text-sm shadow-sm hover:bg-slate-800 transition-all uppercase tracking-widest mt-4"
              >
                Cerrar
              </button>
            </div>
          ) : modalType === 'condition-add' ? (
            <>
              <InputLabel label="Nombre de la Condicion" name="conditionName" required />
            </>
          ) : modalType === 'pharmacist-manage' ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">Eliminar un farmaceutico no afecta el historial de rebajos.</p>
              <InputLabel
                label="Buscar"
                name="catalogSearch"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
              />
              <div className="space-y-2">
                {pharmacists
                  .filter((name) => toUpper(name).includes(toUpper(catalogSearch)))
                  .map((name) => (
                    <div key={name} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <span className="text-xs font-bold text-slate-700">{name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const confirmDelete = window.confirm(`Eliminar farmaceutico: ${name}?`);
                          if (!confirmDelete) return;
                          const okDel = enqueueWrite({ type: 'delete', collection: 'catalog_pharmacists', id: toCatalogId(name) });
                          if (!okDel) {
                            notifyWriteFailed('la eliminacion del farmaceutico');
                            return;
                          }
                          setPharmacists(pharmacists.filter((p) => p !== name));
                        }}
                        className="bg-rose-600 text-white px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-rose-700"
                      >
                        Eliminar
                      </button>
                    </div>
                  ))}
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-full bg-slate-900 text-white py-3 rounded-lg font-bold text-sm shadow-sm hover:bg-slate-800 transition-all uppercase tracking-widest mt-4"
              >
                Cerrar
              </button>
            </div>
          ) : modalType === 'condition-manage' ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">Eliminar una condicion no afecta el historial.</p>
              <InputLabel
                label="Buscar"
                name="catalogSearch"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
              />
              <div className="space-y-2">
                {condiciones
                  .filter((name) => toUpper(name).includes(toUpper(catalogSearch)))
                  .map((name) => (
                    <div key={name} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <span className="text-xs font-bold text-slate-700">{name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const confirmDelete = window.confirm(`Eliminar condicion: ${name}?`);
                          if (!confirmDelete) return;
                          const okDel = enqueueWrite({ type: 'delete', collection: 'catalog_condiciones', id: toCatalogId(name) });
                          if (!okDel) {
                            notifyWriteFailed('la eliminacion de la condicion');
                            return;
                          }
                          setCondiciones(condiciones.filter((c) => c !== name));
                        }}
                        className="bg-rose-600 text-white px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider hover:bg-rose-700"
                      >
                        Eliminar
                      </button>
                    </div>
                  ))}
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-full bg-slate-900 text-white py-3 rounded-lg font-bold text-sm shadow-sm hover:bg-slate-800 transition-all uppercase tracking-widest mt-4"
              >
                Cerrar
              </button>
            </div>
          ) : (
            <>
              <InputLabel
                label="Nombre del Medicamento"
                name="medName"
                required
                defaultValue={medications.find((m) => m.id === editingMedId)?.name || ''}
              />
              <SelectLabel
                label="Tipo"
                name="medType"
                options={MED_TYPES}
                defaultValue={medications.find((m) => m.id === editingMedId)?.type || MED_TYPES[0]}
              />
              <InputLabel
                label="Precio Unitario (CRC)"
                name="unitPrice"
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                defaultValue={formatCurrency(medications.find((m) => m.id === editingMedId)?.unitPrice ?? '')}
                onFocus={(e) => {
                  const value = e.target.value;
                  if (!value) return;
                  e.target.value = value.replace(/\./g, '').replace(',', '.');
                }}
                onBlur={(e) => {
                  const value = e.target.value;
                  if (!value) return;
                  e.target.value = formatCurrency(parseCurrency(value));
                }}
              />
              <InputLabel
                label="Cuota"
                name="quota"
                type="number"
                defaultValue={medications.find((m) => m.id === editingMedId)?.quota ?? ''}
              />
            </>
          )}
          {modalType !== 'pharmacist-manage' &&
            modalType !== 'condition-manage' &&
            modalType !== 'service-manage' &&
            modalType !== 'sync-log' && (
              <button
                type="submit"
                disabled={
                  (modalType === 'lot-initialization' && (lotInitializationSaving || !lotInitializationValidation.valid || !lotInitializationPharmacist)) ||
                  (modalType === 'open-rx-use' && Boolean(openRxUseStatus?.error))
                }
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold text-sm shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 transition-all uppercase tracking-widest mt-4"
              >
                {modalType === 'lot-initialization'
                  ? lotInitializationSaving
                    ? 'Guardando...'
                    : 'Confirmar Inicializacion'
                  : 'Guardar Registro'}
              </button>
            )}
        </form>
      </div>
    </div>
  );
}
