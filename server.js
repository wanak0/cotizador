require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;

// Supabase Initialization
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
let supabase = null;

if (SUPABASE_URL && SUPABASE_KEY && SUPABASE_URL !== 'https://tu-proyecto.supabase.co') {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
      db: { schema: 'cotizaciones' }
    });
    console.log('✅ Supabase conectado en el esquema: cotizaciones');
  } catch (err) {
    console.error('❌ Error conectando con Supabase:', err.message);
  }
} else {
  console.log('ℹ️  Modo local activo (JSON). Configura SUPABASE_URL y SUPABASE_KEY en .env para usar Supabase.');
}

app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DATA_DIR = path.join(__dirname, 'data');
const QUOTES_FILE = path.join(DATA_DIR, 'quotes.json');
const PACKAGES_FILE = path.join(DATA_DIR, 'packages.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

// Ensure data folder and files exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readJsonFile(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), 'utf8');
      return defaultValue;
    }
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data || '[]');
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
    return defaultValue;
  }
}

function writeJsonFile(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error(`Error writing ${filePath}:`, err);
    return false;
  }
}

// Generate serial number like CT-YYYYMMDD-01
function generateNextSerial(targetDate) {
  const settings = readJsonFile(SETTINGS_FILE, {
    serialConfig: { prefix: 'CT', digits: 2 }
  });
  const prefix = settings.serialConfig?.prefix || 'CT';
  const digits = settings.serialConfig?.digits || 2;

  let dateStr = '';
  if (typeof targetDate === 'string' && targetDate.includes('-')) {
    const parts = targetDate.split('-');
    if (parts.length === 3) {
      dateStr = `${parts[0]}${parts[1].padStart(2, '0')}${parts[2].padStart(2, '0')}`;
    }
  }

  if (!dateStr) {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    dateStr = `${yyyy}${mm}${dd}`;
  }

  const quotes = readJsonFile(QUOTES_FILE, []);
  
  // Find all quotes matching prefix-dateStr-XX
  const pattern = new RegExp(`^${prefix}-${dateStr}-(\\d+)$`, 'i');
  let maxSeq = 0;

  quotes.forEach(q => {
    if (q.serial) {
      const match = q.serial.trim().match(pattern);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxSeq) maxSeq = num;
      }
    }
  });

  const nextSeq = String(maxSeq + 1).padStart(digits, '0');
  return `${prefix}-${dateStr}-${nextSeq}`;
}

// Format date to Spanish text, e.g., "14 de Agosto del 2026"
function formatDateToSpanish(dateInput) {
  if (!dateInput) return '';

  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  if (typeof dateInput === 'string' && dateInput.includes('-')) {
    const parts = dateInput.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d) && m >= 0 && m < 12) {
        return `${d} de ${months[m]} del ${y}`;
      }
    }
  }

  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return dateInput;

  const day = d.getDate();
  const month = months[d.getMonth()];
  const year = d.getFullYear();

  return `${day} de ${month} del ${year}`;
}

// Generate clean HTML for PDF rendering matching the exact template design
function buildQuoteHTML(quote) {
  const currency = quote.currency || 'MXN';
  const items = quote.items || [];
  const recurring = quote.recurring || [];
  const milestones = quote.milestones || [];
  const requirements = quote.requirements || [];

  const totalHours = items.reduce((sum, item) => sum + (parseFloat(item.hours) || 0), 0);
  const totalAmount = items.reduce((sum, item) => sum + ((parseFloat(item.hours) || 0) * (parseFloat(item.rate) || 0)), 0);

  const formatMoney = (amount) => {
    const num = parseFloat(amount) || 0;
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Generate Items Table Rows
  const itemsRowsHTML = items.map(item => {
    const hrs = parseFloat(item.hours) || 0;
    const rate = parseFloat(item.rate) || 0;
    const sub = hrs * rate;
    return `
      <tr>
        <td class="col-module">${escapeHTML(item.name)}</td>
        <td class="col-hours">${hrs} hrs</td>
        <td class="col-rate">$${formatMoney(rate)}</td>
        <td class="col-subtotal">$${formatMoney(sub)} ${currency}</td>
      </tr>
    `;
  }).join('');

  // Generate Recurring Table Rows
  let recurringHTML = '';
  if (recurring && recurring.length > 0) {
    const recRows = recurring.map(r => `
      <tr>
        <td class="col-concept">${escapeHTML(r.name)}</td>
        <td class="col-rec-total">$${formatMoney(r.amount)} ${currency} ${escapeHTML(r.period || 'Mensual')}</td>
      </tr>
    `).join('');

    recurringHTML = `
      <div class="recurring-section">
        <table class="quote-table recurring-table">
          <thead>
            <tr>
              <th class="col-concept">Concepto</th>
              <th class="col-rec-total">Total</th>
            </tr>
          </thead>
          <tbody>
            ${recRows}
          </tbody>
        </table>
      </div>
    `;
  }

  // Generate Milestones HTML
  const milestonesHTML = milestones.map((m, idx) => {
    const pct = parseFloat(m.percentage) || 0;
    const amount = (totalAmount * pct) / 100;
    return `
      <li class="milestone-item">
        <strong>${idx + 1}. ${escapeHTML(m.name || `${pct}%`)} ($${formatMoney(amount)} ${currency}):</strong>
        ${escapeHTML(m.description || '')}
      </li>
    `;
  }).join('');

  // Generate Requirements HTML
  const requirementsHTML = requirements.map(r => {
    const descLines = (r.description || '').split('\n').filter(l => l.trim().length > 0);
    let subItemsHTML = '';
    if (descLines.length > 1 && descLines.some(l => l.includes(':'))) {
      subItemsHTML = `<ul class="sub-requirements">` + 
        descLines.map(line => {
          const colonIdx = line.indexOf(':');
          if (colonIdx > -1) {
            const label = line.substring(0, colonIdx);
            const val = line.substring(colonIdx + 1);
            return `<li><strong>${escapeHTML(label)}:</strong>${escapeHTML(val)}</li>`;
          }
          return `<li>${escapeHTML(line)}</li>`;
        }).join('') + 
      `</ul>`;
    } else {
      subItemsHTML = `<p class="req-description">${escapeHTML(r.description || '')}</p>`;
    }

    return `
      <li class="requirement-item">
        <strong>${escapeHTML(r.title)}:</strong>
        ${subItemsHTML}
      </li>
    `;
  }).join('');

  const issueDateDisplay = quote.issueDateFormatted || formatDateToSpanish(quote.issueDate);

  return `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Cotización - ${escapeHTML(quote.serial || 'CT')}</title>
  <style>
    @page {
      size: letter;
      margin: 22mm 22mm 20mm 22mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13px;
      line-height: 1.5;
      color: #1a1a1a;
      margin: 0;
      padding: 0;
      background-color: #ffffff;
    }
    .page {
      width: 100%;
      background: #ffffff;
      position: relative;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
      padding-top: 10px;
    }

    /* Page 1 Styles */
    .header-section {
      margin-bottom: 24px;
    }
    .main-title {
      font-size: 22px;
      font-weight: 900;
      letter-spacing: 0.5px;
      margin: 0 0 10px 0;
      color: #000000;
    }
    .meta-line {
      font-size: 13px;
      font-weight: 700;
      margin: 2px 0;
      color: #000000;
    }
    .meta-line-normal {
      font-size: 13px;
      font-weight: 500;
      margin: 2px 0;
      color: #222222;
    }
    .meta-line-normal span {
      font-weight: 700;
      color: #000000;
    }

    /* Info Grid (Presta Servicio / Cliente) */
    .parties-grid {
      display: table;
      width: 100%;
      margin-top: 22px;
      margin-bottom: 30px;
    }
    .party-col {
      display: table-cell;
      width: 50%;
      vertical-align: top;
    }
    .party-col:first-child {
      padding-right: 15px;
    }
    .party-col:last-child {
      padding-left: 15px;
    }
    .party-title-box {
      background-color: #f1f5f9;
      padding: 5px 12px;
      font-weight: 800;
      font-size: 12px;
      letter-spacing: 0.5px;
      color: #0b192c;
      margin-bottom: 10px;
    }
    .party-details {
      padding-left: 2px;
      line-height: 1.6;
      font-size: 13px;
      color: #2d3748;
    }
    .party-name {
      font-weight: 700;
      color: #1a1a1a;
      margin-bottom: 2px;
    }

    /* Tables */
    .quote-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 25px;
      font-size: 12.5px;
    }
    .quote-table thead tr {
      background-color: #1d3557 !important;
      color: #ffffff !important;
    }
    .quote-table th {
      padding: 10px 14px;
      text-align: left;
      font-weight: 700;
      font-size: 12px;
      color: #ffffff !important;
      background-color: #1d3557 !important;
      border: none;
    }
    .quote-table th.col-module,
    .quote-table th.col-hours,
    .quote-table th.col-rate,
    .quote-table th.col-subtotal,
    .recurring-table th.col-concept,
    .recurring-table th.col-rec-total {
      color: #ffffff !important;
    }
    .quote-table td {
      padding: 10px 14px;
      border-bottom: 1px solid #e2e8f0;
      color: #2d3748;
    }
    .quote-table tbody tr:last-child td {
      border-bottom: 1px solid #cbd5e1;
    }
    .col-module {
      width: 42%;
    }
    td.col-module {
      font-weight: 700;
      color: #1a1a1a;
    }
    .col-hours {
      width: 16%;
      color: #2d3748;
    }
    .col-rate {
      width: 18%;
      color: #2d3748;
    }
    .col-subtotal {
      width: 24%;
    }
    td.col-subtotal {
      font-weight: 600;
      color: #1a1a1a;
    }

    /* Total row */
    .total-row td {
      background-color: #e9eef5 !important;
      font-weight: 800 !important;
      color: #0b192c !important;
      border-top: 1px solid #cbd5e1 !important;
      border-bottom: none !important;
      padding: 10px 14px;
    }

    /* Recurring Table */
    .recurring-section {
      margin-top: 20px;
    }
    .recurring-table thead tr {
      background-color: #1d3557 !important;
      color: #ffffff !important;
    }
    .recurring-table th {
      padding: 8px 14px;
      font-weight: 700;
      font-size: 12px;
      color: #ffffff !important;
      background-color: #1d3557 !important;
      border: none;
    }
    .recurring-table td {
      padding: 10px 14px;
      border-bottom: 1px solid #e2e8f0;
    }
    .col-concept {
      width: 60%;
    }
    td.col-concept {
      font-weight: 700;
      color: #1a1a1a;
    }
    .col-rec-total {
      width: 40%;
    }
    td.col-rec-total {
      font-weight: 600;
      color: #1a1a1a;
    }

    /* Page 2 Styles */
    .page2-header {
      font-size: 13.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #0b192c;
      margin-bottom: 20px;
    }
    .section-title {
      font-size: 13px;
      font-weight: 800;
      color: #1a1a1a;
      margin-top: 16px;
      margin-bottom: 8px;
    }
    .milestones-list {
      list-style-type: none;
      padding-left: 0;
      margin: 0 0 18px 0;
    }
    .milestone-item {
      margin-bottom: 10px;
      line-height: 1.5;
      font-size: 12px;
      color: #2d3748;
    }
    .milestone-item strong {
      color: #0b192c;
    }

    .requirements-intro {
      font-size: 12px;
      color: #2d3748;
      margin: 0 0 10px 0;
      line-height: 1.5;
    }
    .requirements-list {
      list-style-type: disc;
      padding-left: 20px;
      margin: 0 0 18px 0;
    }
    .requirement-item {
      margin-bottom: 9px;
      line-height: 1.5;
      font-size: 12px;
      color: #2d3748;
    }
    .requirement-item strong {
      color: #0b192c;
    }
    .sub-requirements {
      list-style-type: circle;
      padding-left: 20px;
      margin: 4px 0 4px 0;
    }
    .sub-requirements li {
      margin-bottom: 3px;
    }
    .req-description {
      margin: 2px 0 0 0;
      display: inline;
    }

    .engineering-body {
      font-size: 12px;
      color: #2d3748;
      line-height: 1.5;
      margin: 0;
    }
  </style>
</head>
<body>

  <!-- PAGE 1 -->
  <div class="page page-1">
    <div class="header-section">
      <h1 class="main-title">COTIZACIÓN.</h1>
      <div class="meta-line">${escapeHTML(quote.serial || '')}</div>
      <div class="meta-line-normal">Fecha de Emisión: <span>${escapeHTML(issueDateDisplay)}</span></div>
      <div class="meta-line-normal">Vigencia: <span>${escapeHTML(quote.validity || '30 días.')}</span></div>
    </div>

    <div class="parties-grid">
      <div class="party-col">
        <div class="party-title-box">PRESTA SERVICIO:</div>
        <div class="party-details">
          <div class="party-name">${escapeHTML(quote.provider?.name || '')}</div>
          ${quote.provider?.phone ? `<div>Contacto: ${escapeHTML(quote.provider.phone)}</div>` : ''}
          ${quote.provider?.email ? `<div>Correo: ${escapeHTML(quote.provider.email)}</div>` : ''}
          ${quote.provider?.location ? `<div>Ubicación: ${escapeHTML(quote.provider.location)}</div>` : ''}
        </div>
      </div>

      <div class="party-col">
        <div class="party-title-box">CLIENTE</div>
        <div class="party-details">
          <div class="party-name">${escapeHTML(quote.client?.name || '')}</div>
          ${quote.client?.representative ? `<div>Representante: ${escapeHTML(quote.client.representative)}</div>` : ''}
          ${quote.client?.phone ? `<div>Contacto: ${escapeHTML(quote.client.phone)}</div>` : ''}
          ${quote.client?.email ? `<div>Correo: ${escapeHTML(quote.client.email)}</div>` : ''}
        </div>
      </div>
    </div>

    <!-- Items Table -->
    <table class="quote-table">
      <thead>
        <tr>
          <th class="col-module">Módulo Tecnológico</th>
          <th class="col-hours">Horas</th>
          <th class="col-rate">Tarifa / Hr</th>
          <th class="col-subtotal">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRowsHTML}
        <tr class="total-row">
          <td>Total</td>
          <td>${totalHours} hrs</td>
          <td>—</td>
          <td>$${formatMoney(totalAmount)} ${currency}</td>
        </tr>
      </tbody>
    </table>

    <!-- Recurring Table (Optional) -->
    ${recurringHTML}
  </div>

  <!-- PAGE 2 -->
  <div class="page page-2 page-break">
    <div class="page2-header">TÉRMINOS COMERCIALES Y CONDICIONES DE OPERACIÓN</div>

    ${milestones.length > 0 ? `
      <div class="section-title">Esquema de Liquidación de Desarrollo (Hitos de Pago)</div>
      <ul class="milestones-list">
        ${milestonesHTML}
      </ul>
    ` : ''}

    ${requirements.length > 0 ? `
      <div class="section-title">Requerimientos Obligatorios de Inicio</div>
      ${quote.requirementsIntro ? `<p class="requirements-intro">${escapeHTML(quote.requirementsIntro)}</p>` : ''}
      <ul class="requirements-list">
        ${requirementsHTML}
      </ul>
    ` : ''}

    ${quote.engineeringCycle ? `
      <div class="section-title">Ciclo de Documentación de Ingeniería</div>
      <p class="engineering-body">${escapeHTML(quote.engineeringCycle)}</p>
    ` : ''}
  </div>

</body>
</html>
  `;
}

function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// API Routes

// Helper mappings between JS CamelCase and DB snake_case
function quoteToDb(q) {
  return {
    id: q.id,
    serial: q.serial,
    issue_date: q.issueDate,
    issue_date_formatted: q.issueDateFormatted,
    validity: q.validity,
    status: q.status || 'Borrador',
    currency: q.currency || 'MXN',
    provider: q.provider || {},
    client: q.client || {},
    items: q.items || [],
    recurring: q.recurring || [],
    milestones: q.milestones || [],
    requirements_intro: q.requirementsIntro || null,
    requirements: q.requirements || [],
    engineering_cycle: q.engineeringCycle || null,
    created_at: q.createdAt || new Date().toISOString(),
    updated_at: q.updatedAt || new Date().toISOString()
  };
}

function dbToQuote(row) {
  return {
    id: row.id,
    serial: row.serial,
    issueDate: row.issue_date,
    issueDateFormatted: row.issue_date_formatted,
    validity: row.validity,
    status: row.status,
    currency: row.currency,
    provider: row.provider,
    client: row.client,
    items: row.items,
    recurring: row.recurring,
    milestones: row.milestones,
    requirementsIntro: row.requirements_intro,
    requirements: row.requirements,
    engineeringCycle: row.engineering_cycle,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function packageToDb(p) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    currency: p.currency || 'MXN',
    items: p.items || [],
    recurring: p.recurring || [],
    milestones: p.milestones || [],
    requirements_intro: p.requirementsIntro || null,
    requirements: p.requirements || [],
    engineering_cycle: p.engineeringCycle || null,
    created_at: p.createdAt || new Date().toISOString(),
    updated_at: p.updatedAt || new Date().toISOString()
  };
}

function dbToPackage(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    currency: row.currency,
    items: row.items,
    recurring: row.recurring,
    milestones: row.milestones,
    requirementsIntro: row.requirements_intro,
    requirements: row.requirements,
    engineeringCycle: row.engineering_cycle,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// Data Access Layer (Supabase + Local fallback)
async function getQuotes() {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('quotes').select('*').order('created_at', { ascending: false });
      if (!error && data) {
        return data.map(dbToQuote);
      }
      console.warn('Supabase getQuotes warning, usando respaldo local:', error?.message);
    } catch (e) {
      console.warn('Supabase getQuotes exception:', e.message);
    }
  }
  return readJsonFile(QUOTES_FILE, []);
}

async function getQuoteById(id) {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('quotes').select('*').eq('id', id).single();
      if (!error && data) {
        return dbToQuote(data);
      }
    } catch (e) {
      console.warn('Supabase getQuoteById exception:', e.message);
    }
  }
  const quotes = readJsonFile(QUOTES_FILE, []);
  return quotes.find(q => q.id === id);
}

async function saveQuote(quote) {
  if (supabase) {
    try {
      const row = quoteToDb(quote);
      const { error } = await supabase.from('quotes').upsert(row);
      if (error) console.error('Error guardando en Supabase quotes:', error.message);
    } catch (e) {
      console.error('Excepción guardando en Supabase quotes:', e.message);
    }
  }
  // Mantener copia local sincronizada
  const quotes = readJsonFile(QUOTES_FILE, []);
  const idx = quotes.findIndex(q => q.id === quote.id);
  if (idx >= 0) {
    quotes[idx] = quote;
  } else {
    quotes.unshift(quote);
  }
  writeJsonFile(QUOTES_FILE, quotes);
}

async function deleteQuote(id) {
  if (supabase) {
    try {
      const { error } = await supabase.from('quotes').delete().eq('id', id);
      if (error) console.error('Error eliminando de Supabase quotes:', error.message);
    } catch (e) {
      console.error('Excepción eliminando de Supabase quotes:', e.message);
    }
  }
  const quotes = readJsonFile(QUOTES_FILE, []);
  writeJsonFile(QUOTES_FILE, quotes.filter(q => q.id !== id));
}

async function getPackages() {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('packages').select('*').order('name', { ascending: true });
      if (!error && data) {
        return data.map(dbToPackage);
      }
      console.warn('Supabase getPackages warning, usando respaldo local:', error?.message);
    } catch (e) {
      console.warn('Supabase getPackages exception:', e.message);
    }
  }
  return readJsonFile(PACKAGES_FILE, []);
}

async function savePackage(pkg) {
  if (supabase) {
    try {
      const row = packageToDb(pkg);
      const { error } = await supabase.from('packages').upsert(row);
      if (error) console.error('Error guardando en Supabase packages:', error.message);
    } catch (e) {
      console.error('Excepción guardando en Supabase packages:', e.message);
    }
  }
  const packages = readJsonFile(PACKAGES_FILE, []);
  const idx = packages.findIndex(p => p.id === pkg.id);
  if (idx >= 0) {
    packages[idx] = pkg;
  } else {
    packages.push(pkg);
  }
  writeJsonFile(PACKAGES_FILE, packages);
}

async function deletePackage(id) {
  if (supabase) {
    try {
      const { error } = await supabase.from('packages').delete().eq('id', id);
      if (error) console.error('Error eliminando de Supabase packages:', error.message);
    } catch (e) {
      console.error('Excepción eliminando de Supabase packages:', e.message);
    }
  }
  const packages = readJsonFile(PACKAGES_FILE, []);
  writeJsonFile(PACKAGES_FILE, packages.filter(p => p.id !== id));
}

// 1. Generate Next Serial
app.get('/api/serial/next', (req, res) => {
  const date = req.query.date;
  const serial = generateNextSerial(date);
  res.json({ serial });
});

// 2. Get Settings
app.get('/api/settings', (req, res) => {
  const settings = readJsonFile(SETTINGS_FILE, {});
  res.json(settings);
});

// 3. Update Settings
app.put('/api/settings', (req, res) => {
  const currentSettings = readJsonFile(SETTINGS_FILE, {});
  const updated = { ...currentSettings, ...req.body };
  writeJsonFile(SETTINGS_FILE, updated);
  res.json({ success: true, settings: updated });
});

// 4. Get all packages
app.get('/api/packages', async (req, res) => {
  const packages = await getPackages();
  res.json(packages);
});

// 5. Create / Update Package
app.post('/api/packages', async (req, res) => {
  const pkgData = req.body;
  
  if (!pkgData.name) {
    return res.status(400).json({ error: 'Nombre de paquete requerido' });
  }

  if (!pkgData.id) {
    pkgData.id = 'pkg_' + Date.now();
  }

  await savePackage(pkgData);
  res.json({ success: true, package: pkgData });
});

// 6. Delete Package
app.delete('/api/packages/:id', async (req, res) => {
  await deletePackage(req.params.id);
  res.json({ success: true });
});

// 7. Get all quotes
app.get('/api/quotes', async (req, res) => {
  const quotes = await getQuotes();
  res.json(quotes);
});

// 8. Get single quote
app.get('/api/quotes/:id', async (req, res) => {
  const quote = await getQuoteById(req.params.id);
  if (!quote) return res.status(404).json({ error: 'Cotización no encontrada' });
  res.json(quote);
});

// 9. Create quote
app.post('/api/quotes', async (req, res) => {
  const newQuote = req.body;

  newQuote.id = newQuote.id || 'q_' + Date.now();
  if (!newQuote.serial) {
    newQuote.serial = generateNextSerial(newQuote.issueDate);
  }
  newQuote.createdAt = newQuote.createdAt || new Date().toISOString();
  newQuote.updatedAt = new Date().toISOString();

  if (!newQuote.issueDateFormatted && newQuote.issueDate) {
    newQuote.issueDateFormatted = formatDateToSpanish(newQuote.issueDate);
  }

  await saveQuote(newQuote);
  res.status(201).json({ success: true, quote: newQuote });
});

// 10. Update quote
app.put('/api/quotes/:id', async (req, res) => {
  const existing = await getQuoteById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Cotización no encontrada' });

  const updatedQuote = {
    ...existing,
    ...req.body,
    updatedAt: new Date().toISOString()
  };

  if (req.body.issueDate) {
    updatedQuote.issueDateFormatted = formatDateToSpanish(req.body.issueDate);
  }

  await saveQuote(updatedQuote);
  res.json({ success: true, quote: updatedQuote });
});

// 11. Duplicate quote
app.post('/api/quotes/:id/duplicate', async (req, res) => {
  const orig = await getQuoteById(req.params.id);
  if (!orig) return res.status(404).json({ error: 'Cotización no encontrada' });

  const today = new Date().toISOString().split('T')[0];
  const newSerial = generateNextSerial(today);

  const cloned = JSON.parse(JSON.stringify(orig));
  cloned.id = 'q_' + Date.now();
  cloned.serial = newSerial;
  cloned.issueDate = today;
  cloned.issueDateFormatted = formatDateToSpanish(today);
  cloned.status = 'Borrador';
  cloned.createdAt = new Date().toISOString();
  cloned.updatedAt = new Date().toISOString();

  await saveQuote(cloned);
  res.status(201).json({ success: true, quote: cloned });
});

// 12. Delete quote
app.delete('/api/quotes/:id', async (req, res) => {
  await deleteQuote(req.params.id);
  res.json({ success: true });
});

// 13. Generate and stream PDF with Puppeteer
app.get('/api/quotes/:id/pdf', async (req, res) => {
  try {
    const quote = await getQuoteById(req.params.id);
    if (!quote) return res.status(404).json({ error: 'Cotización no encontrada' });

    const html = buildQuoteHTML(quote);

    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'Letter',
      printBackground: true,
      margin: {
        top: '18mm',
        bottom: '18mm',
        left: '20mm',
        right: '20mm'
      }
    });

    await browser.close();

    const fileName = `Cotizacion-${quote.serial || quote.id}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error('Error generating PDF:', err);
    res.status(500).json({ error: 'Error al generar el PDF: ' + err.message });
  }
});

// 14. Render PDF on-the-fly from POST body (useful for live PDF download without saving)
app.post('/api/quotes/render-pdf', async (req, res) => {
  try {
    const quote = req.body;
    const html = buildQuoteHTML(quote);

    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      format: 'Letter',
      printBackground: true,
      margin: {
        top: '18mm',
        bottom: '18mm',
        left: '20mm',
        right: '20mm'
      }
    });

    await browser.close();

    const fileName = `Cotizacion-${quote.serial || 'borrador'}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdfBuffer);
  } catch (err) {
    console.error('Error rendering PDF:', err);
    res.status(500).json({ error: 'Error al generar el PDF: ' + err.message });
  }
});

app.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`  Cotizador Node.js iniciado con éxito!  `);
  console.log(`  URL: http://localhost:${PORT}          `);
  console.log(`=========================================`);
});
