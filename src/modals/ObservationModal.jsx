import { FileText } from 'lucide-react';

export default function ObservationModal({
  observationView, setObservationView,
}) {
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
          <FileText size={16} className="text-amber-500" />
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Observacion</h3>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-700 whitespace-pre-wrap">{observationView.observacion}</p>
          <div className="border-t border-slate-100 pt-3">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Registrado por</p>
            <p className="text-xs font-bold text-slate-700 mt-0.5">{observationView.pharmacist || 'N/A'}</p>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setObservationView(null)}
              className="bg-slate-900 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-800"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
