const { getConfig, getLocalDb, saveLocalDb } = require('./config');

function normalizeBaseUrl(url) {
  return (url || 'https://api.baserow.io').trim().replace(/\/+$/, '');
}

function isBaserowReady(cfg) {
  const b = cfg?.baserow;
  return Boolean(
    b &&
      b.enabled &&
      b.apiToken &&
      b.tables?.clients &&
      b.tables?.events &&
      b.tables?.responses
  );
}

async function baserowFetch(cfg, endpoint, options = {}) {
  const baseUrl = normalizeBaseUrl(cfg.baserow.baseUrl);
  const url = `${baseUrl}${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Token ${cfg.baserow.apiToken.trim()}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const detailObj =
      data?.detail && typeof data.detail === 'object' ? JSON.stringify(data.detail) : data?.detail;
    const detail = [data?.error, detailObj, data?.non_field_errors?.[0]]
      .filter(Boolean)
      .join(' - ') || text || res.statusText;
    const err = new Error(`Baserow (${res.status}): ${detail}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function listBaserowRows(cfg, tableId) {
  let results = [];
  let page = 1;
  let hasNext = true;

  while (hasNext) {
    const data = await baserowFetch(
      cfg,
      `/api/database/rows/table/${encodeURIComponent(tableId)}/?user_field_names=true&size=200&page=${page}`
    );
    if (Array.isArray(data?.results)) {
      results = results.concat(data.results);
    }
    hasNext = Boolean(data?.next);
    page += 1;
    if (page > 20) break;
  }

  return results;
}

async function createBaserowRow(cfg, tableId, payload) {
  return baserowFetch(
    cfg,
    `/api/database/rows/table/${encodeURIComponent(tableId)}/?user_field_names=true`,
    {
      method: 'POST',
      body: JSON.stringify(payload)
    }
  );
}

async function updateBaserowRow(cfg, tableId, rowId, payload) {
  return baserowFetch(
    cfg,
    `/api/database/rows/table/${encodeURIComponent(tableId)}/${encodeURIComponent(rowId)}/?user_field_names=true`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }
  );
}

async function deleteBaserowRow(cfg, tableId, rowId) {
  return baserowFetch(
    cfg,
    `/api/database/rows/table/${encodeURIComponent(tableId)}/${encodeURIComponent(rowId)}/`,
    {
      method: 'DELETE'
    }
  );
}

const EXPECTED_COLUMNS = {
  clients: ['Nom', 'Prénom', 'Email', 'Téléphone', 'Opt-in', 'Notes', 'Date inscription'],
  events: [
    'Titre',
    'Type',
    'Description',
    'Date événement',
    'Lieu',
    'Options sondage',
    'Statut',
    'Date création'
  ],
  responses: [
    'Événement ID',
    'Titre événement',
    'Nom client',
    'Email',
    'Téléphone',
    'Réponse',
    'Commentaire',
    'Date réponse'
  ]
};

async function testBaserowConnection(customBaserowCfg) {
  const cfg = getConfig();
  if (customBaserowCfg) {
    cfg.baserow = {
      ...cfg.baserow,
      ...customBaserowCfg,
      tables: { ...cfg.baserow.tables, ...(customBaserowCfg.tables || {}) }
    };
  }

  if (!cfg.baserow.apiToken) {
    return { ok: false, error: 'Veuillez renseigner votre Database Token Baserow.' };
  }

  const report = {};
  for (const [key, tableId] of Object.entries(cfg.baserow.tables)) {
    if (!tableId) {
      report[key] = { ok: false, error: 'ID de table manquant' };
      continue;
    }
    try {
      const fields = await baserowFetch(
        cfg,
        `/api/database/fields/table/${encodeURIComponent(tableId)}/`
      );
      const existingNames = Array.isArray(fields) ? fields.map((f) => f.name) : [];
      const missing = EXPECTED_COLUMNS[key].filter((col) => !existingNames.includes(col));
      report[key] = {
        ok: true,
        fieldCount: existingNames.length,
        missingColumns: missing
      };
    } catch (err) {
      report[key] = { ok: false, error: err.message };
    }
  }

  const allOk = Object.values(report).every((r) => r.ok);
  return { ok: allOk, tables: report };
}

function makeLocalId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function listItems(entity) {
  const cfg = getConfig();
  if (isBaserowReady(cfg)) {
    const rows = await listBaserowRows(cfg, cfg.baserow.tables[entity]);
    return { source: 'baserow', items: rows };
  }
  const db = getLocalDb();
  return { source: 'local', items: db[entity] || [] };
}

async function createItem(entity, payload) {
  const cfg = getConfig();
  if (isBaserowReady(cfg)) {
    const created = await createBaserowRow(cfg, cfg.baserow.tables[entity], payload);
    return { source: 'baserow', item: created };
  }
  const db = getLocalDb();
  const item = { id: makeLocalId(entity[0]), ...payload };
  db[entity] = [item, ...(db[entity] || [])];
  saveLocalDb(db);
  return { source: 'local', item };
}

async function updateItem(entity, id, payload) {
  const cfg = getConfig();
  if (isBaserowReady(cfg)) {
    const updated = await updateBaserowRow(cfg, cfg.baserow.tables[entity], id, payload);
    return { source: 'baserow', item: updated };
  }
  const db = getLocalDb();
  const list = db[entity] || [];
  const idx = list.findIndex((x) => String(x.id) === String(id));
  if (idx === -1) {
    throw new Error('Élément introuvable');
  }
  list[idx] = { ...list[idx], ...payload };
  db[entity] = list;
  saveLocalDb(db);
  return { source: 'local', item: list[idx] };
}

async function deleteItem(entity, id) {
  const cfg = getConfig();
  if (isBaserowReady(cfg)) {
    await deleteBaserowRow(cfg, cfg.baserow.tables[entity], id);
    return { source: 'baserow', deleted: true };
  }
  const db = getLocalDb();
  db[entity] = (db[entity] || []).filter((x) => String(x.id) !== String(id));
  saveLocalDb(db);
  return { source: 'local', deleted: true };
}

async function syncLocalToBaserow() {
  const cfg = getConfig();
  if (!isBaserowReady(cfg)) {
    throw new Error("Baserow n'est pas encore activé et configuré.");
  }
  const db = getLocalDb();
  const counts = { clients: 0, events: 0, responses: 0 };

  for (const entity of ['clients', 'events', 'responses']) {
    const tableId = cfg.baserow.tables[entity];
    const localRows = db[entity] || [];
    for (const row of localRows) {
      const { id, ...fields } = row;
      await createBaserowRow(cfg, tableId, fields);
      counts[entity] += 1;
    }
  }
  return counts;
}

module.exports = {
  EXPECTED_COLUMNS,
  isBaserowReady,
  testBaserowConnection,
  listBaserowRows,
  createBaserowRow,
  updateBaserowRow,
  deleteBaserowRow,
  listItems,
  createItem,
  updateItem,
  deleteItem,
  syncLocalToBaserow
};
