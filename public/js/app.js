// Main Application Logic

let appState = {
  currentView: 'dashboard', // 'dashboard' | 'editor'
  quotes: [],
  packages: [],
  settings: {},
  currentQuote: null,
  isEditing: false
};

// Default empty quote structure
function createDefaultQuote() {
  const today = new Date().toISOString().split('T')[0];
  const provider = appState.settings.provider || {
    name: '',
    phone: '',
    email: '',
    location: ''
  };

  return {
    id: '',
    serial: '',
    issueDate: today,
    issueDateFormatted: '',
    validity: appState.settings.defaultValidity || '30 días.',
    status: 'Borrador',
    currency: appState.settings.defaultCurrency || 'MXN',
    provider: { ...provider },
    client: {
      name: '',
      representative: '',
      phone: '',
      email: ''
    },
    items: [
      { id: '1', name: 'Setup y Arquitectura', hours: 3, rate: 250 },
      { id: '2', name: 'Desarrollo Frontend', hours: 8, rate: 250 },
      { id: '3', name: 'Desarrollo Backend', hours: 6, rate: 250 },
      { id: '4', name: 'Pruebas y Revisión', hours: 3, rate: 250 }
    ],
    recurring: [
      { id: 'r1', name: 'Mantenimiento Operativo', amount: 1500, period: 'Mensual' }
    ],
    milestones: [
      {
        percentage: 50,
        name: '50% de Anticipo',
        description: 'Pago obligatorio requerido para el bloqueo de horas de ingeniería en agenda, estructuración lógica de la base de datos y apertura del cronograma técnico.'
      },
      {
        percentage: 25,
        name: '25% en Fase de Pruebas Beta',
        description: 'Liquidado de manera obligatoria al entregar el sitio web completamente funcional en un entorno privado.'
      },
      {
        percentage: 25,
        name: '25% contra Liberación / Go-Live',
        description: 'Cobro final contra la migración al dominio oficial de producción, vinculación de credenciales comerciales en vivo y apertura pública del canal digital.'
      }
    ],
    requirementsIntro: 'Para dar estricto cumplimiento a los tiempos de entrega pactados y evitar vicios ocultos en el software, el cliente se compromete a entregar al momento de cubrir el anticipo:',
    requirements: [
      {
        title: 'Identidad Visual',
        description: 'Logotipo de la empresa en alta resolución (preferiblemente en formato SVG o PNG sin fondo) y la paleta de colores preferida (o manual de marca si cuenta con él).'
      },
      {
        title: 'Contenidos y Textos Definitivos (Copywriting)',
        description: 'Presentación / Nosotros: El texto exacto que irá en la sección principal y en el "Acerca de".\nDatos de Ubicación: Dirección física exacta, enlaces a Google Maps (si aplica) y horarios de atención.'
      },
      {
        title: 'Información de Contacto y Destino',
        description: 'Correo electrónico o número de WhatsApp a donde llegarán las notificaciones de los clientes que llenen el formulario.'
      },
      {
        title: 'Material Multimedia',
        description: 'Imágenes, fotografías del equipo/instalaciones o ilustraciones que deban incluirse. Si no cuenta con ellas, se establecerá el uso de imágenes de stock gratuitas como un requerimiento inicial acordado.'
      }
    ],
    engineeringCycle: 'De acuerdo con las políticas profesionales de mitigación de riesgo técnico, los artefactos de software formales correspondientes a la Especificación de Requerimientos de Software (SRS) y la Matriz de Trazabilidad se generarán de manera interna y detallada durante la primera semana del proyecto, posterior a la validación bancaria del primer hito del CapEx.'
  };
}

// Initialization
document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();
  await loadPackages();
  await loadQuotes();
  renderDashboard();
  bindGlobalEvents();
});

// API Calls
async function loadSettings() {
  try {
    const res = await fetch('/api/settings');
    appState.settings = await res.json();
  } catch (e) {
    console.error('Error cargando configuración:', e);
  }
}

async function loadPackages() {
  try {
    const res = await fetch('/api/packages');
    appState.packages = await res.json();
  } catch (e) {
    console.error('Error cargando paquetes:', e);
  }
}

async function loadQuotes() {
  try {
    const res = await fetch('/api/quotes');
    appState.quotes = await res.json();
  } catch (e) {
    console.error('Error cargando cotizaciones:', e);
  }
}

async function fetchNextSerial(date) {
  try {
    const url = date ? `/api/serial/next?date=${encodeURIComponent(date)}` : '/api/serial/next';
    const res = await fetch(url);
    const data = await res.json();
    return data.serial;
  } catch (e) {
    console.error('Error obteniendo folio:', e);
    return 'CT-' + Date.now();
  }
}

// Navigation
function switchView(viewName) {
  appState.currentView = viewName;
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  if (viewName === 'dashboard') {
    renderDashboard();
  }
}

// Dashboard Rendering
function renderDashboard() {
  const tableBody = document.getElementById('quotes-table-body');
  const searchVal = (document.getElementById('search-quotes')?.value || '').toLowerCase();
  const statusFilter = document.getElementById('status-filter')?.value || 'ALL';

  let filtered = appState.quotes.filter(q => {
    const matchesSearch = !searchVal || 
      (q.serial && q.serial.toLowerCase().includes(searchVal)) ||
      (q.client?.name && q.client.name.toLowerCase().includes(searchVal)) ||
      (q.client?.representative && q.client.representative.toLowerCase().includes(searchVal));

    const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Calculate Dashboard Stats
  const totalQuotesCount = appState.quotes.length;
  const approvedCount = appState.quotes.filter(q => q.status === 'Aprobada').length;
  const totalSumMXN = appState.quotes.reduce((acc, q) => {
    const total = (q.items || []).reduce((sum, i) => sum + ((parseFloat(i.hours) || 0) * (parseFloat(i.rate) || 0)), 0);
    return acc + total;
  }, 0);

  document.getElementById('stat-total-count').textContent = totalQuotesCount;
  document.getElementById('stat-approved-count').textContent = approvedCount;
  document.getElementById('stat-total-money').textContent = `$${QuoteTemplate.formatMoney(totalSumMXN)} MXN`;
  document.getElementById('stat-packages-count').textContent = appState.packages.length;

  if (filtered.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; padding: 40px; color: var(--text-muted);">
          No se encontraron cotizaciones. Haz clic en <strong>"Nueva Cotización"</strong> para crear una.
        </td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = filtered.map(q => {
    const totalAmount = (q.items || []).reduce((sum, item) => sum + ((parseFloat(item.hours) || 0) * (parseFloat(item.rate) || 0)), 0);
    const dateFormatted = q.issueDateFormatted || QuoteTemplate.formatDateToSpanish(q.issueDate);
    const badgeClass = getBadgeClass(q.status);

    return `
      <tr>
        <td><strong>${QuoteTemplate.escapeHTML(q.serial || 'Sin Folio')}</strong></td>
        <td>
          <div style="font-weight: 600;">${QuoteTemplate.escapeHTML(q.client?.name || 'Cliente sin nombre')}</div>
          ${q.client?.representative ? `<div style="font-size: 12px; color: var(--text-muted);">${QuoteTemplate.escapeHTML(q.client.representative)}</div>` : ''}
        </td>
        <td>${QuoteTemplate.escapeHTML(dateFormatted)}</td>
        <td><strong>$${QuoteTemplate.formatMoney(totalAmount)}</strong> <span style="font-size: 11px; color: var(--text-muted);">${QuoteTemplate.escapeHTML(q.currency || 'MXN')}</span></td>
        <td><span class="badge ${badgeClass}">${QuoteTemplate.escapeHTML(q.status || 'Borrador')}</span></td>
        <td>
          <div class="action-btns">
            <button class="btn btn-secondary btn-sm" onclick="editQuote('${q.id}')" title="Editar">✏️ Editar</button>
            <button class="btn btn-navy btn-sm" onclick="downloadQuotePDF('${q.id}')" title="Descargar PDF">📄 PDF</button>
            <button class="btn btn-secondary btn-sm" onclick="duplicateQuote('${q.id}')" title="Duplicar">📋</button>
            <button class="btn btn-danger btn-sm" onclick="deleteQuote('${q.id}')" title="Eliminar">🗑️</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function getBadgeClass(status) {
  switch (status) {
    case 'Aprobada': return 'badge-approved';
    case 'Enviada': return 'badge-sent';
    case 'Rechazada': return 'badge-rejected';
    default: return 'badge-draft';
  }
}

// Editor Initiation
async function startNewQuote() {
  appState.currentQuote = createDefaultQuote();
  appState.currentQuote.id = 'q_' + Date.now();
  appState.currentQuote.serial = await fetchNextSerial(appState.currentQuote.issueDate);
  appState.currentQuote.issueDateFormatted = QuoteTemplate.formatDateToSpanish(appState.currentQuote.issueDate);
  appState.isEditing = false;

  populateEditorForm();
  updateLivePreview();
  switchView('editor');
}

function editQuote(quoteId) {
  const quote = appState.quotes.find(q => q.id === quoteId);
  if (!quote) {
    showToast('Cotización no encontrada', 'error');
    return;
  }
  appState.currentQuote = JSON.parse(JSON.stringify(quote));
  appState.isEditing = true;

  populateEditorForm();
  updateLivePreview();
  switchView('editor');
}

// Populate Editor Form from State
function populateEditorForm() {
  const q = appState.currentQuote;
  if (!q) return;

  document.getElementById('editor-heading').textContent = appState.isEditing ? `Editar Cotización ${q.serial}` : 'Nueva Cotización';
  document.getElementById('input-serial').value = q.serial || '';
  document.getElementById('input-issue-date').value = q.issueDate || '';
  document.getElementById('input-validity').value = q.validity || '30 días.';
  document.getElementById('input-status').value = q.status || 'Borrador';
  document.getElementById('input-currency').value = q.currency || 'MXN';

  // Provider
  document.getElementById('input-prov-name').value = q.provider?.name || '';
  document.getElementById('input-prov-phone').value = q.provider?.phone || '';
  document.getElementById('input-prov-email').value = q.provider?.email || '';
  document.getElementById('input-prov-location').value = q.provider?.location || '';

  // Client
  document.getElementById('input-client-name').value = q.client?.name || '';
  document.getElementById('input-client-rep').value = q.client?.representative || '';
  document.getElementById('input-client-phone').value = q.client?.phone || '';
  document.getElementById('input-client-email').value = q.client?.email || '';

  // Items
  renderFormItems();

  // Recurring
  renderFormRecurring();

  // Milestones
  renderFormMilestones();

  // Requirements
  document.getElementById('input-req-intro').value = q.requirementsIntro || '';
  renderFormRequirements();

  // Engineering Cycle
  document.getElementById('input-eng-cycle').value = q.engineeringCycle || '';
}

// Form Items Table Rendering
function renderFormItems() {
  const tbody = document.getElementById('form-items-tbody');
  const items = appState.currentQuote.items || [];
  const currency = appState.currentQuote.currency || 'MXN';

  tbody.innerHTML = items.map((item, idx) => {
    const hrs = parseFloat(item.hours) || 0;
    const rate = parseFloat(item.rate) || 0;
    const sub = hrs * rate;

    return `
      <tr>
        <td>
          <input type="text" class="form-control" value="${QuoteTemplate.escapeHTML(item.name)}" 
                 onchange="updateItemField(${idx}, 'name', this.value)" placeholder="Nombre del Módulo">
        </td>
        <td style="width: 100px;">
          <input type="number" step="0.5" class="form-control" value="${hrs}" 
                 oninput="updateItemField(${idx}, 'hours', this.value)" placeholder="Horas">
        </td>
        <td style="width: 120px;">
          <input type="number" step="10" class="form-control" value="${rate}" 
                 oninput="updateItemField(${idx}, 'rate', this.value)" placeholder="Tarifa">
        </td>
        <td class="item-subtotal-cell">
          $${QuoteTemplate.formatMoney(sub)}
        </td>
        <td style="width: 40px; text-align: center;">
          <button type="button" class="btn btn-danger btn-icon" onclick="removeFormItem(${idx})" title="Eliminar fila">✕</button>
        </td>
      </tr>
    `;
  }).join('');

  // Update total in form
  const totalHrs = items.reduce((sum, item) => sum + (parseFloat(item.hours) || 0), 0);
  const totalAmt = items.reduce((sum, item) => sum + ((parseFloat(item.hours) || 0) * (parseFloat(item.rate) || 0)), 0);

  document.getElementById('form-total-hours').textContent = `${totalHrs} hrs`;
  document.getElementById('form-total-amount').textContent = `$${QuoteTemplate.formatMoney(totalAmt)} ${currency}`;
}

function updateItemField(index, field, value) {
  if (!appState.currentQuote.items[index]) return;
  if (field === 'hours' || field === 'rate') {
    appState.currentQuote.items[index][field] = parseFloat(value) || 0;
  } else {
    appState.currentQuote.items[index][field] = value;
  }
  renderFormItems();
  updateLivePreview();
}

function addFormItem() {
  appState.currentQuote.items.push({
    id: 'item_' + Date.now(),
    name: 'Nuevo Módulo',
    hours: 4,
    rate: 250
  });
  renderFormItems();
  updateLivePreview();
}

function removeFormItem(index) {
  appState.currentQuote.items.splice(index, 1);
  renderFormItems();
  updateLivePreview();
}

// Recurring Table in Form
function renderFormRecurring() {
  const container = document.getElementById('form-recurring-container');
  const recurring = appState.currentQuote.recurring || [];

  container.innerHTML = recurring.map((r, idx) => `
    <div class="dynamic-row-card" style="display: flex; gap: 10px; align-items: center;">
      <div style="flex: 2;">
        <input type="text" class="form-control" value="${QuoteTemplate.escapeHTML(r.name)}"
               placeholder="Concepto (ej. Mantenimiento Operativo)" onchange="updateRecurringField(${idx}, 'name', this.value)">
      </div>
      <div style="flex: 1;">
        <input type="number" class="form-control" value="${r.amount || 0}"
               placeholder="Monto" oninput="updateRecurringField(${idx}, 'amount', this.value)">
      </div>
      <div style="flex: 1;">
        <input type="text" class="form-control" value="${QuoteTemplate.escapeHTML(r.period || 'Mensual')}"
               placeholder="Período (ej. Mensual)" onchange="updateRecurringField(${idx}, 'period', this.value)">
      </div>
      <div>
        <button type="button" class="btn btn-danger btn-icon" onclick="removeRecurringItem(${idx})">✕</button>
      </div>
    </div>
  `).join('');
}

function addRecurringItem() {
  if (!appState.currentQuote.recurring) appState.currentQuote.recurring = [];
  appState.currentQuote.recurring.push({
    id: 'rec_' + Date.now(),
    name: 'Mantenimiento y Soporte',
    amount: 1500,
    period: 'Mensual'
  });
  renderFormRecurring();
  updateLivePreview();
}

function removeRecurringItem(index) {
  appState.currentQuote.recurring.splice(index, 1);
  renderFormRecurring();
  updateLivePreview();
}

function updateRecurringField(index, field, value) {
  if (!appState.currentQuote.recurring[index]) return;
  if (field === 'amount') {
    appState.currentQuote.recurring[index][field] = parseFloat(value) || 0;
  } else {
    appState.currentQuote.recurring[index][field] = value;
  }
  updateLivePreview();
}

// Milestones in Form
function renderFormMilestones() {
  const container = document.getElementById('form-milestones-container');
  const milestones = appState.currentQuote.milestones || [];
  const items = appState.currentQuote.items || [];
  const totalAmt = items.reduce((sum, item) => sum + ((parseFloat(item.hours) || 0) * (parseFloat(item.rate) || 0)), 0);

  container.innerHTML = milestones.map((m, idx) => {
    const pct = parseFloat(m.percentage) || 0;
    const computedAmt = (totalAmt * pct) / 100;

    return `
      <div class="dynamic-row-card">
        <div class="dynamic-row-card-header">
          <strong>Hito #${idx + 1} (${pct}% = $${QuoteTemplate.formatMoney(computedAmt)} ${appState.currentQuote.currency || 'MXN'})</strong>
          <button type="button" class="btn btn-danger btn-sm" onclick="removeMilestone(${idx})">Eliminar</button>
        </div>
        <div class="form-grid-2" style="margin-bottom: 8px;">
          <div class="form-group">
            <label>Porcentaje (%)</label>
            <input type="number" class="form-control" value="${pct}" oninput="updateMilestoneField(${idx}, 'percentage', this.value)">
          </div>
          <div class="form-group">
            <label>Título del Hito</label>
            <input type="text" class="form-control" value="${QuoteTemplate.escapeHTML(m.name || '')}" onchange="updateMilestoneField(${idx}, 'name', this.value)">
          </div>
        </div>
        <div class="form-group">
          <label>Descripción / Condiciones de entrega</label>
          <textarea class="form-control" rows="2" onchange="updateMilestoneField(${idx}, 'description', this.value)">${QuoteTemplate.escapeHTML(m.description || '')}</textarea>
        </div>
      </div>
    `;
  }).join('');
}

function updateMilestoneField(index, field, value) {
  if (!appState.currentQuote.milestones[index]) return;
  if (field === 'percentage') {
    appState.currentQuote.milestones[index][field] = parseFloat(value) || 0;
  } else {
    appState.currentQuote.milestones[index][field] = value;
  }
  renderFormMilestones();
  updateLivePreview();
}

function addMilestone() {
  if (!appState.currentQuote.milestones) appState.currentQuote.milestones = [];
  appState.currentQuote.milestones.push({
    percentage: 25,
    name: '25% Nuevo Hito',
    description: 'Descripción de entrega para este hito.'
  });
  renderFormMilestones();
  updateLivePreview();
}

function removeMilestone(index) {
  appState.currentQuote.milestones.splice(index, 1);
  renderFormMilestones();
  updateLivePreview();
}

function applyMilestonePreset(presetKey) {
  if (presetKey === '50-25-25') {
    appState.currentQuote.milestones = [
      {
        percentage: 50,
        name: '50% de Anticipo',
        description: 'Pago obligatorio requerido para el bloqueo de horas de ingeniería en agenda, estructuración lógica de la base de datos y apertura del cronograma técnico.'
      },
      {
        percentage: 25,
        name: '25% en Fase de Pruebas Beta',
        description: 'Liquidado de manera obligatoria al entregar el sitio web completamente funcional en un entorno privado.'
      },
      {
        percentage: 25,
        name: '25% contra Liberación / Go-Live',
        description: 'Cobro final contra la migración al dominio oficial de producción, vinculación de credenciales comerciales en vivo y apertura pública del canal digital.'
      }
    ];
  } else if (presetKey === '50-50') {
    appState.currentQuote.milestones = [
      {
        percentage: 50,
        name: '50% de Anticipo',
        description: 'Pago de inicio requerido para el bloqueo de agenda, diseño de interfaz y configuración de infraestructura.'
      },
      {
        percentage: 50,
        name: '50% Contra Entrega Final',
        description: 'Liquidado de manera obligatoria previo al pase a producción y entrega de accesos de administración.'
      }
    ];
  } else if (presetKey === '100') {
    appState.currentQuote.milestones = [
      {
        percentage: 100,
        name: '100% de Contado',
        description: 'Pago único de contado al autorizar la cotización para inicio inmediato.'
      }
    ];
  }
  renderFormMilestones();
  updateLivePreview();
}

// Requirements in Form
function renderFormRequirements() {
  const container = document.getElementById('form-requirements-container');
  const reqs = appState.currentQuote.requirements || [];

  container.innerHTML = reqs.map((r, idx) => `
    <div class="dynamic-row-card">
      <div class="dynamic-row-card-header">
        <strong>Requisito #${idx + 1}</strong>
        <button type="button" class="btn btn-danger btn-sm" onclick="removeRequirement(${idx})">Eliminar</button>
      </div>
      <div class="form-group" style="margin-bottom: 8px;">
        <label>Título del Requisito</label>
        <input type="text" class="form-control" value="${QuoteTemplate.escapeHTML(r.title)}" 
               onchange="updateRequirementField(${idx}, 'title', this.value)">
      </div>
      <div class="form-group">
        <label>Detalle / Sub-puntos (usa formato "Subtítulo: detalle" o saltos de línea)</label>
        <textarea class="form-control" rows="3" onchange="updateRequirementField(${idx}, 'description', this.value)">${QuoteTemplate.escapeHTML(r.description || '')}</textarea>
      </div>
    </div>
  `).join('');
}

function addRequirement() {
  if (!appState.currentQuote.requirements) appState.currentQuote.requirements = [];
  appState.currentQuote.requirements.push({
    title: 'Nuevo Requerimiento',
    description: 'Descripción detallada de la información o insumos requeridos.'
  });
  renderFormRequirements();
  updateLivePreview();
}

function removeRequirement(index) {
  appState.currentQuote.requirements.splice(index, 1);
  renderFormRequirements();
  updateLivePreview();
}

function updateRequirementField(index, field, value) {
  if (!appState.currentQuote.requirements[index]) return;
  appState.currentQuote.requirements[index][field] = value;
  updateLivePreview();
}

// Live Preview Update
function updateLivePreview() {
  const previewBox = document.getElementById('preview-render-box');
  if (!previewBox || !appState.currentQuote) return;

  // Gather current form field values into appState.currentQuote
  syncFormToState();

  const renderedHTML = QuoteTemplate.renderDocument(appState.currentQuote);
  previewBox.innerHTML = renderedHTML;
}

function syncFormToState() {
  if (!appState.currentQuote) return;
  const q = appState.currentQuote;

  q.serial = document.getElementById('input-serial')?.value || q.serial;
  q.issueDate = document.getElementById('input-issue-date')?.value || q.issueDate;
  q.issueDateFormatted = QuoteTemplate.formatDateToSpanish(q.issueDate);
  q.validity = document.getElementById('input-validity')?.value || q.validity;
  q.status = document.getElementById('input-status')?.value || q.status;
  q.currency = document.getElementById('input-currency')?.value || q.currency;

  q.provider = q.provider || {};
  q.provider.name = document.getElementById('input-prov-name')?.value || q.provider.name;
  q.provider.phone = document.getElementById('input-prov-phone')?.value || q.provider.phone;
  q.provider.email = document.getElementById('input-prov-email')?.value || q.provider.email;
  q.provider.location = document.getElementById('input-prov-location')?.value || q.provider.location;

  q.client = q.client || {};
  q.client.name = document.getElementById('input-client-name')?.value || q.client.name;
  q.client.representative = document.getElementById('input-client-rep')?.value || q.client.representative;
  q.client.phone = document.getElementById('input-client-phone')?.value || q.client.phone;
  q.client.email = document.getElementById('input-client-email')?.value || q.client.email;

  q.requirementsIntro = document.getElementById('input-req-intro')?.value || q.requirementsIntro;
  q.engineeringCycle = document.getElementById('input-eng-cycle')?.value || q.engineeringCycle;
}

// Global Event Listeners
function bindGlobalEvents() {
  // Search & Filter in Dashboard
  document.getElementById('search-quotes')?.addEventListener('input', renderDashboard);
  document.getElementById('status-filter')?.addEventListener('change', renderDashboard);

  // Form Inputs live sync
  const inputsToSync = [
    'input-serial', 'input-issue-date', 'input-validity', 'input-status', 'input-currency',
    'input-prov-name', 'input-prov-phone', 'input-prov-email', 'input-prov-location',
    'input-client-name', 'input-client-rep', 'input-client-phone', 'input-client-email',
    'input-req-intro', 'input-eng-cycle'
  ];

  inputsToSync.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        syncFormToState();
        updateLivePreview();
      });
    }
  });

  // Date change also updates serial suggestion if desired
  document.getElementById('input-issue-date')?.addEventListener('change', async (e) => {
    if (!appState.isEditing) {
      const newSerial = await fetchNextSerial(e.target.value);
      document.getElementById('input-serial').value = newSerial;
      appState.currentQuote.serial = newSerial;
    }
    syncFormToState();
    updateLivePreview();
  });
}

// Save Quote
async function saveCurrentQuote() {
  syncFormToState();
  const q = appState.currentQuote;

  if (!q.client?.name && !q.client?.representative) {
    showToast('Por favor especifica al menos el nombre del cliente o empresa', 'error');
  }

  try {
    let url = '/api/quotes';
    let method = 'POST';

    if (appState.isEditing && q.id) {
      url = `/api/quotes/${q.id}`;
      method = 'PUT';
    }

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(q)
    });

    const data = await res.json();
    if (data.success) {
      showToast(`Cotización ${q.serial} guardada con éxito`, 'success');
      await loadQuotes();
      switchView('dashboard');
    } else {
      showToast('Error al guardar: ' + (data.error || 'Desconocido'), 'error');
    }
  } catch (e) {
    console.error('Error guardando:', e);
    showToast('Error de conexión al guardar la cotización', 'error');
  }
}

// Duplicate Quote
async function duplicateQuote(id) {
  try {
    const res = await fetch(`/api/quotes/${id}/duplicate`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      showToast(`Cotización duplicada con nuevo folio: ${data.quote.serial}`, 'success');
      await loadQuotes();
      renderDashboard();
    }
  } catch (e) {
    showToast('Error al duplicar cotización', 'error');
  }
}

// Delete Quote
async function deleteQuote(id) {
  if (!confirm('¿Estás seguro de que deseas eliminar esta cotización?')) return;
  try {
    const res = await fetch(`/api/quotes/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
      showToast('Cotización eliminada', 'success');
      await loadQuotes();
      renderDashboard();
    }
  } catch (e) {
    showToast('Error al eliminar', 'error');
  }
}

// Download PDF directly from Backend Puppeteer
async function downloadQuotePDF(id) {
  showToast('Generando PDF con Puppeteer...', 'success');
  const url = `/api/quotes/${id}/pdf`;
  window.open(url, '_blank');
}

// Download PDF directly from Current Form Editor without saving first
async function downloadCurrentQuotePDF() {
  syncFormToState();
  showToast('Generando PDF...', 'success');
  try {
    const res = await fetch('/api/quotes/render-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(appState.currentQuote)
    });
    
    if (!res.ok) throw new Error('Error en el servidor al generar PDF');
    
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `Cotizacion-${appState.currentQuote.serial || 'preview'}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
    showToast('PDF descargado con éxito', 'success');
  } catch (e) {
    console.error(e);
    showToast('Error al generar PDF: ' + e.message, 'error');
  }
}

// Print Quote using Browser Print
function printCurrentQuote() {
  syncFormToState();
  updateLivePreview();
  window.print();
}

// Package Manager Modal
function openLoadPackageModal() {
  const container = document.getElementById('modal-packages-list');
  if (!container) return;

  container.innerHTML = appState.packages.map(pkg => `
    <div class="package-item-card" onclick="applyPackage('${pkg.id}')">
      <div>
        <div class="package-item-title">${QuoteTemplate.escapeHTML(pkg.name)}</div>
        <div class="package-item-desc">${QuoteTemplate.escapeHTML(pkg.description || '')}</div>
        <div style="margin-top: 6px; font-size: 12px; color: var(--accent); font-weight: 600;">
          ${(pkg.items || []).length} Módulos • ${(pkg.milestones || []).length} Hitos
        </div>
      </div>
      <button class="btn btn-primary btn-sm">Cargar</button>
    </div>
  `).join('');

  document.getElementById('modal-packages').classList.add('active');
}

function applyPackage(pkgId) {
  const pkg = appState.packages.find(p => p.id === pkgId);
  if (!pkg) return;

  if (confirm(`¿Deseas aplicar la plantilla "${pkg.name}" a esta cotización? (Se reemplazarán los módulos e hitos actuales)`)) {
    if (pkg.items) appState.currentQuote.items = JSON.parse(JSON.stringify(pkg.items));
    if (pkg.recurring) appState.currentQuote.recurring = JSON.parse(JSON.stringify(pkg.recurring));
    if (pkg.milestones) appState.currentQuote.milestones = JSON.parse(JSON.stringify(pkg.milestones));
    if (pkg.requirementsIntro) appState.currentQuote.requirementsIntro = pkg.requirementsIntro;
    if (pkg.requirements) appState.currentQuote.requirements = JSON.parse(JSON.stringify(pkg.requirements));
    if (pkg.engineeringCycle) appState.currentQuote.engineeringCycle = pkg.engineeringCycle;

    populateEditorForm();
    updateLivePreview();
    closeModal('modal-packages');
    showToast(`Plantilla "${pkg.name}" aplicada con éxito`, 'success');
  }
}

function openSavePackageModal() {
  document.getElementById('input-new-pkg-name').value = '';
  document.getElementById('input-new-pkg-desc').value = '';
  document.getElementById('modal-save-package').classList.add('active');
}

async function confirmSavePackage() {
  const name = document.getElementById('input-new-pkg-name').value.trim();
  const desc = document.getElementById('input-new-pkg-desc').value.trim();

  if (!name) {
    showToast('Ingresa un nombre para el paquete', 'error');
    return;
  }

  syncFormToState();
  const newPkg = {
    id: 'pkg_' + Date.now(),
    name: name,
    description: desc,
    items: JSON.parse(JSON.stringify(appState.currentQuote.items || [])),
    recurring: JSON.parse(JSON.stringify(appState.currentQuote.recurring || [])),
    milestones: JSON.parse(JSON.stringify(appState.currentQuote.milestones || [])),
    requirementsIntro: appState.currentQuote.requirementsIntro,
    requirements: JSON.parse(JSON.stringify(appState.currentQuote.requirements || [])),
    engineeringCycle: appState.currentQuote.engineeringCycle
  };

  try {
    const res = await fetch('/api/packages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newPkg)
    });
    const data = await res.json();
    if (data.success) {
      await loadPackages();
      closeModal('modal-save-package');
      showToast(`Paquete "${name}" guardado para futuras cotizaciones`, 'success');
    }
  } catch (e) {
    showToast('Error al guardar paquete', 'error');
  }
}

// Provider Profile & Settings Modal
function openSettingsModal() {
  const prov = appState.settings.provider || {};
  document.getElementById('cfg-prov-name').value = prov.name || '';
  document.getElementById('cfg-prov-phone').value = prov.phone || '';
  document.getElementById('cfg-prov-email').value = prov.email || '';
  document.getElementById('cfg-prov-location').value = prov.location || '';
  document.getElementById('cfg-serial-prefix').value = appState.settings.serialConfig?.prefix || 'CT';
  document.getElementById('cfg-default-currency').value = appState.settings.defaultCurrency || 'MXN';

  document.getElementById('modal-settings').classList.add('active');
}

async function saveSettingsFromModal() {
  const updatedSettings = {
    provider: {
      name: document.getElementById('cfg-prov-name').value,
      phone: document.getElementById('cfg-prov-phone').value,
      email: document.getElementById('cfg-prov-email').value,
      location: document.getElementById('cfg-prov-location').value
    },
    serialConfig: {
      prefix: document.getElementById('cfg-serial-prefix').value || 'CT',
      digits: 2
    },
    defaultCurrency: document.getElementById('cfg-default-currency').value || 'MXN'
  };

  try {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedSettings)
    });
    const data = await res.json();
    if (data.success) {
      appState.settings = data.settings;
      closeModal('modal-settings');
      showToast('Configuración guardada correctamente', 'success');
    }
  } catch (e) {
    showToast('Error al guardar configuración', 'error');
  }
}

// Set current quote provider as default
async function setAsDefaultProvider() {
  syncFormToState();
  if (!appState.currentQuote?.provider) return;

  appState.settings.provider = { ...appState.currentQuote.provider };
  try {
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(appState.settings)
    });
    showToast('Datos del emisor establecidos como predeterminados', 'success');
  } catch (e) {
    showToast('Error al actualizar datos predeterminados', 'error');
  }
}

// Regenerate next serial for current form
async function regenerateSerial() {
  const dateVal = document.getElementById('input-issue-date').value;
  const newSerial = await fetchNextSerial(dateVal);
  document.getElementById('input-serial').value = newSerial;
  appState.currentQuote.serial = newSerial;
  updateLivePreview();
  showToast(`Nuevo número de serie asignado: ${newSerial}`, 'success');
}

// Close Modal helper
function closeModal(modalId) {
  document.getElementById(modalId)?.classList.remove('active');
}

// Toast Alert
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.3s';
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 300);
  }, 3500);
}
