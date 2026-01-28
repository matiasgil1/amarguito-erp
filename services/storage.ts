
import { Product, Sale, Client, Expense } from '../types';

declare const google: any;

const GAS_URL = 'https://script.google.com/macros/s/AKfycbw6VgzfS-v5UBQxHOI5sAm4IpT5SRs7ZIvvR6yM0Fp8vvQlbs8XuzWdzetBAfpd6JJHEw/exec';

const normalizeDate = (rawDate: any): string => {
  if (!rawDate) return new Date().toISOString().split('T')[0];
  try {
    const d = new Date(rawDate);
    if (isNaN(d.getTime())) return String(rawDate).split('T')[0];
    return d.toISOString().split('T')[0];
  } catch (e) {
    return String(rawDate).split('T')[0];
  }
};

const safeParseJSON = (str: any) => {
  if (!str) return [];
  if (typeof str !== 'string') return Array.isArray(str) ? str : [];
  try {
    return JSON.parse(str.trim());
  } catch (e) {
    return [];
  }
};

export const getIsGasEnv = (): boolean => {
  return typeof window !== 'undefined' && 
         (window as any).google && 
         (window as any).google.script && 
         (window as any).google.script.run;
};

const run = async (functionName: string, ...args: any[]): Promise<any> => {
  if (getIsGasEnv()) {
    return new Promise((resolve, reject) => {
      try {
        (window as any).google.script.run
          .withSuccessHandler((res: any) => resolve(res))
          .withFailureHandler((err: any) => reject(new Error(err.message || String(err))))
          [functionName](...args);
      } catch (e) {
        reject(e);
      }
    });
  }

  try {
    const response = await fetch(GAS_URL, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      body: JSON.stringify({ functionName, args }),
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = await response.json();
    if (result && result.success === false) throw new Error(result.error || 'Error Servidor');
    return result && result.data !== undefined ? result.data : result;
  } catch (e: any) {
    if (e.message === 'Failed to fetch' || e.name === 'TypeError') {
      throw new Error('NETWORK_ERROR_BUT_MAYBE_SAVED');
    }
    throw e;
  }
};

export const DataService = {
  init: () => run('setupDatabase'),
  checkConnection: () => run('ping'),
  
  getConfig: () => run('getConfigData'),
  saveConfig: (key: string, value: any) => run('saveConfig', key, value),

  getInventory: async (): Promise<Product[]> => {
    try {
      const data = await run('getInventoryData');
      if (!data || !Array.isArray(data)) return [];
      return data.map((item: any) => ({
        id: String(item.ID || item.id || ''),
        name: String(item.Nombre || 'Producto'),
        category: String(item.Categoría || 'General'),
        cost: Number(item.Costo) || 0,
        price: Number(item["Precio Venta"]) || 0,
        stock: Number(item["Stock Actual"]) || 0,
        minStock: Number(item["Stock Mínimo"]) || 0,
        imageUrl: String(item.Imagen || '')
      }));
    } catch (e) { return []; }
  },

  saveProduct: (product: Product) => run('saveProduct', product),
  deleteProduct: (productId: string) => run('deleteProduct', productId),
  
  getSales: async (): Promise<Sale[]> => {
    try {
      const data = await run('getSalesData');
      if (!data || !Array.isArray(data)) return [];
      return data.map((item: any) => {
        const rawType = String(item["Tipo"] || item["type"] || 'VENTA').trim().toUpperCase();
        return {
          id: String(item["ID Venta"] || ''),
          date: normalizeDate(item.Fecha),
          clientId: String(item["ID Cliente"] || 'CF'),
          clientName: String(item.Cliente || 'Consumidor Final'),
          items: safeParseJSON(item["Detalle Items (JSON)"]),
          total: Number(item.Total) || 0,
          totalCost: Number(item["Costo Total"]) || 0,
          paymentMethod: item["Método Pago"] || 'Efectivo',
          type: (rawType === 'COMPRA' || String(item["ID Venta"]).startsWith('CMP')) ? 'COMPRA' : 'VENTA'
        };
      });
    } catch (e) { return []; }
  },

  getExpenses: async (): Promise<Expense[]> => {
    try {
      const data = await run('getExpensesData');
      if (!data || !Array.isArray(data)) return [];
      return data.map((item: any) => ({
        id: String(item["ID Gasto"] || ''),
        date: normalizeDate(item.Fecha),
        concept: String(item.Concepto || ''),
        amount: Number(item.Importe) || 0
      }));
    } catch (e) { return []; }
  },

  saveSale: (sale: Sale) => run('processSale', sale),
  savePurchase: (purchase: Sale) => run('processPurchase', purchase),
  saveExpense: (expense: Expense) => run('processExpense', expense),
  
  getClients: async (): Promise<Client[]> => {
    try {
      const data = await run('getClientsData');
      if (!data || !Array.isArray(data)) return [];
      return data.map((item: any) => ({
        id: String(item.ID || item.id || ''),
        firstName: String(item.Nombre || ''),
        lastName: String(item.Apellido || ''),
        dni: String(item["DNI/CUIT"] || ''),
        phone: String(item["WHATSAPP"] || '')
      }));
    } catch (e) { return []; }
  },

  saveClient: (client: Client) => run('addClient', client),
  deleteClient: (clientId: string) => run('deleteClient', clientId),
};
