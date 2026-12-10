import { AlertTriangle, CheckCircle2, Clock, Package } from 'lucide-react';
import { StatSimple } from '../components/ui';

export default function DashboardView({
  kpiStats, openCierreFromDashboard, requestInventory, reviewsSinceClosure, setActiveTab,
  setSelectedMedId, stats,
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatSimple title="Total Inventario" value={stats.totalStock} sub="Unidades" icon={<Package className="text-blue-600" />} />
        <StatSimple title="Revisiones desde cierre 24h" value={reviewsSinceClosure.count} sub="Expedientes" icon={<CheckCircle2 className="text-emerald-600" />} />
        <StatSimple title="Alertas Stock" value={stats.lowStock} sub="Farmacos" icon={<AlertTriangle className="text-rose-600" />} isAlert={stats.lowStock > 0} />
      </div>

      {/* KPIs Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Consumption Trend */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="mb-4">
            <h3 className="font-bold text-slate-700 text-sm mb-1">Tendencia de Consumo</h3>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Ultimos 7 dias</p>
          </div>
          <div className="h-32 flex items-end justify-between gap-2">
            {kpiStats.trend.map((d, i) => {
              const max = Math.max(...kpiStats.trend.map(t => t.value), 10);
              const h = Math.max((d.value / max) * 100, 5);
              return (
                <div key={i} className="flex flex-col items-center w-full h-full group">
                  <div className="relative w-full flex justify-end flex-col items-center flex-1 min-h-0">
                    <div className="opacity-0 group-hover:opacity-100 absolute -top-6 text-[10px] font-bold bg-slate-800 text-white px-1.5 py-0.5 rounded transition-opacity">{d.value}</div>
                    <div style={{ height: `${h}%` }} className="w-full bg-blue-100 rounded-t-sm group-hover:bg-blue-600 transition-colors"></div>
                  </div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase mt-2">{d.day}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-4 pt-4 border-t border-slate-50 flex justify-between items-center">
            <span className="text-[10px] text-slate-400 font-bold uppercase">Total Salidas</span>
            <span className="font-bold text-slate-800">{kpiStats.totalTrend}</span>
          </div>
        </div>

        {/* Service Distribution */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
          <div className="mb-4">
            <h3 className="font-bold text-slate-700 text-sm mb-1">Top Servicios</h3>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Mayor demanda</p>
          </div>
          <div className="space-y-3">
            {kpiStats.topServices.map((s, i) => (
              <div key={i} className="space-y-1">
                <div className="flex justify-between text-[10px] font-bold uppercase">
                  <span className="text-slate-600">{s.name}</span>
                  <span className="text-slate-900">{s.value}</span>
                </div>
                <div className="h-1.5 w-full bg-slate-50 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${(s.value / (kpiStats.topServices[0]?.value || 1)) * 100}%` }}
                    className="h-full bg-indigo-500 rounded-full"
                  ></div>
                </div>
              </div>
            ))}
            {kpiStats.topServices.length === 0 && <p className="text-xs text-slate-400">Sin datos de consumo.</p>}
          </div>
        </div>

      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <h3 className="font-bold text-slate-700 text-sm">Estado Actual de Inventario</h3>
          <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
            <Clock size={12} /> Activo
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-slate-100">
          {requestInventory.map((med) => (
            <div
              key={med.id}
              className="bg-white p-6 hover:bg-slate-50 transition-colors cursor-pointer"
              onClick={() => {
                setSelectedMedId(med.id);
                setActiveTab('kardex');
              }}
            >
              <div className="flex justify-between items-start mb-2">
                <p className="font-bold text-slate-800 text-sm">{med.name}</p>
                <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-500 uppercase">{med.type.slice(0, 4)}</span>
              </div>
              <div className="flex items-end gap-2">
                <span className={`text-2xl font-bold ${med.stock < 15 ? 'text-rose-600' : 'text-slate-900'}`}>{med.stock}</span>
                <span className="text-[10px] text-slate-400 font-bold mb-1 uppercase tracking-wider">Unidades</span>
              </div>
              <div className="mt-3 flex items-center justify-between text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                <span>Min recomendado</span>
                <span className="text-slate-700">{med.minRecommended}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                <span>Cuota</span>
                <span className="text-slate-700">{med.quota ?? 0}</span>
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openCierreFromDashboard(med.id);
                  }}
                  className="bg-amber-500 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-amber-600"
                  title="Cierre de inventario de este medicamento"
                >
                  Cierre
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
