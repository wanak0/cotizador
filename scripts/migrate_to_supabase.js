require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY || SUPABASE_URL === 'https://tu-proyecto.supabase.co') {
  console.error('❌ Por favor configura SUPABASE_URL y SUPABASE_KEY en tu archivo .env antes de migrar.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  db: { schema: 'cotizaciones' }
});

const DATA_DIR = path.join(__dirname, '..', 'data');
const QUOTES_FILE = path.join(DATA_DIR, 'quotes.json');
const PACKAGES_FILE = path.join(DATA_DIR, 'packages.json');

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

async function runMigration() {
  console.log('🚀 Iniciando migración a Supabase (Esquema: cotizaciones)...');

  // 1. Migrar Paquetes
  if (fs.existsSync(PACKAGES_FILE)) {
    const packages = JSON.parse(fs.readFileSync(PACKAGES_FILE, 'utf8') || '[]');
    console.log(`📦 Migrando ${packages.length} paquetes...`);
    for (const pkg of packages) {
      const row = packageToDb(pkg);
      const { error } = await supabase.from('packages').upsert(row);
      if (error) {
        console.error(`❌ Error en paquete ${pkg.name}:`, error.message);
      } else {
        console.log(`  ✓ Paquete: ${pkg.name}`);
      }
    }
  }

  // 2. Migrar Cotizaciones
  if (fs.existsSync(QUOTES_FILE)) {
    const quotes = JSON.parse(fs.readFileSync(QUOTES_FILE, 'utf8') || '[]');
    console.log(`📄 Migrando ${quotes.length} cotizaciones...`);
    for (const q of quotes) {
      const row = quoteToDb(q);
      const { error } = await supabase.from('quotes').upsert(row);
      if (error) {
        console.error(`❌ Error en cotización ${q.serial || q.id}:`, error.message);
      } else {
        console.log(`  ✓ Cotización: ${q.serial || q.id} (${q.client?.name || 'Sin cliente'})`);
      }
    }
  }

  console.log('🎉 Migración completada con éxito!');
}

runMigration().catch(err => {
  console.error('❌ Error general de migración:', err);
});
