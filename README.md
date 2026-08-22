# 📋 Cotizador Interno en Node.js con Impresión de PDF

Sistema web interno para la elaboración, administración y generación de cotizaciones profesionales en formato PDF con números de serie / folios automáticos, réplica fiel de la plantilla institucional de 2 páginas y soporte completo de personalización y paquetes.

---

## 🚀 Inicio Rápido

### Requisitos
- **Node.js**: v18 o superior
- **NPM**: v9 o superior

### Instalación e Inicio

1. **Instalar dependencias**:
   ```bash
   npm install
   ```

2. **Iniciar el servidor**:
   ```bash
   npm start
   ```

3. **Abrir en el navegador**:
   Visita `http://localhost:3000` en tu navegador.

---

## ✨ Características Principales

### 1. Sistema de Folios y Números de Serie Inteligente
- Formato estructurado estándar: `CT-YYYYMMDD-01` (ej. `CT-20260822-01`).
- Autoincrementable por día o editable manualmente en cualquier momento.
- Botón de regeneración de folio con un solo clic.

### 2. Generación de PDF de Alta Precisión (2 Páginas)
- **Fidelidad al diseño original**:
  - Encabezados azul marino (`#1D3557`), textos contrastados y filas de total sombreadas.
  - Tablas de módulos de desarrollo (horas, tarifas, subtotales autocalculados).
  - Tabla de servicios recurrentes (mantenimiento operativo mensual/anual).
  - Términos comerciales con desglose de hitos de pago (50% anticipo, 25% beta, 25% go-live) y cálculo automático de montos según el total.
  - Requerimientos obligatorios de inicio con viñetas anidadas.
  - Ciclo de documentación de ingeniería (SRS y matriz de trazabilidad).
- **Doble motor de exportación**:
  1. **Descarga directa de PDF en el servidor con Puppeteer**: Genera el archivo binario PDF listo para compartir.
  2. **Impresión nativa del navegador (`window.print()`)**: Estilos `@media print` optimizados para 2 páginas exactas sin cortes indeseados.

### 3. Editor Reactivo y Vista Previa en Vivo
- Edición en tiempo real: Cualquier cambio en horas, tarifas, descripciones o requerimientos se refleja inmediatamente en la vista previa del documento.
- Panel en pantalla dividida (Formulario a la izquierda, Documento físico a la derecha).

### 4. Sistema de Paquetes y Plantillas Reutilizables
- Viene precargado con paquetes:
  - *Desarrollo Web a la Medida (Plantilla Original)*
  - *Landing Page de Alta Conversión*
  - *E-Commerce / Tienda en Línea*
- **Guardar como Paquete**: Permite guardar la cotización actual como una nueva plantilla con un clic para acelerar futuras cotizaciones.

### 5. Historial y Duplicación de Cotizaciones
- Búsqueda en tiempo real por folio, nombre de cliente o representante.
- Filtro por estado: `Borrador`, `Enviada`, `Aprobada`, `Rechazada`.
- **Clonar / Duplicar**: Crea una copia exacta de cualquier cotización asignándole un nuevo número de serie automático.
- Estadísticas del dashboard con monto total acumulado.

---

## 📁 Estructura del Proyecto

```
cotizador/
├── package.json               # Dependencias (express, puppeteer, cors, body-parser)
├── server.js                  # Servidor Express, endpoints REST y Puppeteer PDF
├── README.md                  # Documentación del sistema
├── data/                      # Almacenamiento local persistente (JSON)
│   ├── quotes.json            # Base de datos de cotizaciones
│   ├── packages.json          # Plantillas de paquetes
│   └── settings.json          # Configuración del prestador y folios
└── public/                    # Frontend SPA
    ├── index.html             # Dashboard, editor interactivo y modales
    ├── css/
    │   ├── app.css            # Estilos de la aplicación y controles
    │   └── pdf-template.css   # Estilos CSS de la plantilla del PDF
    └── js/
        ├── template.js        # Motor de renderizado HTML del documento
        └── app.js             # Lógica reactiva, cálculos y eventos
```

---

## ⚙️ Configuración del Emisor

Puedes modificar en cualquier momento los datos del prestador de servicio (nombre, teléfono, correo, ubicación y prefijo de folio) desde el menú **"Configuración"** en la barra superior o guardarlos directamente desde el formulario con el botón *"Guardar como emisor default"*.
