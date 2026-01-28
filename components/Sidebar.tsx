
import React, { useState } from 'react';
import { AppSection } from '../types';
import { DataService } from '../services/storage';

declare const Swal: any;

interface SidebarProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  onClose?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ activeSection, onNavigate, onClose }) => {
  const [isSyncing, setIsSyncing] = useState(false);

  const menuItems = [
    { id: AppSection.DASHBOARD, label: 'Resumen', icon: 'fa-house-chimney' },
    { id: AppSection.INVENTORY, label: 'Stock', icon: 'fa-cubes' },
    { id: AppSection.MOVIMIENTOS, label: 'Movimientos', icon: 'fa-cash-register' },
    { id: AppSection.CLIENTS, label: 'Clientes', icon: 'fa-address-book' },
  ];

  const handleSyncCheck = async () => {
    setIsSyncing(true);
    try {
      const res = await DataService.checkConnection();
      (window as any).Swal.fire({
        title: '¡Conectado!',
        text: `Base de datos "${res.name}" en línea.`,
        icon: 'success',
        confirmButtonColor: '#064e3b'
      });
    } catch (e) {
      (window as any).Swal.fire('Error', 'No hay respuesta del servidor.', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <aside className="w-64 h-full bg-emerald-950 text-emerald-50 shadow-2xl flex flex-col border-r border-emerald-900 relative">
      <div className="p-8">
        <div className="flex items-center justify-between mb-12">
          <div className="flex items-center space-x-3">
            <div className="bg-emerald-400 p-2 rounded-xl shadow-lg shadow-emerald-400/20 rotate-12">
              <i className="fa-solid fa-leaf text-xl text-emerald-950"></i>
            </div>
            <h1 className="text-2xl font-black tracking-tighter text-white italic">Amarguito</h1>
          </div>
          <button onClick={onClose} className="md:hidden text-emerald-500 hover:text-white">
            <i className="fa-solid fa-xmark text-xl"></i>
          </button>
        </div>

        <nav className="space-y-3">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                if (onClose) onClose();
              }}
              className={`w-full flex items-center space-x-4 px-5 py-4 rounded-[20px] transition-all duration-300 relative group overflow-hidden ${
                activeSection === item.id
                  ? 'bg-emerald-800 text-white shadow-xl shadow-emerald-950/50 scale-[1.02]'
                  : 'text-emerald-400/60 hover:bg-emerald-900/50 hover:text-emerald-100'
              }`}
            >
              <i className={`fa-solid ${item.icon} text-lg transition-transform group-hover:scale-110 ${activeSection === item.id ? 'text-emerald-300' : 'text-emerald-800'}`}></i>
              <span className="font-black uppercase text-[10px] tracking-[0.2em]">{item.label}</span>
              {activeSection === item.id && (
                <div className="absolute right-0 top-0 bottom-0 w-1 bg-emerald-400 rounded-l-full"></div>
              )}
            </button>
          ))}
        </nav>
      </div>

      {/* Widget de Conexión Discreto y Pequeño */}
      <div className="mt-auto p-8">
        <button 
          onClick={handleSyncCheck}
          disabled={isSyncing}
          className="w-full flex items-center gap-3 p-4 bg-emerald-900/20 rounded-[20px] border border-emerald-800/40 hover:bg-emerald-900/40 transition-all group"
        >
           <div className={`w-8 h-8 rounded-lg flex items-center justify-center bg-emerald-800/40 text-emerald-400 group-hover:rotate-12 transition-transform ${isSyncing ? 'animate-pulse' : ''}`}>
              <i className="fa-solid fa-cloud-arrow-up text-xs"></i>
           </div>
           <div className="text-left">
              <p className="text-[8px] font-black uppercase tracking-widest text-emerald-500/60">Cloud Link</p>
              <p className="text-[10px] font-bold text-emerald-100">Sistema Estable</p>
           </div>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
