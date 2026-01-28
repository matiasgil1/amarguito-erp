
import React, { useState, useEffect } from 'react';
import { DataService } from '../services/storage';
import { Product, Sale } from '../types';

declare const Swal: any;

const formatCurrency = (val: number) => val.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Inventory: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showRestockModal, setShowRestockModal] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [restockProduct, setRestockProduct] = useState<Product | null>(null);
  const [base64Image, setBase64Image] = useState<string>('');

  const fetchProducts = async () => {
    setIsSyncing(true);
    try {
      const data = await DataService.getInventory();
      setProducts(data || []);
      return data;
    } catch (e) {
      console.error("Error cargando inventario:", e);
      return [];
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => { fetchProducts(); }, []);

  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 300;
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; }
          } else {
            if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.4));
        };
      };
    });
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImage(file);
        setBase64Image(compressed);
      } catch (err) {
        console.error("Error al procesar imagen:", err);
      }
    }
  };

  const openModal = (product: Product | null = null) => {
    setEditingProduct(product);
    setBase64Image(product?.imageUrl || '');
    setShowModal(true);
  };

  const openRestockModal = (product: Product) => {
    setRestockProduct(product);
    setShowRestockModal(true);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const productData: Product = {
      id: editingProduct ? editingProduct.id : `PROD-${Date.now()}`,
      name: formData.get('name') as string,
      category: formData.get('category') as string,
      cost: Number(formData.get('cost')),
      price: Number(formData.get('price')),
      stock: Number(formData.get('stock')),
      minStock: Number(formData.get('minStock')),
      imageUrl: base64Image
    };
    
    setIsSyncing(true);
    try {
      await DataService.saveProduct(productData);
      await fetchProducts();
      setShowModal(false);
      (window as any).Swal.fire({ title: '¡Guardado!', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
    } catch (err: any) {
      // SI HAY ERROR DE RED, VERIFICAMOS SI REALMENTE SE GUARDÓ
      if (err.message === 'NETWORK_ERROR_BUT_MAYBE_SAVED') {
        const freshData = await fetchProducts();
        const savedProduct = freshData.find(p => p.id === productData.id);
        
        // Si el producto está en la lista con los nuevos datos, ignoramos el error de fetch
        if (savedProduct && savedProduct.name === productData.name) {
          setShowModal(false);
          (window as any).Swal.fire({ title: 'Guardado (Sync)', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
          return;
        }
      }
      
      (window as any).Swal.fire({
        title: 'Error de Red',
        text: 'No recibimos confirmación del servidor, pero es posible que se haya guardado. Por favor, refresca el inventario.',
        icon: 'warning',
        confirmButtonColor: '#064e3b'
      });
    } finally { setIsSyncing(false); }
  };

  const handleRestockSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!restockProduct) return;
    
    const formData = new FormData(e.currentTarget);
    const addQty = Number(formData.get('addQty'));
    const newCost = Number(formData.get('newCost'));
    const newPrice = Number(formData.get('newPrice'));

    const { imageUrl, ...restockData } = restockProduct;
    const targetStock = restockProduct.stock + addQty;

    const updatedProduct: any = {
      ...restockData,
      stock: targetStock,
      cost: newCost,
      price: newPrice,
      imageUrl: null 
    };

    setIsSyncing(true);
    try {
      await DataService.saveProduct(updatedProduct);
      await DataService.savePurchase({
        id: `CMP-${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
        clientId: 'PROV',
        clientName: 'Proveedor (Reposición)',
        items: [{ productId: restockProduct.id, name: restockProduct.name, quantity: addQty, unitPrice: newCost, total: addQty * newCost }],
        total: addQty * newCost,
        totalCost: addQty * newCost,
        paymentMethod: 'Efectivo',
        type: 'COMPRA'
      });
      await fetchProducts();
      setShowRestockModal(false);
      (window as any).Swal.fire({ title: '¡Stock Actualizado!', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
    } catch (err: any) {
      if (err.message === 'NETWORK_ERROR_BUT_MAYBE_SAVED') {
        const freshData = await fetchProducts();
        const checkProd = freshData.find(p => p.id === restockProduct.id);
        if (checkProd && checkProd.stock === targetStock) {
          setShowRestockModal(false);
          (window as any).Swal.fire({ title: 'Stock Sincronizado', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
          return;
        }
      }
      (window as any).Swal.fire('Atención', 'Hubo un micro-corte de red. Verifica si el stock se actualizó correctamente.', 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDelete = async (productId: string) => {
    const result = await (window as any).Swal.fire({
      title: '¿Eliminar producto?',
      text: "Esta acción no se puede deshacer.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#064e3b',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'No'
    });

    if (result.isConfirmed) {
      setIsSyncing(true);
      try {
        await DataService.deleteProduct(productId);
        await fetchProducts();
        (window as any).Swal.fire({ title: 'Eliminado', icon: 'success', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
      } catch (e) {
        (window as any).Swal.fire('Error', 'No se pudo eliminar.', 'error');
      } finally { setIsSyncing(false); }
    }
  };

  const filteredProducts = products.filter(p => 
    p.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.category?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <i className="fa-solid fa-magnifying-glass absolute left-4 top-1/2 -translate-y-1/2 text-slate-300"></i>
          <input 
            type="text" 
            placeholder="Buscar en el stock..." 
            className="w-full pl-12 pr-4 py-4 bg-white border border-slate-100 rounded-2xl shadow-sm outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
           <button onClick={fetchProducts} className="flex-1 md:flex-none bg-white p-4 text-emerald-800 rounded-2xl border border-slate-100 shadow-sm"><i className={`fa-solid fa-rotate-right ${isSyncing ? 'animate-spin' : ''}`}></i></button>
           <button onClick={() => openModal()} className="flex-[3] md:flex-none bg-emerald-800 text-white px-6 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-emerald-900/20"><i className="fa-solid fa-plus mr-2"></i> Nuevo</button>
        </div>
      </div>

      <div className="bg-white rounded-[32px] md:rounded-[40px] shadow-sm border border-slate-50 overflow-hidden relative min-h-[400px]">
        {isSyncing && (
          <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] z-20 flex items-center justify-center">
            <div className="w-10 h-10 border-4 border-emerald-800 border-t-transparent rounded-full animate-spin"></div>
          </div>
        )}

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                <th className="px-8 py-6">Producto</th>
                <th className="px-6 py-6">Categoría</th>
                <th className="px-6 py-6 text-right">Venta</th>
                <th className="px-6 py-6 text-center">Stock</th>
                <th className="px-8 py-6 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filteredProducts.map(p => (
                <tr key={p.id} className="group hover:bg-slate-50/50 transition-colors">
                  <td className="px-8 py-5 flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 overflow-hidden border border-slate-100">
                      {p.imageUrl ? <img src={p.imageUrl} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-slate-200"><i className="fa-solid fa-image text-xs"></i></div>}
                    </div>
                    <div>
                      <p className="font-black text-slate-800 text-sm leading-tight uppercase">{p.name}</p>
                      <p className="text-[9px] text-slate-300 font-mono mt-1">{p.id}</p>
                    </div>
                  </td>
                  <td className="px-6 py-5"><span className="px-3 py-1 bg-slate-100 text-slate-500 rounded-lg text-[9px] font-black uppercase">{p.category}</span></td>
                  <td className="px-6 py-5 text-right font-black text-emerald-700 text-sm">${formatCurrency(p.price)}</td>
                  <td className="px-6 py-5 text-center">
                    <span className={`px-4 py-1.5 rounded-full text-[10px] font-black ${p.stock <= p.minStock ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
                      {p.stock} U.
                    </span>
                  </td>
                  <td className="px-8 py-5 text-right space-x-2">
                    <button onClick={() => openRestockModal(p)} className="w-10 h-10 rounded-xl text-emerald-600 hover:bg-emerald-50 transition-colors" title="Reponer Stock"><i className="fa-solid fa-layer-group"></i></button>
                    <button onClick={() => openModal(p)} className="w-10 h-10 rounded-xl text-blue-600 hover:bg-blue-50 transition-colors" title="Editar"><i className="fa-solid fa-pen"></i></button>
                    <button onClick={() => handleDelete(p.id)} className="w-10 h-10 rounded-xl text-red-500 hover:bg-red-50 transition-colors" title="Eliminar"><i className="fa-solid fa-trash-can"></i></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="md:hidden p-4 space-y-4">
          {filteredProducts.map(p => (
            <div key={p.id} className="bg-white border border-slate-100 rounded-[24px] p-4 flex gap-4 items-center shadow-sm">
              <div className="w-16 h-16 rounded-2xl bg-slate-50 overflow-hidden flex-shrink-0">
                 {p.imageUrl ? <img src={p.imageUrl} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-slate-200"><i className="fa-solid fa-image"></i></div>}
              </div>
              <div className="flex-1 min-w-0">
                 <h4 className="text-xs font-black text-slate-800 uppercase truncate leading-tight">{p.name}</h4>
                 <div className="flex items-center gap-2 mt-1">
                    <span className="text-[9px] font-black uppercase text-slate-400">{p.category}</span>
                    <span className={`px-2 py-0.5 rounded-md text-[9px] font-black ${p.stock <= p.minStock ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}`}>STOCK: {p.stock}</span>
                 </div>
              </div>
              <div className="flex gap-1">
                <button onClick={() => openRestockModal(p)} className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center"><i className="fa-solid fa-layer-group text-xs"></i></button>
                <button onClick={() => openModal(p)} className="w-9 h-9 rounded-lg bg-slate-50 text-blue-600 flex items-center justify-center"><i className="fa-solid fa-pen text-xs"></i></button>
                <button onClick={() => handleDelete(p.id)} className="w-9 h-9 rounded-lg bg-slate-50 text-red-500 flex items-center justify-center"><i className="fa-solid fa-trash text-xs"></i></button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center bg-emerald-950/80 backdrop-blur-md p-0 md:p-6 animate-fadeIn">
          <div className="bg-white rounded-t-[40px] md:rounded-[48px] shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto animate-slideInUp md:animate-zoomIn custom-scrollbar">
            <div className="p-8 md:p-10">
              <div className="flex justify-between items-center mb-10">
                <h3 className="text-2xl font-black italic tracking-tighter text-slate-800">{editingProduct ? 'Editar Producto' : 'Nuevo Ingreso'}</h3>
                <button onClick={() => setShowModal(false)} className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center"><i className="fa-solid fa-xmark text-lg"></i></button>
              </div>
              <form onSubmit={handleSave} className="space-y-6">
                <div className="flex justify-center">
                  <div className="relative w-32 h-32 rounded-[32px] bg-slate-50 border-2 border-dashed border-slate-200 flex items-center justify-center overflow-hidden">
                    {base64Image ? <img src={base64Image} className="w-full h-full object-cover" /> : <div className="text-center text-slate-300"><i className="fa-solid fa-camera text-2xl mb-1"></i><p className="text-[8px] font-black uppercase">Foto</p></div>}
                    <input type="file" accept="image/*" onChange={handleImageChange} className="absolute inset-0 opacity-0 cursor-pointer" />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Nombre del Producto</label>
                    <input required name="name" defaultValue={editingProduct?.name} className="w-full px-6 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-800 text-sm focus:ring-2 focus:ring-emerald-500" />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Categoría</label>
                    <select name="category" defaultValue={editingProduct?.category || "Yerba"} className="w-full px-6 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-800 text-sm">
                      {["Mate", "Yerba", "Termo", "Accesorios", "Combos"].map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Stock Mínimo</label>
                    <input required type="number" name="minStock" defaultValue={editingProduct?.minStock || 5} className="w-full px-6 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-800 text-sm" />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Costo ($)</label>
                    <input required type="number" step="0.01" name="cost" defaultValue={editingProduct?.cost} className="w-full px-6 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-800 text-sm" />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">P. Venta ($)</label>
                    <input required type="number" step="0.01" name="price" defaultValue={editingProduct?.price} className="w-full px-6 py-4 bg-emerald-50 rounded-2xl outline-none font-black text-emerald-800 text-sm" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Existencia Actual</label>
                    <input required type="number" name="stock" defaultValue={editingProduct?.stock || 0} className="w-full px-6 py-4 bg-slate-50 rounded-2xl outline-none font-bold text-slate-800 text-sm" />
                  </div>
                </div>
                <button type="submit" disabled={isSyncing} className="w-full py-5 bg-emerald-800 text-white rounded-[28px] font-black uppercase text-xs tracking-widest shadow-xl shadow-emerald-900/20 mt-4">
                  {isSyncing ? 'Sincronizando...' : 'Confirmar Cambios'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {showRestockModal && restockProduct && (
        <div className="fixed inset-0 z-[100] flex items-end md:items-center justify-center bg-emerald-950/80 backdrop-blur-md p-0 md:p-6 animate-fadeIn">
          <div className="bg-white rounded-t-[40px] md:rounded-[48px] shadow-2xl w-full max-w-md animate-slideInUp md:animate-zoomIn overflow-hidden">
            <div className="bg-emerald-800 p-8 md:p-10 text-white">
               <div className="flex justify-between items-start">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-1">Reposición de Stock</p>
                    <h3 className="text-xl md:text-2xl font-black italic tracking-tighter uppercase truncate max-w-[250px]">{restockProduct.name}</h3>
                  </div>
                  <button onClick={() => setShowRestockModal(false)} className="w-10 h-10 bg-white/10 rounded-full flex items-center justify-center"><i className="fa-solid fa-xmark"></i></button>
               </div>
            </div>
            
            <form onSubmit={handleRestockSubmit} className="p-8 md:p-10 space-y-6">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Cantidad a Ingresar</label>
                <div className="relative">
                  <input required type="number" name="addQty" placeholder="0" className="w-full px-6 py-5 bg-slate-50 rounded-2xl outline-none font-black text-slate-800 text-2xl border-b-4 border-emerald-100 focus:border-emerald-500 transition-all" autoFocus />
                  <span className="absolute right-6 top-1/2 -translate-y-1/2 font-black text-slate-300 uppercase text-xs">Unidades</span>
                </div>
                <p className="mt-2 text-[9px] font-bold text-slate-400 uppercase tracking-widest text-right">Stock Actual: {restockProduct.stock} U.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Nuevo Costo ($)</label>
                  <input required type="number" step="0.01" name="newCost" defaultValue={restockProduct.cost} className="w-full px-6 py-4 bg-slate-50 rounded-xl outline-none font-bold text-slate-700 text-sm" />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Nuevo Venta ($)</label>
                  <input required type="number" step="0.01" name="newPrice" defaultValue={restockProduct.price} className="w-full px-6 py-4 bg-emerald-50 rounded-xl outline-none font-black text-emerald-800 text-sm" />
                </div>
              </div>

              <div className="pt-4">
                <button type="submit" disabled={isSyncing} className="w-full py-5 bg-emerald-800 text-white rounded-[24px] font-black uppercase text-xs tracking-widest shadow-xl shadow-emerald-900/20 flex items-center justify-center gap-3">
                  {isSyncing ? <i className="fa-solid fa-spinner animate-spin"></i> : <><i className="fa-solid fa-check"></i> Confirmar Reposición</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
