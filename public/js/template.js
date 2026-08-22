// Template Rendering Engine
// Generates the HTML for live preview and printing matching the exact 2-page quotation layout

window.QuoteTemplate = {
  formatMoney: function(amount) {
    const num = parseFloat(amount) || 0;
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },

  formatDateToSpanish: function(dateInput) {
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
  },

  escapeHTML: function(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },

  renderDocument: function(quote) {
    const currency = quote.currency || 'MXN';
    const items = quote.items || [];
    const recurring = quote.recurring || [];
    const milestones = quote.milestones || [];
    const requirements = quote.requirements || [];

    const totalHours = items.reduce((sum, item) => sum + (parseFloat(item.hours) || 0), 0);
    const totalAmount = items.reduce((sum, item) => sum + ((parseFloat(item.hours) || 0) * (parseFloat(item.rate) || 0)), 0);

    const issueDateDisplay = quote.issueDateFormatted || this.formatDateToSpanish(quote.issueDate);

    // Items table rows
    const itemsRowsHTML = items.map(item => {
      const hrs = parseFloat(item.hours) || 0;
      const rate = parseFloat(item.rate) || 0;
      const sub = hrs * rate;
      return `
        <tr>
          <td class="col-dev-module">${this.escapeHTML(item.name)}</td>
          <td class="col-dev-hours">${hrs} hrs</td>
          <td class="col-dev-rate">$${this.formatMoney(rate)}</td>
          <td class="col-dev-subtotal">$${this.formatMoney(sub)} ${currency}</td>
        </tr>
      `;
    }).join('');

    // Recurring Table
    let recurringHTML = '';
    if (recurring && recurring.length > 0) {
      const recRows = recurring.map(r => `
        <tr>
          <td class="rec-concept-col">${this.escapeHTML(r.name)}</td>
          <td class="rec-total-col">$${this.formatMoney(r.amount)} ${currency} ${this.escapeHTML(r.period || 'Mensual')}</td>
        </tr>
      `).join('');

      recurringHTML = `
        <div style="margin-top: 20px;">
          <table class="template-table">
            <thead>
              <tr>
                <th class="rec-concept-col">Concepto</th>
                <th class="rec-total-col">Total</th>
              </tr>
            </thead>
            <tbody>
              ${recRows}
            </tbody>
          </table>
        </div>
      `;
    }

    // Milestones List (Page 2)
    const milestonesHTML = milestones.map((m, idx) => {
      const pct = parseFloat(m.percentage) || 0;
      const amount = (totalAmount * pct) / 100;
      return `
        <li class="milestone-entry">
          <strong>${idx + 1}. ${this.escapeHTML(m.name || `${pct}%`)} ($${this.formatMoney(amount)} ${currency}):</strong>
          ${this.escapeHTML(m.description || '')}
        </li>
      `;
    }).join('');

    // Requirements List (Page 2)
    const requirementsHTML = requirements.map(r => {
      const descLines = (r.description || '').split('\n').filter(l => l.trim().length > 0);
      let subItemsHTML = '';
      if (descLines.length > 1 && descLines.some(l => l.includes(':'))) {
        subItemsHTML = `<ul class="sub-req-list">` +
          descLines.map(line => {
            const colonIdx = line.indexOf(':');
            if (colonIdx > -1) {
              const label = line.substring(0, colonIdx);
              const val = line.substring(colonIdx + 1);
              return `<li><strong>${this.escapeHTML(label)}:</strong>${this.escapeHTML(val)}</li>`;
            }
            return `<li>${this.escapeHTML(line)}</li>`;
          }).join('') +
        `</ul>`;
      } else {
        subItemsHTML = `<span style="display:inline;">${this.escapeHTML(r.description || '')}</span>`;
      }

      return `
        <li class="req-item-block">
          <strong>${this.escapeHTML(r.title)}:</strong>
          ${subItemsHTML}
        </li>
      `;
    }).join('');

    return `
      <div class="quote-document">
        <!-- PAGE 1 -->
        <div class="pdf-page page-1">
          <div class="doc-header">
            <h1 class="doc-title">COTIZACIÓN.</h1>
            <div class="doc-serial">${this.escapeHTML(quote.serial || '')}</div>
            <div class="doc-meta">Fecha de Emisión: <strong>${this.escapeHTML(issueDateDisplay)}</strong></div>
            <div class="doc-meta">Vigencia: <strong>${this.escapeHTML(quote.validity || '30 días.')}</strong></div>
          </div>

          <div class="parties-layout">
            <div class="party-box">
              <div class="party-header-tag">PRESTA SERVICIO:</div>
              <div class="party-info">
                <div class="party-name-highlight">${this.escapeHTML(quote.provider?.name || '')}</div>
                ${quote.provider?.phone ? `<div>Contacto: ${this.escapeHTML(quote.provider.phone)}</div>` : ''}
                ${quote.provider?.email ? `<div>Correo: ${this.escapeHTML(quote.provider.email)}</div>` : ''}
                ${quote.provider?.location ? `<div>Ubicación: ${this.escapeHTML(quote.provider.location)}</div>` : ''}
              </div>
            </div>

            <div class="party-box">
              <div class="party-header-tag">CLIENTE</div>
              <div class="party-info">
                <div class="party-name-highlight">${this.escapeHTML(quote.client?.name || '')}</div>
                ${quote.client?.representative ? `<div>Representante: ${this.escapeHTML(quote.client.representative)}</div>` : ''}
                ${quote.client?.phone ? `<div>Contacto: ${this.escapeHTML(quote.client.phone)}</div>` : ''}
                ${quote.client?.email ? `<div>Correo: ${this.escapeHTML(quote.client.email)}</div>` : ''}
              </div>
            </div>
          </div>

          <!-- Items Table -->
          <table class="template-table">
            <thead>
              <tr>
                <th class="col-dev-module">Módulo Tecnológico</th>
                <th class="col-dev-hours">Horas</th>
                <th class="col-dev-rate">Tarifa / Hr</th>
                <th class="col-dev-subtotal">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${itemsRowsHTML}
              <tr class="table-total-row">
                <td>Total</td>
                <td>${totalHours} hrs</td>
                <td>—</td>
                <td>$${this.formatMoney(totalAmount)} ${currency}</td>
              </tr>
            </tbody>
          </table>

          <!-- Recurring Table -->
          ${recurringHTML}
        </div>

        <!-- PAGE 2 -->
        <div class="pdf-page page-2 page-break">
          <div class="page2-title">TÉRMINOS COMERCIALES Y CONDICIONES DE OPERACIÓN</div>

          ${milestones.length > 0 ? `
            <div class="section-heading">Esquema de Liquidación de Desarrollo (Hitos de Pago)</div>
            <ul class="milestones-container">
              ${milestonesHTML}
            </ul>
          ` : ''}

          ${requirements.length > 0 ? `
            <div class="section-heading">Requerimientos Obligatorios de Inicio</div>
            ${quote.requirementsIntro ? `<p class="req-intro-text">${this.escapeHTML(quote.requirementsIntro)}</p>` : ''}
            <ul class="req-main-list">
              ${requirementsHTML}
            </ul>
          ` : ''}

          ${quote.engineeringCycle ? `
            <div class="section-heading">Ciclo de Documentación de Ingeniería</div>
            <p class="eng-cycle-text">${this.escapeHTML(quote.engineeringCycle)}</p>
          ` : ''}
        </div>
      </div>
    `;
  }
};
