
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { DataService } from '../services/storage';
import { Sale, Product, Expense, Client } from '../types';
import { generateDashboardReportPDF, generateReceiptPDF, sendWhatsAppReceipt } from '../services/pdfService';

declare const Chart: any;

interface UnifiedMovement {
  id: string;
  date: string;
  concept: string;
  amount: number;
  type: 'INGRESO' | 'EGRESO';
  subType: string;
  originalObject?: Sale | Expense;
}

const formatCurrency = (val: number) => val.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDisplayDate = (dateStr: string) => {
  if (!dateStr) return '--/--/----';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};

const Dashboard: React.FC = () => {
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().split('T')[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0]);
  
  const [allSalesData, setAllSalesData] = useState<Sale[]>([]);
  const [allExpensesData, setAllExpensesData] = useState<Expense[]>([]);
  const [allClients, setAllClients] = useState<Client[]>([]);
  const [filteredSales, setFilteredSales] = useState<Sale[]>([]);
  const [filteredExpenses, setFilteredExpenses] = useState<Expense[]>([]);
  const [unifiedMovements, setUnifiedMovements] = useState<UnifiedMovement[]>([]);
  const [inventory, setInventory] = useState<Product[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<Product[]>([]);
  const [saldoInicial, setSaldoInicial] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const chartRef = useRef<HTMLCanvasElement>(null);
  const chartInstance = useRef<any>(null);

  const loadData = async () => {
    setIsSyncing(true);
    try {
      const [allSales, allInventory, allExpenses, clients, config] = await Promise.all([
        DataService.getSales(),
        DataService.getInventory(),
        DataService.getExpenses(),
        DataService.getClients(),
        DataService.getConfig().catch(() => ({}))
      ]);
      setAllSalesData(allSales || []);
      setInventory(allInventory || []);
      setAllExpensesData(allExpenses || []);
      setAllClients(clients || []);
      
      const lowStock = (allInventory || []).filter(p => p.stock <= p.minStock);
      setLowStockProducts(lowStock);

      if (config && config.saldo_inicial) {
        setSaldoInicial(Number(config.saldo_inicial) || 0);
      }
    } catch (e) {
      console.error("Error cargando dashboard:", e);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    const fSales = allSalesData.filter(sale => sale.date >= dateFrom && sale.date <= dateTo);
    fSales.sort((a, b) => b.id.localeCompare(a.id));
    setFilteredSales(fSales);

    const fExpenses = allExpensesData.filter(ex => ex.date >= dateFrom && ex.date <= dateTo);
    setFilteredExpenses(fExpenses);

    const movements: UnifiedMovement[] = [
      ...fSales.map(s => {
        const isPurchase = (s.type === 'COMPRA' || s.id.startsWith('CMP'));
        return {
          id: s.id,
          date: s.date,
          concept: `${isPurchase ? 'COMPRA STOCK' : 'VENTA'}: ${s.clientName}`,
          amount: s.total,
          type: (isPurchase ? 'EGRESO' : 'INGRESO') as 'INGRESO' | 'EGRESO',
          subType: s.paymentMethod,
          originalObject: s
        };
      }),
      ...fExpenses.map(e => ({
        id: e.id,
        date: e.date,
        concept: `GASTO CAJA: ${e.concept}`,
        amount: e.amount,
        type: 'EGRESO' as const,
        subType: 'Retiro',
        originalObject: e
      }))
    ];

    movements.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    setUnifiedMovements(movements);
  }, [dateFrom, dateTo, allSalesData, allExpensesData]);

  const topProducts = useMemo(() => {
    const map: Record<string, number> = {};
    filteredSales.filter(s => s.type !== 'COMPRA').forEach(s => {
      (s.items || []).forEach(item => {
        map[item.name] = (map[item.name] || 0) + item.quantity;
      });
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [filteredSales]);

  useEffect(() => {
    if (chartRef.current && filteredSales.length > 0) {
      if (chartInstance.current) chartInstance.current.destroy();
      const salesByDate: Record<string, number> = {};
      filteredSales.filter(s => s.type !== 'COMPRA' && !s.id.startsWith('CMP')).forEach(sale => {
        salesByDate[sale.date] = (salesByDate[sale.date] || 0) + sale.total;
      });
      const labels = Object.keys(salesByDate).sort();
      chartInstance.current = new Chart(chartRef.current, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Ingresos ($)',
            data: labels.map(l => salesByDate[l]),
            borderColor: '#065f46',
            backgroundColor: 'rgba(6, 95, 70, 0.1)',
            fill: true,
            tension: 0.4,
          }]
        },
        options: { 
          responsive: true, 
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, grid: { color: '#f8fafc' }, ticks: { display: false } }, x: { grid: { display: false } } }
        }
      });
    }
  }, [filteredSales]);

  const ingresos = filteredSales
    .filter(s => s.type !== 'COMPRA' && !s.id.startsWith('CMP'))
    .reduce((acc, sale) => acc + (Number(sale.total) || 0), 0);

  const costoVentas = filteredSales
    .filter(s => s.type !== 'COMPRA' && !s.id.startsWith('CMP'))
    .reduce((acc, sale) => acc + (Number(sale.totalCost) || 0), 0);

  const comprasStock = filteredSales
    .filter(s => s.type === 'COMPRA' || s.id.startsWith('CMP'))
    .reduce((acc, sale) => acc + (Number(sale.total) || 0), 0);

  const gastos = filteredExpenses.reduce((acc, ex) => acc + (Number(ex.amount) || 0), 0);
  const utilidadNeta = ingresos - costoVentas - comprasStock - gastos + saldoInicial;

  const handleEditSaldoInicial = async () => {
    const { value: nuevoSaldo } = await (window as any).Swal.fire({
      title: 'Ajuste Saldo Inicial',
      text: 'Ingresa la utilidad traída del sistema anterior:',
      input: 'number',
      inputLabel: 'Saldo Inicial ($)',
      inputValue: saldoInicial,
      showCancelButton: true,
      confirmButtonColor: '#064e3b',
      inputValidator: (value) => {
        if (value === undefined || value === '') return 'Debes ingresar un monto'
      }
    });

    if (nuevoSaldo !== undefined && nuevoSaldo !== null) {
      setIsSyncing(true);
      try {
        await DataService.saveConfig('saldo_inicial', Number(nuevoSaldo));
        setSaldoInicial(Number(nuevoSaldo));
        (window as any).Swal.fire({ title: '¡Actualizado!', icon: 'success', toast: true, position: 'top-end', timer: 2000, showConfirmButton: false });
      } catch (e) {
        (window as any).Swal.fire('Error', 'No se pudo guardar en la nube.', 'error');
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const setRangeToday = () => {
    const today = new Date().toISOString().split('T')[0];
    setDateFrom(today);
    setDateTo(today);
  };

  const handleViewVoucher = (mov: UnifiedMovement) => {
    if (mov.originalObject && 'items' in mov.originalObject) {
      const sale = mov.originalObject as Sale;
      const client = allClients.find(c => c.id === sale.clientId);
      generateReceiptPDF(sale, client);
    } else {
      (window as any).Swal.fire({ title: 'Detalle Retiro', text: `${mov.concept}: $${formatCurrency(mov.amount)}`, icon: 'info' });
    }
  };

  const handleWhatsApp = (mov: UnifiedMovement) => {
    if (mov.originalObject && 'items' in mov.originalObject) {
      const sale = mov.originalObject as Sale;
      const client = allClients.find(c => c.id === sale.clientId);
      sendWhatsAppReceipt(sale, client);
    }
  };

  return (
    <div className="space-y-4 md:space-y-8 pb-24 animate-fadeIn">
      {/* ALERTAS DE STOCK CRÍTICO */}
      {lowStockProducts.length > 0 && (
        <div className="bg-red-50 border border-red-100 rounded-[24px] md:rounded-[32px] p-4 md:p-6 flex items-start gap-4 animate-fadeIn">
          <div className="w-10 h-10 md:w-12 md:h-12 rounded-2xl bg-red-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-red-900/10">
            <i className="fa-solid fa-triangle-exclamation text-lg"></i>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-red-800 mb-2">Notificación: Stock Crítico</p>
            <div className="flex flex-wrap gap-2">
              {lowStockProducts.map(p => (
                <div key={p.id} className="bg-white px-3 py-1.5 rounded-xl border border-red-50 shadow-sm flex items-center gap-2">
                  <span className="text-[10px] font-black text-slate-700 uppercase">{p.name}</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                  <span className="text-[10px] font-black text-red-600">{p.stock} U.</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FILTROS DE FECHA */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 bg-white p-4 md:p-6 rounded-[28px] md:rounded-[40px] shadow-sm border border-slate-50">
        <div className="grid grid-cols-2 flex-1 gap-2">
          <div className="flex-1">
            <p className="text-[7px] md:text-[8px] font-black uppercase text-slate-400 tracking-widest ml-1 mb-1">Desde</p>
            <div className="relative flex items-center h-10 md:h-12 bg-slate-50 rounded-xl px-3 md:px-4 border border-transparent hover:border-emerald-200 transition-all overflow-hidden">
              <i className="fa-solid fa-calendar-day text-emerald-800 text-[10px] md:text-xs mr-2 md:mr-3 pointer-events-none"></i>
              <input 
                type="date" 
                value={dateFrom}
                onClick={(e) => (e.target as any).showPicker?.()}
                onChange={(e) => setDateFrom(e.target.value)}
                className="absolute inset-0 w-full h-full bg-transparent border-none outline-none font-black text-slate-700 text-[10px] md:text-xs pl-8 md:pl-10 cursor-pointer"
              />
            </div>
          </div>
          <div className="flex-1">
            <p className="text-[7px] md:text-[8px] font-black uppercase text-slate-400 tracking-widest ml-1 mb-1">Hasta</p>
            <div className="relative flex items-center h-10 md:h-12 bg-slate-50 rounded-xl px-3 md:px-4 border border-transparent hover:border-emerald-200 transition-all overflow-hidden">
              <i className="fa-solid fa-calendar-check text-emerald-800 text-[10px] md:text-xs mr-2 md:mr-3 pointer-events-none"></i>
              <input 
                type="date" 
                value={dateTo}
                onClick={(e) => (e.target as any).showPicker?.()}
                onChange={(e) => setDateTo(e.target.value)}
                className="absolute inset-0 w-full h-full bg-transparent border-none outline-none font-black text-slate-700 text-[10px] md:text-xs pl-8 md:pl-10 cursor-pointer"
              />
            </div>
          </div>
        </div>
        
        <div className="flex gap-2 h-10 md:h-12">
          <button 
            onClick={setRangeToday}
            className="flex-1 md:flex-none px-4 md:px-6 bg-white text-emerald-800 border border-emerald-100 rounded-xl font-black text-[9px] md:text-[10px] uppercase tracking-widest hover:bg-emerald-50 transition-colors active:scale-95 shadow-sm"
          >
            Hoy
          </button>
          <button 
            onClick={loadData}
            disabled={isSyncing}
            className="flex-1 md:flex-none px-4 md:px-6 bg-emerald-800 text-white rounded-xl font-black text-[9px] md:text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-900/10 active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            {isSyncing ? <i className="fa-solid fa-spinner animate-spin"></i> : <i className="fa-solid fa-rotate"></i>}
            <span>{isSyncing ? 'Sinc.' : 'Actualizar'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 md:gap-6">
        {[
          { label: 'Ingresos', val: ingresos, color: 'emerald' },
          { label: 'Costo CMV', val: costoVentas, color: 'blue' },
          { label: 'Compras', val: comprasStock, color: 'indigo' },
          { label: 'Neto Final', val: utilidadNeta, color: 'emerald-black', action: handleEditSaldoInicial }
        ].map((kpi, i) => (
          <div 
            key={i} 
            onClick={kpi.action}
            className={`p-4 md:p-8 rounded-[24px] md:rounded-[40px] shadow-xl relative overflow-hidden group transition-all ${kpi.action ? 'cursor-pointer hover:scale-[1.02]' : ''} ${kpi.color === 'emerald-black' ? 'bg-emerald-950 text-white' : 'bg-white border border-slate-50'}`}
          >
            <p className={`text-[7px] md:text-[9px] font-black uppercase tracking-widest mb-1 md:mb-2 ${kpi.color === 'emerald-black' ? 'text-emerald-400' : 'text-slate-400'}`}>{kpi.label}</p>
            <h3 className="text-sm md:text-2xl font-black italic tracking-tighter truncate">
              {kpi.val < 0 ? '-' : ''}${formatCurrency(Math.abs(kpi.val))}
            </h3>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-6 md:p-10 rounded-[32px] md:rounded-[48px] shadow-xl border border-slate-50 overflow-hidden">
            <div className="flex justify-between items-center mb-6">
              <h4 className="font-black text-slate-800 text-[10px] uppercase tracking-widest italic">Movimientos</h4>
              <button 
                onClick={() => {
                  generateDashboardReportPDF(
                    dateFrom, 
                    dateTo, 
                    { ingresos, costo: costoVentas, gastos: comprasStock + gastos, neto: utilidadNeta }, 
                    topProducts as any, 
                    lowStockProducts
                  );
                }} 
                className="text-[9px] font-black text-emerald-800 uppercase tracking-widest bg-emerald-50 px-4 py-2 rounded-xl"
              >
                <i className="fa-solid fa-file-pdf mr-2"></i> Reporte
              </button>
            </div>

            <div className="hidden md:block overflow-x-auto custom-scrollbar">
              <table className="w-full text-left">
                <tbody className="divide-y divide-slate-50">
                  {unifiedMovements.slice(0, 15).map(mov => (
                    <tr key={mov.id} className="group hover:bg-slate-50 transition-colors">
                      <td className="py-4">
                         <p className="text-[10px] font-black text-slate-800">{formatDisplayDate(mov.date)}</p>
                         <p className="text-[7px] text-slate-300 font-mono uppercase">{mov.id}</p>
                      </td>
                      <td className="py-4">
                        <p className="text-[10px] font-bold text-slate-800 uppercase truncate max-w-[150px] md:max-w-[180px]">{mov.concept}</p>
                        <p className="text-[7px] font-black text-slate-400 uppercase">{mov.subType}</p>
                      </td>
                      <td className={`py-4 text-right font-black text-sm ${mov.type === 'INGRESO' ? 'text-emerald-600' : 'text-red-500'}`}>
                        {mov.type === 'INGRESO' ? '+' : '-'}${formatCurrency(mov.amount)}
                      </td>
                      <td className="py-4 text-right">
                         <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-all">
                            {mov.type === 'INGRESO' && (
                              <button onClick={() => handleWhatsApp(mov)} className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center"><i className="fa-brands fa-whatsapp"></i></button>
                            )}
                            <button onClick={() => handleViewVoucher(mov)} className="w-8 h-8 rounded-lg bg-slate-50 text-slate-400 flex items-center justify-center"><i className="fa-solid fa-file-invoice-dollar"></i></button>
                         </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden space-y-3">
              {unifiedMovements.slice(0, 10).map(mov => (
                <div key={mov.id} className="bg-slate-50/50 p-4 rounded-[20px] border border-slate-100 flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">{formatDisplayDate(mov.date)}</p>
                    <h5 className="text-[10px] font-black text-slate-800 uppercase truncate max-w-[140px]">{mov.concept}</h5>
                    <p className={`text-[11px] font-black ${mov.type === 'INGRESO' ? 'text-emerald-600' : 'text-red-500'}`}>
                      {mov.type === 'INGRESO' ? '+' : '-'}${formatCurrency(mov.amount)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => handleViewVoucher(mov)} className="w-9 h-9 rounded-xl bg-white text-slate-400 flex items-center justify-center shadow-sm"><i className="fa-solid fa-file-invoice-dollar text-xs"></i></button>
                    {mov.type === 'INGRESO' && (
                      <button onClick={() => handleWhatsApp(mov)} className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm"><i className="fa-brands fa-whatsapp text-xs"></i></button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-emerald-950 p-6 md:p-8 rounded-[32px] shadow-2xl text-white">
            <h4 className="font-black text-emerald-400 text-[10px] uppercase tracking-widest mb-4">Estado de Caja</h4>
            <div className="space-y-3 text-[10px] md:text-xs">
               <div className="flex justify-between border-b border-white/10 pb-2">
                 <span className="text-emerald-500/80 font-black uppercase">Saldo Inicial</span>
                 <span className="font-black text-emerald-400">+${formatCurrency(saldoInicial)}</span>
               </div>
               <div className="flex justify-between border-b border-white/10 pb-2 text-white">
                 <span className="font-black uppercase">Ingresos</span>
                 <span className="font-black">${formatCurrency(ingresos)}</span>
               </div>
               <div className="flex justify-between border-b border-white/10 pb-2 text-red-300">
                 <span className="font-black uppercase">Egresos Totales</span>
                 <span className="font-black">-${formatCurrency(costoVentas + comprasStock + gastos)}</span>
               </div>
               <div className="flex justify-between pt-4">
                 <span className="text-emerald-400 font-black uppercase text-sm italic">Caja Hoy</span>
                 <span className={`text-sm font-black ${utilidadNeta >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>${formatCurrency(utilidadNeta)}</span>
               </div>
            </div>
          </div>

          <div className="bg-white p-6 md:p-8 rounded-[32px] shadow-xl border border-slate-50">
             <h4 className="font-black text-slate-400 text-[10px] uppercase tracking-widest mb-4">Tendencia</h4>
             <div className="h-[150px] md:h-[180px]">
                <canvas ref={chartRef}></canvas>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
