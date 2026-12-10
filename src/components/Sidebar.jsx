import { Activity, ClipboardList, Database, FileText, History, ShieldCheck } from 'lucide-react';
import { NavItem } from './ui';

export default function Sidebar({
  activeTab, setActiveTab,
}) {
  return (
    <nav className="w-full md:w-64 bg-slate-900 border-r border-slate-800 shrink-0 flex flex-col z-20">
      <div className="p-8">
        <div className="flex items-center gap-3 text-white mb-2">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Database size={20} />
          </div>
          <h1 className="text-lg font-bold tracking-tight">Control de Drogas Hospitalizados</h1>
        </div>
        <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-widest border-l border-blue-600 pl-2">Servicio de Farmacia</p>
      </div>

      <div className="flex-1 px-4 space-y-1">
        <NavItem active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<Activity size={18} />} label="Dashboard" />
        <NavItem active={activeTab === 'kardex'} onClick={() => setActiveTab('kardex')} icon={<History size={18} />} label="Kardex Individual" />
        <NavItem active={activeTab === 'auditoria'} onClick={() => setActiveTab('auditoria')} icon={<ShieldCheck size={18} />} label="Revisiones" />
        <NavItem active={activeTab === 'bitacora'} onClick={() => setActiveTab('bitacora')} icon={<FileText size={18} />} label="Bitacora" />
        <NavItem active={activeTab === 'solicitud'} onClick={() => setActiveTab('solicitud')} icon={<ClipboardList size={18} />} label="Solicitud Reposicion" />
        <NavItem active={activeTab === 'config'} onClick={() => setActiveTab('config')} icon={<Database size={18} />} label="Configuracion" />
      </div>

      <div className="p-6 border-t border-slate-800">
        <div className="flex items-center gap-3 text-slate-400">
          <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-[10px] font-bold">HS</div>
          <div className="overflow-hidden">
            <p className="text-xs font-semibold text-slate-200 truncate">Farmacia de Guardia</p>
            <p className="text-[10px] opacity-60">ID: 2492-CR</p>
          </div>
        </div>
      </div>
    </nav>
  );
}
