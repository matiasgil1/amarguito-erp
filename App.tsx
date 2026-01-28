
import React, { useState, useEffect } from 'react';
import { AppSection } from './types';
import { DataService, getIsGasEnv } from './services/storage';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Inventory from './components/Inventory';
import POS from './components/POS';
import Clients from './components/Clients';
import Login from './components/Login';

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem('auth_amarguito') === 'true';
  });
  const [activeSection, setActiveSection] = useState<AppSection>(AppSection.DASHBOARD);
  const [status, setStatus] = useState<'LOADING' | 'READY'>('LOADING');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    const startApp = async () => {
      await new Promise(resolve => setTimeout(resolve, 800));
      try {
        await DataService.init();
      } catch (e) {
        console.warn("Modo offline o externo detectado.");
      }
      setStatus('READY');
    };
    startApp();
  }, []);

  const handleNavigate = (section: AppSection) => {
    setActiveSection(section);
    setIsSidebarOpen(false);
  };

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  if (status === 'LOADING') {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-emerald-950 text-white">
        <div className="relative">
          <div className="w-24 h-24 border-4 border-emerald-800 border-t-emerald-400 rounded-full animate-spin"></div>
          <i className="fa-solid fa-leaf text-3xl text-emerald-400 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"></i>
        </div>
        <div className="mt-8 text-center">
          <h1 className="text-xl font-black tracking-widest uppercase mb-2">Amarguito ERP</h1>
          <p className="text-emerald-500 font-bold text-xs animate-pulse">Sincronizando Cerebro Digital...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#fcfdfe]">
      {/* Overlay para móvil */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-emerald-950/60 backdrop-blur-sm z-40 md:hidden animate-fadeIn"
          onClick={() => setIsSidebarOpen(false)}
        ></div>
      )}

      {/* Sidebar con soporte móvil */}
      <div className={`fixed inset-y-0 left-0 z-50 transform ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0 transition-transform duration-300 ease-out`}>
        <Sidebar activeSection={activeSection} onNavigate={handleNavigate} onClose={() => setIsSidebarOpen(false)} />
      </div>
      
      <main className="flex-1 transition-all duration-300 md:ml-64 p-4 md:p-10">
        <header className="flex flex-row justify-between items-center mb-10 gap-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="md:hidden w-12 h-12 bg-white rounded-2xl shadow-sm border border-slate-100 flex items-center justify-center text-emerald-800"
            >
              <i className="fa-solid fa-bars-staggered text-xl"></i>
            </button>
            <div>
              <h2 className="text-3xl md:text-4xl font-black text-slate-800 tracking-tight">
                {activeSection === AppSection.DASHBOARD && 'Dashboard'}
                {activeSection === AppSection.INVENTORY && 'Inventario'}
                {activeSection === AppSection.MOVIMIENTOS && 'Movimientos'}
                {activeSection === AppSection.CLIENTS && 'Clientes'}
              </h2>
            </div>
          </div>
          
          <button 
            onClick={() => {
              sessionStorage.removeItem('auth_amarguito');
              setIsAuthenticated(false);
            }}
            className="w-10 h-10 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center hover:bg-red-50 hover:text-red-500 transition-all"
            title="Cerrar Sesión"
          >
            <i className="fa-solid fa-power-off"></i>
          </button>
        </header>

        <div className="animate-fadeIn">
          {activeSection === AppSection.DASHBOARD && <Dashboard />}
          {activeSection === AppSection.INVENTORY && <Inventory />}
          {activeSection === AppSection.MOVIMIENTOS && <POS />}
          {activeSection === AppSection.CLIENTS && <Clients />}
        </div>
      </main>
    </div>
  );
};

export default App;
