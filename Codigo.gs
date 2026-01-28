/**
 * Amarguito ERP - Backend Logic v4.5
 * Sistema integral de gestión con soporte para Saldo Inicial.
 */

// Mapeo de acciones permitidas para el endpoint doPost
const ACTIONS = {
  'setupDatabase': setupDatabase,
  'getInventoryData': getInventoryData,
  'saveProduct': saveProduct,
  'deleteProduct': deleteProduct,
  'processSale': processSale,
  'processPurchase': processPurchase,
  'processExpense': processExpense,
  'getExpensesData': getExpensesData,
  'getSalesData': getSalesData,
  'getClientsData': getClientsData,
  'addClient': addClient,
  'deleteClient': deleteClient,
  'getConfigData': getConfigData,
  'saveConfig': saveConfig,
  'ping': ping
};

function doGet() {
  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setTitle('Amarguito ERP')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) throw new Error("No se recibieron datos.");
    const request = JSON.parse(e.postData.contents);
    const targetFunction = ACTIONS[request.functionName];
    
    if (typeof targetFunction !== 'function') {
      throw new Error("La función \"" + request.functionName + "\" no está registrada o no existe en el servidor.");
    }
    
    const result = targetFunction.apply(null, request.args || []);
    return ContentService.createTextOutput(JSON.stringify({ success: true, data: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/** 
 * Verifica conexión 
 */
function ping() { 
  try {
    return { name: SpreadsheetApp.getActiveSpreadsheet().getName() }; 
  } catch(e) {
    return { name: "Error de conexión", error: e.message };
  }
}

/** 
 * Inicializa las hojas de la base de datos si no existen 
 */
function setupDatabase() {
  getOrCreateSheet("Inventario");
  getOrCreateSheet("Ventas");
  getOrCreateSheet("Clientes");
  getOrCreateSheet("Gastos");
  getOrCreateSheet("Config");
  return { status: "OK" };
}

/**
 * Obtiene la configuración guardada (incluyendo saldo inicial)
 */
function getConfigData() {
  const sheet = getOrCreateSheet("Config");
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return {};
  const config = {};
  for (let i = 1; i < data.length; i++) {
    config[data[i][0]] = data[i][1];
  }
  return config;
}

/**
 * Guarda un valor de configuración
 */
function saveConfig(key, value) {
  const sheet = getOrCreateSheet("Config");
  const data = sheet.getDataRange().getValues();
  let foundRow = -1;
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === key) {
      foundRow = i + 1;
      break;
    }
  }
  if (foundRow > -1) {
    sheet.getRange(foundRow, 2).setValue(value);
  } else {
    sheet.appendRow([key, value]);
  }
  return true;
}

/** 
 * Gestión de Hojas 
 */
function getOrCreateSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  const configHeaders = {
    "Inventario": ["ID", "Nombre", "Categoría", "Costo", "Precio Venta", "Stock Actual", "Stock Mínimo", "Imagen"],
    "Ventas": ["ID Venta", "Fecha", "ID Cliente", "Cliente", "Detalle Items (JSON)", "Total", "Costo Total", "Método Pago", "Tipo"],
    "Clientes": ["ID", "Nombre", "Apellido", "DNI/CUIT", "WHATSAPP"],
    "Gastos": ["ID Gasto", "Fecha", "Concepto", "Importe"],
    "Config": ["Clave", "Valor"]
  };
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(configHeaders[name]);
    sheet.getRange(1, 1, 1, configHeaders[name].length).setFontWeight("bold").setBackground("#064e3b").setFontColor("white");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getInventoryData() {
  const sheet = getOrCreateSheet("Inventario");
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data.shift();
  return data.map(row => {
    let obj = {};
    headers.forEach((h, i) => { if(h) obj[h] = row[i]; });
    return obj;
  });
}

function saveProduct(product) {
  const sheet = getOrCreateSheet("Inventario");
  const data = sheet.getDataRange().getValues();
  let foundRow = -1;
  const targetId = String(product.id).trim();
  let existingImageUrl = "";
  for(let i = 1; i < data.length; i++) {
    if(String(data[i][0]).trim() === targetId) { 
      foundRow = i + 1; 
      existingImageUrl = data[i][7];
      break; 
    }
  }
  let finalImageUrl = (product.imageUrl && product.imageUrl.length > 5) ? product.imageUrl : existingImageUrl;
  const values = [targetId, product.name, product.category, product.cost, product.price, product.stock, product.minStock, finalImageUrl || ""];
  if(foundRow > -1) { sheet.getRange(foundRow, 1, 1, values.length).setValues([values]); } else { sheet.appendRow(values); }
  return true;
}

function deleteProduct(productId) {
  const sheet = getOrCreateSheet("Inventario");
  const data = sheet.getDataRange().getValues();
  const targetId = String(productId).trim();
  for(let i = 1; i < data.length; i++) { if(String(data[i][0]).trim() === targetId) { sheet.deleteRow(i + 1); return true; } }
  return false;
}

function processSale(sale) { return processMovement(sale, 'VENTA'); }
function processPurchase(purchase) { return processMovement(purchase, 'COMPRA'); }

function processMovement(movement, type) {
  const mainSheet = getOrCreateSheet("Ventas");
  const invSheet = getOrCreateSheet("Inventario");
  mainSheet.appendRow([movement.id, movement.date, movement.clientId, movement.clientName, JSON.stringify(movement.items), movement.total, movement.totalCost, movement.paymentMethod, type]);
  const invData = invSheet.getDataRange().getValues();
  movement.items.forEach(item => {
    for(let i = 1; i < invData.length; i++) {
      if(String(invData[i][0]).trim() === String(item.productId).trim()) {
        let currentStock = Number(invData[i][5]);
        let newStock = type === 'VENTA' ? (currentStock - item.quantity) : (currentStock + item.quantity);
        invSheet.getRange(i + 1, 6).setValue(newStock);
        break;
      }
    }
  });
  return true;
}

function processExpense(expense) {
  const sheet = getOrCreateSheet("Gastos");
  sheet.appendRow([expense.id, expense.date, expense.concept, expense.amount]);
  return true;
}

function getExpensesData() {
  const sheet = getOrCreateSheet("Gastos");
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data.shift();
  return data.map(row => {
    let obj = {};
    headers.forEach((h, i) => { if(h) obj[h] = row[i]; });
    return obj;
  });
}

function getSalesData() {
  const sheet = getOrCreateSheet("Ventas");
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data.shift();
  return data.map(row => {
    let obj = {};
    headers.forEach((h, i) => { if(h) obj[h] = row[i]; });
    return obj;
  });
}

function getClientsData() {
  const sheet = getOrCreateSheet("Clientes");
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data.shift();
  return data.map(row => {
    let obj = {};
    headers.forEach((h, i) => { if(h) obj[h] = row[i]; });
    return obj;
  });
}

function addClient(client) {
  const sheet = getOrCreateSheet("Clientes");
  const data = sheet.getDataRange().getValues();
  let foundRow = -1;
  const targetId = String(client.id).trim();
  for(let i = 1; i < data.length; i++) { if(String(data[i][0]).trim() === targetId) { foundRow = i + 1; break; } }
  const values = [targetId, client.firstName || "", client.lastName || "", client.dni || "-", client.phone || ""];
  if(foundRow > -1) { sheet.getRange(foundRow, 1, 1, values.length).setValues([values]); } else { sheet.appendRow(values); }
  return true;
}

function deleteClient(clientId) {
  const sheet = getOrCreateSheet("Clientes");
  const data = sheet.getDataRange().getValues();
  const targetId = String(clientId).trim();
  for(let i = 1; i < data.length; i++) { if(String(data[i][0]).trim() === targetId) { sheet.deleteRow(i + 1); return true; } }
  return false;
}