
import React, { useState, useEffect, useMemo } from 'react';
import { DataService } from '../services/storage';
import { Client } from '../types';

declare const Swal: any;

const Clients: React.FC = () => {
  const [clients, setClients] = useState<Client[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const fetchClients = async () => {
    setIsSyncing(true);
    try {
      const data = await DataService.getClients();
      setClients(data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => { fetchClients(); }, []);

  const filteredClients = useMemo(() => {
    return clients.filter(c => 
      c.firstName.toLowerCase().includes(searchTerm.toLowerCase()) || 
      c.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.dni.includes(searchTerm) ||
      c.phone.includes(searchTerm)
    );
  }, [clients, searchTerm]);

  useEffect(() => { setCurrentPage(1); }, [searchTerm]);

  const totalPages = Math.ceil(filteredClients.length / itemsPerPage);
  const currentItems = filteredClients.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const openModal = (client: Client | null = null) => {
    setEditingClient(client);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const clientData: Client = {
      id: editingClient ? editingClient.id : `CL-${Date.now()}`,
      firstName: formData.get('firstName') as string,
      lastName: formData.get('lastName') as string,
      dni: formData.get('dni') as string,
      phone: formData.get('phone') as string,
    };

    setIsSyncing(true);
    try {
      await DataService.saveClient(clientData);
      await fetchClients();
      setShowModal(false);
      (window as any).Swal.fire({ title: '¡Guardado!', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
    } catch (e) {
      (window as any).Swal.fire('Error', 'No se pudo guardar.', 'error');
    } finally { setIsSyncing(false); }
  };

  const handleDelete = async (clientId: string) => {
    const result = await (window as any).Swal.fire({
      title: '¿Eliminar?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'No'
    });

    if (result.isConfirmed) {
      setIsSyncing(true);
      try {
        await DataService.deleteClient(clientId);
        await fetchClients();
        (window as any).Swal.fire({ title: 'Eliminado', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
      } finally { setIsSyncing(false); }
    }
  };

  return (
    <div className="space-y-4 md:space-y-8 animate-fadeIn">
      {/* BUSCADOR ADAPTADO */}
      <div className="bg-white p-4 md:p-8 rounded-[28px] md:rounded-[32px] shadow-sm border border-slate-50 flex flex-col md:flex-row items-center gap-4">
        <div className="relative flex-1 w-full">
          <i className="fa-solid fa-magnifying-glass absolute left-5 top-1/2 -translate-y-1/2 text-emerald-800/30"></i>
          <input 
            type="text" 
            placeholder="Buscar..." 
            className="w-full pl-12 pr-6 py-3 md:py-4 bg-slate-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-slate-700 transition-all text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button 
          onClick={() => openModal()}
          className="w-full md:w-auto bg-emerald-800 text-white px-8 py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl shadow-emerald-900/20 active:scale-95"
        >
          <i className="fa-solid fa-user-plus mr-2"></i> Nuevo
        </button>
      </div>

      <div className="relative min-h-[300px]">
        {isSyncing && (
           <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] z-20 flex flex-col items-center justify-center rounded-[32px]">
              <div className="w-10 h-10 border-4 border-emerald-800 border-t-transparent rounded-full animate-spin"></div>
           </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 md:gap-4">
          {currentItems.map(c => (
            <div key={c.id} className="bg-white p-4 md:p-6 rounded-[24px] md:rounded-[32px] shadow-sm border border-slate-50 flex flex-col items-center text-center">
               <div className="bg-emerald-50 w-12 h-12 md:w-16 md:h-16 rounded-2xl md:rounded-3xl flex items-center justify-center text-emerald-800 font-black text-sm md:text-xl mb-3 md:mb-4">
                  {c.firstName[0]}{c.lastName[0]}
               </div>
               <div className="flex-1 w-full min-w-0">
                  <h4 className="font-black text-slate-800 uppercase text-[9px] md:text-xs truncate mb-1">{c.firstName} {c.lastName}</h4>
                  <div className="flex items-center justify-center gap-1 md:gap-2 py-1.5 px-3 bg-slate-50 rounded-lg mb-3">
                    <i className="fa-solid fa-whatsapp text-emerald-500 text-[8px] md:text-[10px]"></i>
                    <span className="text-[8px] md:text-[10px] font-bold text-slate-600 truncate">{c.phone}</span>
                  </div>
               </div>
               <div className="flex w-full gap-1.5">
                  <button onClick={() => openModal(c)} className="flex-1 py-2 rounded-lg bg-slate-50 text-blue-600 active:bg-blue-600 active:text-white transition-all text-[9px] font-black uppercase"><i className="fa-solid fa-pen"></i></button>
                  <button onClick={() => handleDelete(c.id)} className="flex-1 py-2 rounded-lg bg-slate-50 text-red-500 active:bg-red-500 active:text-white transition-all text-[9px] font-black uppercase"><i className="fa-solid fa-trash"></i></button>
               </div>
            </div>
          ))}
        </div>
      </div>

      {/* PAGINACIÓN COMPACTA PARA MÓVIL */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 py-6">
          <button 
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="w-10 h-10 rounded-xl bg-white border border-slate-100 flex items-center justify-center text-slate-400 disabled:opacity-30"
          >
            <i className="fa-solid fa-chevron-left"></i>
          </button>
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
             Pág. {currentPage} / {totalPages}
          </span>
          <button 
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages}
            className="w-10 h-10 rounded-xl bg-white border border-slate-100 flex items-center justify-center text-slate-400 disabled:opacity-30"
          >
            <i className="fa-solid fa-chevron-right"></i>
          </button>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center p-0 md:p-6 bg-emerald-950/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-t-[40px] md:rounded-[40px] shadow-2xl w-full max-w-md overflow-hidden animate-slideInUp md:animate-zoomIn">
            <div className="p-8 md:p-10">
              <div className="flex justify-between items-center mb-8 md:mb-10">
                <h3 className="text-xl md:text-2xl font-black italic tracking-tighter text-slate-800 uppercase">{editingClient ? 'Editar' : 'Nuevo'}</h3>
                <button onClick={() => setShowModal(false)} className="w-10 h-10 md:w-12 md:h-12 bg-slate-50 rounded-full flex items-center justify-center"><i className="fa-solid fa-xmark"></i></button>
              </div>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-2 gap-3 md:gap-4">
                  <div className="col-span-1">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Nombre</label>
                    <input required name="firstName" defaultValue={editingClient?.firstName} className="w-full px-5 py-3 md:py-4 bg-slate-50 rounded-xl outline-none font-bold text-slate-800 text-sm" />
                  </div>
                  <div className="col-span-1">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Apellido</label>
                    <input required name="lastName" defaultValue={editingClient?.lastName} className="w-full px-5 py-3 md:py-4 bg-slate-50 rounded-xl outline-none font-bold text-slate-800 text-sm" />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2 block">WhatsApp</label>
                    <input required type="text" name="phone" placeholder="549..." defaultValue={editingClient?.phone} className="w-full px-5 py-3 md:py-4 bg-slate-50 rounded-xl outline-none font-bold text-slate-800 text-sm" />
                  </div>
                </div>
                <button type="submit" disabled={isSyncing} className="w-full py-4 md:py-5 bg-emerald-800 text-white rounded-[20px] md:rounded-[24px] font-black uppercase text-[10px] tracking-widest shadow-xl shadow-emerald-900/20 mt-4 active:scale-95 transition-all">
                   {isSyncing ? "Sincronizando..." : "Confirmar"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Clients;
