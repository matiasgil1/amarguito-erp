
import React, { useState, useEffect } from 'react';
import { DataService } from '../services/storage';
import { generateReceiptPDF, sendWhatsAppReceipt } from '../services/pdfService';
import { Product, Client, Sale, SaleItem, Expense } from '../types';

declare const Swal: any;

const formatCurrency = (val: number) => val.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const POS: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [cart, setCart] = useState<(SaleItem & { newCost?: number, newPrice?: number })[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('TODOS');
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'Efectivo' | 'Transferencia' | 'Tarjeta'>('Efectivo');
  const [searchTerm, setSearchTerm] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartStep, setCartStep] = useState<1 | 2>(1);
  const [isTypeSelectorOpen, setIsTypeSelectorOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isPurchaseItemModalOpen, setIsPurchaseItemModalOpen] = useState(false);
  const [selectedProductForPurchase, setSelectedProductForPurchase] = useState<Product | null>(null);
  const [currentMode, setCurrentMode] = useState<'VENTA' | 'COMPRA'>('VENTA');

  const categories = ['TODOS', 'Mate', 'Yerba', 'Termo', 'Accesorios', 'Combos'];

  const loadInitialData = async () => {
    try {
      const [prodData, clientData] = await Promise.all([
        DataService.getInventory(),
        DataService.getClients()
      ]);
      setProducts(prodData || []);
      setClients(clientData || []);
    } catch (e) {
      console.error("Error cargando POS:", e);
    }
  };

  useEffect(() => { loadInitialData(); }, []);

  const addToCart = (product: Product) => {
    if (currentMode === 'VENTA') {
      if (product.stock <= 0) {
        (window as any).Swal.fire({ title: 'Sin Stock', icon: 'error', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
        return;
      }
      setCart(prev => {
        const existing = prev.find(item => item.productId === product.id);
        if (existing) {
          if (existing.quantity >= product.stock) return prev;
          return prev.map(item => 
            item.productId === product.id ? { ...item, quantity: item.quantity + 1, total: (item.quantity + 1) * product.price } : item
          );
        }
        return [...prev, { productId: product.id, name: product.name, quantity: 1, unitPrice: product.price, total: product.price }];
      });
      (window as any).Swal.fire({ title: 'Agregado', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 800 });
    } else {
      // Modo COMPRA: Abrir modal para definir precios y cantidad
      setSelectedProductForPurchase(product);
      setIsPurchaseItemModalOpen(true);
    }
  };

  const handlePurchaseItemSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedProductForPurchase) return;

    const formData = new FormData(e.currentTarget);
    const qty = Number(formData.get('qty'));
    const cost = Number(formData.get('cost'));
    const price = Number(formData.get('price'));

    setCart(prev => {
      const existing = prev.find(item => item.productId === selectedProductForPurchase.id);
      if (existing) {
        return prev.map(item => 
          item.productId === selectedProductForPurchase.id 
            ? { ...item, quantity: item.quantity + qty, unitPrice: cost, total: (item.quantity + qty) * cost, newCost: cost, newPrice: price } 
            : item
        );
      }
      return [...prev, { 
        productId: selectedProductForPurchase.id, 
        name: selectedProductForPurchase.name, 
        quantity: qty, 
        unitPrice: cost, 
        total: qty * cost,
        newCost: cost,
        newPrice: price
      }];
    });

    setIsPurchaseItemModalOpen(false);
    setSelectedProductForPurchase(null);
    (window as any).Swal.fire({ title: 'Agregado a Compra', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 1000 });
  };

  const handleModeChange = (mode: 'VENTA' | 'COMPRA') => {
    if (cart.length > 0) {
      (window as any).Swal.fire({
        title: '¿Cambiar modo?',
        text: 'Se vaciará el carrito actual.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#065f46',
        confirmButtonText: 'Sí, cambiar',
        cancelButtonText: 'Cancelar'
      }).then((result: any) => {
        if (result.isConfirmed) {
          setCart([]);
          setCurrentMode(mode);
          setIsTypeSelectorOpen(false);
        }
      });
    } else {
      setCurrentMode(mode);
      setIsTypeSelectorOpen(false);
    }
  };

  const handleExpenseSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const expense: Expense = {
      id: `GS-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      concept: formData.get('concept') as string,
      amount: Number(formData.get('amount'))
    };

    setIsProcessing(true);
    try {
      await DataService.saveExpense(expense);
      setIsExpenseModalOpen(false);
      (window as any).Swal.fire({ title: 'Gasto Registrado', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
    } catch (e) {
      (window as any).Swal.fire('Error', 'No se pudo registrar el gasto.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmTransaction = async () => {
    if (cart.length === 0) return;
    
    const tempCart = [...cart];
    const client = clients.find(c => c.id === selectedClientId);
    const totalVal = cart.reduce((acc, curr) => acc + curr.total, 0);
    
    // Si es venta, calculamos el costo basado en el inventario actual
    // Si es compra, el costo es el precio unitario del carrito
    const totalCostVal = cart.reduce((acc, item) => {
      if (currentMode === 'VENTA') {
        const p = products.find(prod => prod.id === item.productId);
        return acc + ((p?.cost || 0) * item.quantity);
      } else {
        return acc + (item.unitPrice * item.quantity);
      }
    }, 0);

    const transaction: Sale = {
      id: `${currentMode === 'VENTA' ? 'VTA' : 'CMP'}-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      clientId: selectedClientId || 'CF',
      clientName: client ? `${client.firstName} ${client.lastName}` : (currentMode === 'VENTA' ? 'Consumidor Final' : 'Proveedor'),
      items: tempCart.map(({ newCost, newPrice, ...rest }) => rest),
      total: totalVal,
      totalCost: totalCostVal,
      paymentMethod: paymentMethod,
      type: currentMode
    };

    setIsProcessing(true);
    setIsCartOpen(false);
    setCart([]);

    try {
      // Si es compra, actualizamos también los precios maestros de los productos
      if (currentMode === 'COMPRA') {
        for (const item of tempCart) {
          const originalProd = products.find(p => p.id === item.productId);
          if (originalProd && item.newCost !== undefined && item.newPrice !== undefined) {
             const updatedProduct: Product = {
               ...originalProd,
               cost: item.newCost,
               price: item.newPrice,
               stock: originalProd.stock + item.quantity // El backend también lo suma, pero lo enviamos actualizado para consistencia si el backend sobreescribe
             };
             await DataService.saveProduct(updatedProduct);
          }
        }
      }

      const res = currentMode === 'VENTA' ? await DataService.saveSale(transaction) : await DataService.savePurchase(transaction);
      
      if (res) {
        if (currentMode === 'VENTA') {
          generateReceiptPDF(transaction, client);
          if (client && client.phone) {
             const result = await (window as any).Swal.fire({
               title: 'Venta Registrada',
               text: '¿Deseas enviar el comprobante por WhatsApp?',
               icon: 'success',
               showCancelButton: true,
               confirmButtonColor: '#25D366',
               cancelButtonColor: '#64748b',
               confirmButtonText: '<i class="fa-brands fa-whatsapp mr-2"></i> Enviar WhatsApp',
               cancelButtonText: 'Cerrar'
             });
             if (result.isConfirmed) {
               sendWhatsAppReceipt(transaction, client);
             }
          } else {
            (window as any).Swal.fire({ title: 'Operación Exitosa', icon: 'success', toast: true, position: 'top-end', timer: 3000, showConfirmButton: false });
          }
        } else {
          (window as any).Swal.fire({ title: 'Compra Registrada y Precios Actualizados', icon: 'success', toast: true, position: 'top-end', timer: 3000, showConfirmButton: false });
        }
        loadInitialData();
      }
    } catch (e: any) {
      setCart(tempCart);
      (window as any).Swal.fire({ title: 'Error', text: 'No se pudo sincronizar.', icon: 'error' });
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'TODOS' || p.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-4 md:space-y-6 pb-24">
      <div className="sticky top-0 z-30 bg-[#fcfdfe]/80 backdrop-blur-md pb-4 pt-1 space-y-4">
        <div className="flex overflow-x-auto gap-2 py-1 no-scrollbar animate-fadeIn">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2.5 rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all ${
                selectedCategory === cat 
                  ? 'bg-emerald-800 text-white shadow-md' 
                  : 'bg-white text-slate-400 border border-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-col md:flex-row items-center gap-3 bg-white p-3 md:p-6 rounded-[24px] md:rounded-[32px] shadow-sm border border-slate-50">
          <div className="flex-1 relative w-full">
            <i className="fa-solid fa-magnifying-glass absolute left-4 md:left-5 top-1/2 -translate-y-1/2 text-slate-300 text-sm"></i>
            <input 
              type="text" 
              placeholder="Buscar..." 
              className="w-full pl-11 md:pl-12 pr-4 md:pr-6 py-3 md:py-4 bg-slate-50 border-none rounded-xl md:rounded-2xl outline-none font-bold text-slate-700 text-sm focus:ring-4 focus:ring-emerald-500/5"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <button 
              onClick={() => setIsTypeSelectorOpen(true)}
              className="flex-1 md:flex-none bg-emerald-800 text-white px-4 md:px-8 py-3 md:py-4 rounded-xl md:rounded-2xl text-[9px] md:text-[10px] font-black uppercase tracking-widest shadow-lg shadow-emerald-800/20 active:scale-95 transition-transform"
            >
              <i className="fa-solid fa-bolt mr-2"></i> Operación
            </button>
            <button 
               onClick={() => { setIsCartOpen(true); setCartStep(1); }}
               className={`p-3 md:p-4 rounded-xl md:rounded-2xl border-2 transition-all relative active:scale-95 ${cart.length > 0 ? 'bg-emerald-50 border-emerald-500 text-emerald-800' : 'bg-white border-slate-100 text-slate-200'}`}
            >
               <i className="fa-solid fa-receipt text-lg md:text-xl"></i>
               {cart.length > 0 && (
                 <span className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-[8px] font-black border-2 border-white">
                   {cart.length}
                 </span>
               )}
            </button>
          </div>
        </div>
        
        <div className="flex items-center gap-2 px-1">
           <div className={`px-4 py-1.5 rounded-full text-[8px] font-black uppercase tracking-[0.2em] border ${currentMode === 'VENTA' ? 'bg-emerald-50 text-emerald-800 border-emerald-100' : 'bg-blue-50 text-blue-800 border-blue-100'}`}>
              MODO: {currentMode}
           </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 md:gap-6">
        {filteredProducts.map(p => (
          <button 
            key={p.id}
            onClick={() => addToCart(p)}
            className={`bg-white rounded-[24px] md:rounded-[32px] border border-slate-50 shadow-sm overflow-hidden flex flex-col group transition-all active:scale-95 md:hover:shadow-xl md:hover:-translate-y-1 ${currentMode === 'VENTA' && p.stock <= 0 ? 'grayscale opacity-40 cursor-not-allowed' : ''}`}
          >
            <div className="aspect-square bg-slate-50 relative overflow-hidden">
              {p.imageUrl ? (
                <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-100"><i className="fa-solid fa-box text-3xl"></i></div>
              )}
              <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-md px-2 py-0.5 rounded-lg text-[7px] font-black text-slate-900 uppercase border border-white/50">
                STK: {p.stock}
              </div>
            </div>
            <div className="p-3 md:p-5 flex-1 flex flex-col text-left">
              <h4 className="text-[9px] md:text-[11px] font-black text-slate-800 uppercase tracking-tight line-clamp-2 leading-tight mb-2">{p.name}</h4>
              <div className="mt-auto flex justify-between items-center">
                <span className={`text-[11px] md:text-sm font-black italic tracking-tighter ${currentMode === 'VENTA' ? 'text-emerald-800' : 'text-blue-800'}`}>
                  ${formatCurrency(currentMode === 'VENTA' ? p.price : p.cost)}
                </span>
                <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-white text-[8px] ${currentMode === 'VENTA' ? 'bg-emerald-600' : 'bg-blue-600'}`}>
                   <i className="fa-solid fa-plus"></i>
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>

      {isTypeSelectorOpen && (
        <div className="fixed inset-0 z-[110] flex items-end md:items-center justify-center p-0 md:p-6 bg-emerald-950/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-t-[40px] md:rounded-[40px] shadow-2xl w-full max-w-sm overflow-hidden animate-slideInUp md:animate-zoomIn">
            <div className="p-8 space-y-4">
              <h3 className="text-xl font-black text-slate-800 uppercase tracking-tighter italic mb-6">Tipo de Operación</h3>
              
              <button 
                onClick={() => handleModeChange('VENTA')}
                className={`w-full flex items-center justify-between p-6 rounded-[24px] border-2 transition-all ${currentMode === 'VENTA' ? 'bg-emerald-50 border-emerald-600 text-emerald-900' : 'bg-slate-50 border-transparent text-slate-400'}`}
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center"><i className="fa-solid fa-cart-shopping"></i></div>
                  <span className="font-black uppercase text-[10px] tracking-widest">Registrar Venta</span>
                </div>
                {currentMode === 'VENTA' && <i className="fa-solid fa-check"></i>}
              </button>

              <button 
                onClick={() => handleModeChange('COMPRA')}
                className={`w-full flex items-center justify-between p-6 rounded-[24px] border-2 transition-all ${currentMode === 'COMPRA' ? 'bg-blue-50 border-blue-600 text-blue-900' : 'bg-slate-50 border-transparent text-slate-400'}`}
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center"><i className="fa-solid fa-truck-ramp-box"></i></div>
                  <span className="font-black uppercase text-[10px] tracking-widest">Compra de Stock</span>
                </div>
                {currentMode === 'COMPRA' && <i className="fa-solid fa-check"></i>}
              </button>

              <button 
                onClick={() => { setIsTypeSelectorOpen(false); setIsExpenseModalOpen(true); }}
                className="w-full flex items-center justify-between p-6 rounded-[24px] bg-red-50 text-red-900 border-2 border-transparent hover:border-red-600 transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center"><i className="fa-solid fa-hand-holding-dollar"></i></div>
                  <span className="font-black uppercase text-[10px] tracking-widest">Gasto / Retiro</span>
                </div>
              </button>

              <button 
                onClick={() => setIsTypeSelectorOpen(false)}
                className="w-full py-4 text-slate-300 font-black uppercase text-[9px] tracking-widest mt-4"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {isPurchaseItemModalOpen && selectedProductForPurchase && (
        <div className="fixed inset-0 z-[130] flex items-end md:items-center justify-center p-0 md:p-6 bg-blue-950/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-t-[40px] md:rounded-[40px] shadow-2xl w-full max-w-sm overflow-hidden animate-slideInUp md:animate-zoomIn">
            <div className="p-8">
              <h3 className="text-xl font-black text-blue-900 uppercase tracking-tighter italic mb-2">Ingreso de Stock</h3>
              <p className="text-[10px] font-bold text-slate-400 uppercase mb-8">{selectedProductForPurchase.name}</p>
              
              <form onSubmit={handlePurchaseItemSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Cantidad</label>
                    <input required type="number" name="qty" placeholder="0" className="w-full px-5 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-800 text-sm" />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nuevo Costo ($)</label>
                    <input required type="number" step="0.01" name="cost" defaultValue={selectedProductForPurchase.cost} className="w-full px-5 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-800 text-sm" />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nueva Venta ($)</label>
                    <input required type="number" step="0.01" name="price" defaultValue={selectedProductForPurchase.price} className="w-full px-5 py-4 bg-emerald-50 rounded-2xl outline-none font-bold text-emerald-800 text-sm" />
                  </div>
                </div>
                
                <div className="pt-6 flex gap-2">
                  <button type="button" onClick={() => setIsPurchaseItemModalOpen(false)} className="flex-1 py-4 bg-slate-100 text-slate-400 rounded-2xl font-black uppercase text-[9px] tracking-widest">Cancelar</button>
                  <button type="submit" className="flex-[2] py-4 bg-blue-800 text-white rounded-2xl font-black uppercase text-[9px] tracking-widest shadow-xl shadow-blue-900/20 active:scale-95 transition-all">
                    Añadir a Carrito
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {isExpenseModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-end md:items-center justify-center p-0 md:p-6 bg-red-950/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-t-[40px] md:rounded-[40px] shadow-2xl w-full max-w-sm overflow-hidden animate-slideInUp md:animate-zoomIn">
            <div className="p-8">
              <h3 className="text-xl font-black text-red-900 uppercase tracking-tighter italic mb-8">Registrar Gasto</h3>
              <form onSubmit={handleExpenseSubmit} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Concepto</label>
                  <input required name="concept" placeholder="Ej: Pago Delivery, Alquiler..." className="w-full px-5 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-800 text-sm" />
                </div>
                <div className="space-y-2">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Monto ($)</label>
                  <input required type="number" name="amount" placeholder="0.00" className="w-full px-5 py-5 bg-red-50 rounded-2xl outline-none font-black text-red-900 text-2xl border-b-4 border-red-200" />
                </div>
                <div className="pt-6 flex gap-2">
                  <button type="button" onClick={() => setIsExpenseModalOpen(false)} className="flex-1 py-4 bg-slate-100 text-slate-400 rounded-2xl font-black uppercase text-[9px] tracking-widest">Cancelar</button>
                  <button type="submit" disabled={isProcessing} className="flex-[2] py-4 bg-red-600 text-white rounded-2xl font-black uppercase text-[9px] tracking-widest shadow-xl shadow-red-900/20 active:scale-95 transition-all">
                    {isProcessing ? <i className="fa-solid fa-spinner animate-spin"></i> : 'Registrar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {isCartOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end bg-emerald-950/60 backdrop-blur-sm animate-fadeIn">
           <div className="w-full md:max-w-md bg-white h-full flex flex-col animate-slideInRight shadow-2xl">
              <div className={`p-6 md:p-10 text-white shrink-0 ${currentMode === 'VENTA' ? 'bg-emerald-950' : 'bg-blue-950'} relative`}>
                 <div className="flex justify-between items-center">
                    <div>
                       <span className="px-3 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest bg-white/10 mb-2 inline-block">MOVIMIENTOS</span>
                       <h3 className="text-2xl md:text-4xl font-black italic tracking-tighter uppercase">{cartStep === 1 ? 'Carrito' : 'Finalizar'}</h3>
                    </div>
                    <button onClick={() => setIsCartOpen(false)} className="w-10 h-10 md:w-12 md:h-12 bg-white/10 rounded-full flex items-center justify-center active:scale-90"><i className="fa-solid fa-xmark text-lg"></i></button>
                 </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-3 bg-slate-50/50 custom-scrollbar">
                {cartStep === 1 ? (
                  cart.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-200">
                      <i className="fa-solid fa-cart-shopping text-6xl mb-4 opacity-20"></i>
                      <p className="font-black uppercase tracking-widest text-[9px]">Carrito Vacío</p>
                    </div>
                  ) : cart.map(item => (
                    <div key={item.productId} className="flex items-center gap-3 bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
                       <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-black text-slate-800 uppercase tracking-tight truncate mb-1">{item.name}</p>
                          <p className="text-[9px] text-slate-400 font-bold tracking-widest uppercase">${formatCurrency(item.unitPrice)} x {item.quantity}</p>
                       </div>
                       <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-xl border border-slate-100">
                          <button onClick={() => {
                            setCart(prev => prev.map(i => i.productId === item.productId ? {...i, quantity: Math.max(0, i.quantity - 1), total: (i.quantity-1)*i.unitPrice} : i).filter(i => i.quantity > 0));
                          }} className="w-7 h-7 rounded-lg bg-white text-slate-400 font-black shadow-sm">-</button>
                          <span className="w-5 text-center text-[10px] font-black">{item.quantity}</span>
                          <button onClick={() => {
                            if (currentMode === 'VENTA') {
                              const p = products.find(x => x.id === item.productId);
                              if (item.quantity >= (p?.stock || 0)) return;
                            }
                            setCart(prev => prev.map(i => i.productId === item.productId ? {...i, quantity: i.quantity + 1, total: (i.quantity+1)*i.unitPrice} : i));
                          }} className="w-7 h-7 rounded-lg bg-white text-slate-400 font-black shadow-sm">+</button>
                       </div>
                    </div>
                  ))
                ) : (
                  <div className="space-y-6 p-2">
                     <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Cliente</label>
                        <select 
                          className="w-full bg-white border border-slate-100 rounded-xl px-4 py-4 text-xs font-black outline-none"
                          value={selectedClientId}
                          onChange={(e) => setSelectedClientId(e.target.value)}
                        >
                          <option value="">{currentMode === 'VENTA' ? 'Consumidor Final' : 'Proveedor General'}</option>
                          {clients.map(c => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
                        </select>
                     </div>
                     <div className="space-y-2">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Método</label>
                        <div className="grid grid-cols-1 gap-2">
                           {['Efectivo', 'Transferencia', 'Tarjeta'].map(m => (
                             <button key={m} onClick={() => setPaymentMethod(m as any)} className={`flex items-center justify-between px-5 py-5 rounded-[20px] border-2 transition-all ${paymentMethod === m ? 'bg-emerald-50 border-emerald-600 text-emerald-950' : 'bg-white border-slate-50 text-slate-300'}`}>
                                <span className="text-[9px] font-black uppercase tracking-widest">{m}</span>
                                {paymentMethod === m && <i className="fa-solid fa-circle-check text-emerald-600"></i>}
                             </button>
                           ))}
                        </div>
                     </div>
                  </div>
                )}
              </div>

              <div className="p-6 md:p-10 bg-white border-t border-slate-100 shadow-2xl">
                 <div className="flex justify-between items-end mb-6">
                    <div>
                       <p className="text-slate-400 text-[9px] font-black uppercase tracking-widest mb-1">Total Movimiento</p>
                       <p className={`text-4xl font-black italic tracking-tighter ${currentMode === 'VENTA' ? 'text-emerald-950' : 'text-blue-950'}`}>
                          ${formatCurrency(cart.reduce((a,c) => a+c.total, 0))}
                       </p>
                    </div>
                 </div>
                 {cart.length > 0 && (
                   <button 
                     onClick={() => cartStep === 1 ? setCartStep(2) : handleConfirmTransaction()} 
                     disabled={isProcessing}
                     className={`w-full py-5 text-white rounded-[24px] md:rounded-[32px] font-black text-sm shadow-xl transition-all uppercase tracking-widest flex items-center justify-center gap-3 active:scale-95 ${currentMode === 'VENTA' ? 'bg-emerald-800' : 'bg-blue-800'}`}
                   >
                     {isProcessing ? <i className="fa-solid fa-spinner animate-spin"></i> : (cartStep === 1 ? 'Continuar' : 'Confirmar Todo')}
                   </button>
                 )}
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default POS;
