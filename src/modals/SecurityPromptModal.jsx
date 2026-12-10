

export default function SecurityPromptModal({
  resolveSecurityPrompt, securityPromptValue, setSecurityPromptValue,
}) {
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Validacion de Seguridad</h3>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600">Ingrese clave de seguridad para continuar.</p>
          <input
            type="password"
            value={securityPromptValue}
            onChange={(e) => setSecurityPromptValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') resolveSecurityPrompt(true);
              if (e.key === 'Escape') resolveSecurityPrompt(false);
            }}
            autoFocus
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-600 outline-none font-medium"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => resolveSecurityPrompt(false)}
              className="bg-white border border-slate-200 text-slate-700 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => resolveSecurityPrompt(true)}
              className="bg-blue-600 text-white px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-blue-700"
            >
              Aceptar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
