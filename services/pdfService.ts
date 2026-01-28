
import { Sale, Client, Product, Expense } from '../types';

declare const jspdf: any;

const formatCurrency = (val: number) => val.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PRIMARY_GREEN = [6, 95, 70]; // emerald-800

export const generateReceiptPDF = (sale: Sale, client: Client | undefined) => {
  const { jsPDF } = (window as any).jspdf;
  const doc = new jsPDF();

  // Header
  doc.setFillColor(...PRIMARY_GREEN);
  doc.rect(0, 0, 210, 40, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(24);
  doc.text('AMARGUITO', 15, 25);
  doc.setFontSize(10);
  doc.text('Mates y Accesorios de Calidad', 15, 32);

  doc.setFontSize(12);
  doc.text(`Recibo N°: ${sale.id.slice(0, 12)}`, 130, 25);
  doc.text(`Fecha: ${new Date(sale.date).toLocaleDateString()}`, 130, 32);

  // Client Info
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(14);
  doc.text('Detalles del Cliente', 15, 55);
  doc.setFontSize(11);
  doc.text(`Nombre: ${client ? `${client.firstName} ${client.lastName}` : (sale.clientName || 'Consumidor Final')}`, 15, 62);
  doc.text(`DNI/CUIT: ${client ? client.dni : 'N/A'}`, 15, 69);
  doc.text(`WhatsApp: ${client ? client.phone : 'N/A'}`, 15, 76);

  // Payment Method
  doc.text(`Método de Pago: ${sale.paymentMethod}`, 130, 62);

  // Table
  const tableData = (sale.items || []).map(item => [
    item.name,
    item.quantity,
    `$${formatCurrency(item.unitPrice)}`,
    `$${formatCurrency(item.total)}`
  ]);

  (doc as any).autoTable({
    startY: 85,
    head: [['Producto', 'Cant.', 'Precio Unit.', 'Subtotal']],
    body: tableData,
    headStyles: { fillColor: PRIMARY_GREEN },
    foot: [['', '', 'TOTAL', `$${formatCurrency(sale.total)}`]],
    footStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold' }
  });

  // Footer
  const pageHeight = doc.internal.pageSize.height;
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  doc.text('Gracias por elegir Amarguito. ¡Que disfrutes tus mates!', 105, pageHeight - 15, { align: 'center' });

  doc.save(`Recibo_Amarguito_${sale.id.slice(0, 8)}.pdf`);
};

export const sendWhatsAppReceipt = (sale: Sale, client: Client | undefined) => {
  if (!client || !client.phone) {
    (window as any).Swal.fire({
      title: 'Atención',
      text: 'El cliente no tiene un número de teléfono registrado.',
      icon: 'warning',
      confirmButtonColor: '#064e3b'
    });
    return;
  }

  const cleanPhone = client.phone.replace(/\D/g, '');
  const itemsText = sale.items.map(i => `- ${i.quantity}x ${i.name} ($${formatCurrency(i.total)})`).join('%0A');
  
  const message = `Hola ${client.firstName}! 🌱%0A%0A¡Gracias por tu compra en *Amarguito*!%0A%0A*Detalle de tu pedido:*%0A${itemsText}%0A%0A*Total:* $${formatCurrency(sale.total)}%0A*Método:* ${sale.paymentMethod}%0A*ID:* ${sale.id.slice(0,8)}%0A%0A¡Que disfrutes tus mates! 🧉`;
  
  const url = `https://wa.me/${cleanPhone}?text=${message}`;
  window.open(url, '_blank');
};

export const generateDashboardReportPDF = (
  dateFrom: string,
  dateTo: string,
  stats: { ingresos: number; costo: number; gastos: number; neto: number },
  topProducts: [string, any][],
  lowStock: Product[]
) => {
  const { jsPDF } = (window as any).jspdf;
  const doc = new jsPDF();

  // Header background
  doc.setFillColor(...PRIMARY_GREEN);
  doc.rect(0, 0, 210, 50, 'F');

  // Title
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(26);
  doc.text('AMARGUITO ERP', 15, 25);
  doc.setFontSize(12);
  doc.text('REPORTE DE RENDIMIENTO COMERCIAL', 15, 35);
  
  doc.setFontSize(10);
  doc.text(`Período: ${new Date(dateFrom).toLocaleDateString()} - ${new Date(dateTo).toLocaleDateString()}`, 150, 35);

  // Summary Cards
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(16);
  doc.text('Resumen Financiero', 15, 65);
  
  const statsData = [
    ['Concepto', 'Monto ($)'],
    ['Ingresos Totales', `$ ${formatCurrency(stats.ingresos)}`],
    ['Costo de Ventas', `$ ${formatCurrency(stats.costo)}`],
    ['Gastos Operativos', `$ ${formatCurrency(stats.gastos)}`],
    ['Ganancia Neta', `$ ${formatCurrency(stats.neto)}`]
  ];

  (doc as any).autoTable({
    startY: 70,
    head: [statsData[0]],
    body: statsData.slice(1),
    headStyles: { fillColor: PRIMARY_GREEN },
    theme: 'striped'
  });

  // Top Products Table
  doc.setFontSize(16);
  doc.text('Top 5 Productos Más Vendidos', 15, (doc as any).lastAutoTable.finalY + 20);
  
  const topData = topProducts.map(([name, qty], i) => [i + 1, name, qty]);
  (doc as any).autoTable({
    startY: (doc as any).lastAutoTable.finalY + 25,
    head: [['#', 'Producto', 'Unidades']],
    body: topData,
    headStyles: { fillColor: PRIMARY_GREEN },
  });

  // Low Stock Alerts
  if (lowStock.length > 0) {
    doc.setFontSize(16);
    doc.setTextColor(200, 0, 0);
    doc.text('Alertas de Stock Crítico', 15, (doc as any).lastAutoTable.finalY + 20);
    
    const stockData = lowStock.map(p => [p.name, p.stock, p.minStock]);
    (doc as any).autoTable({
      startY: (doc as any).lastAutoTable.finalY + 25,
      head: [['Producto', 'Stock Actual', 'Mínimo Requerido']],
      body: stockData,
      headStyles: { fillColor: [239, 68, 68] }, // Redish
    });
  }

  // Footer info
  const pageHeight = doc.internal.pageSize.height;
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text(`Generado el: ${new Date().toLocaleString()}`, 105, pageHeight - 10, { align: 'center' });

  doc.save(`Reporte_Amarguito_${dateFrom}_al_${dateTo}.pdf`);
};
