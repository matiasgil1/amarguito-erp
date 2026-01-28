
export interface Product {
  id: string;
  name: string;
  category: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  imageUrl?: string;
}

export interface SaleItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface Sale {
  id: string;
  date: string;
  clientId: string;
  clientName: string;
  items: SaleItem[];
  total: number;
  totalCost: number;
  paymentMethod: 'Efectivo' | 'Transferencia' | 'Tarjeta';
  type?: 'VENTA' | 'COMPRA';
}

export interface Expense {
  id: string;
  date: string;
  concept: string;
  amount: number;
}

export interface Client {
  id: string;
  firstName: string;
  lastName: string;
  dni: string;
  phone: string;
}

export enum AppSection {
  DASHBOARD = 'DASHBOARD',
  INVENTORY = 'INVENTORY',
  MOVIMIENTOS = 'MOVIMIENTOS',
  CLIENTS = 'CLIENTS'
}
