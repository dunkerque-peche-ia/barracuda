const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, getConfig } = require('./config');
const {
  listBaserowRows,
  createBaserowRow,
  updateBaserowRow,
  deleteBaserowRow
} = require('./baserow');

const FEATURES_DB_PATH = path.join(DATA_DIR, 'features-db.json');

const DEFAULT_FEATURES_DB = {
  eventMeta: {},
  tickets: [],
  loyalty: {},
  offers: [
    {
      id: 'offer-1',
      title: 'Happy Hour PMU du Samedi',
      description: '1 planche apéro offerte pour 4 consommations commandées pendant les courses du samedi !',
      badge: 'Membres',
      memberOnly: true,
      validUntil: '2027-03-31',
      active: true,
      createdAt: new Date().toISOString().split('T')[0]
    }
  ],
  gallery: [],
  reservations: [],
  ideas: [],
  notifications: [
    {
      id: 'notif-1',
      title: "Bienvenue au BAR'RACUDA !",
      message: 'Retrouvez ici toutes nos soirées de dernière minute, promos et résultats de sondages.',
      channel: 'push',
      targetCount: 0,
      createdAt: new Date().toISOString()
    }
  ]
};

function getLocalFeaturesDb() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(FEATURES_DB_PATH)) {
      fs.writeFileSync(FEATURES_DB_PATH, JSON.stringify(DEFAULT_FEATURES_DB, null, 2), 'utf8');
      return structuredClone(DEFAULT_FEATURES_DB);
    }
    const raw = JSON.parse(fs.readFileSync(FEATURES_DB_PATH, 'utf8'));
    return {
      eventMeta: raw.eventMeta && typeof raw.eventMeta === 'object' ? raw.eventMeta : {},
      tickets: Array.isArray(raw.tickets) ? raw.tickets : [],
      loyalty: raw.loyalty && typeof raw.loyalty === 'object' ? raw.loyalty : {},
      offers: Array.isArray(raw.offers) ? raw.offers : [],
      gallery: Array.isArray(raw.gallery) ? raw.gallery : [],
      reservations: Array.isArray(raw.reservations) ? raw.reservations : [],
      ideas: Array.isArray(raw.ideas) ? raw.ideas : [],
      notifications: Array.isArray(raw.notifications) ? raw.notifications : []
    };
  } catch {
    return structuredClone(DEFAULT_FEATURES_DB);
  }
}

function saveLocalFeaturesDb(db) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FEATURES_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch {}
  return db;
}

function getTableId(cfg, key) {
  if (!cfg?.baserow?.enabled || !cfg?.baserow?.apiToken) return null;
  const tid = cfg.baserow.tables?.[key];
  return tid ? String(tid).trim() : null;
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
}

function makeTicketCode() {
  return `BR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// --- EVENT META ---
async function getEventMetaMap() {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'eventMeta');
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    const map = {};
    for (const r of rows) {
      if (!r.EventId) continue;
      map[String(r.EventId)] = {
        _rowId: r.id,
        category: r.Category || 'Soirée',
        price: Number(r.Price) || 0,
        capacity: Number(r.Capacity) || 0,
        allowTableBooking: Boolean(r.AllowTableBooking),
        ticketingEnabled: Boolean(r.TicketingEnabled),
        posterUrl: r.PosterUrl || ''
      };
    }
    return map;
  }
  return getLocalFeaturesDb().eventMeta;
}

async function upsertEventMeta(eventId, meta) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'eventMeta');
  const eid = String(eventId);
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    const existing = rows.find((r) => String(r.EventId) === eid);
    const payload = {
      EventId: eid,
      Category: String(meta.category ?? existing?.Category ?? 'Soirée'),
      Price: String(meta.price ?? existing?.Price ?? 0),
      Capacity: String(meta.capacity ?? existing?.Capacity ?? 0),
      AllowTableBooking: meta.allowTableBooking !== undefined ? Boolean(meta.allowTableBooking) : Boolean(existing?.AllowTableBooking),
      TicketingEnabled: meta.ticketingEnabled !== undefined ? Boolean(meta.ticketingEnabled) : Boolean(existing?.TicketingEnabled),
      PosterUrl: meta.posterUrl !== undefined ? String(meta.posterUrl) : String(existing?.PosterUrl || '')
    };
    if (existing) {
      await updateBaserowRow(cfg, tid, existing.id, payload);
    } else {
      await createBaserowRow(cfg, tid, payload);
    }
    return;
  }
  const db = getLocalFeaturesDb();
  db.eventMeta[eid] = { ...(db.eventMeta[eid] || {}), ...meta };
  saveLocalFeaturesDb(db);
}

// --- TICKETS ---
function mapTicketRow(r) {
  return {
    id: String(r.id),
    code: r.Code || '',
    eventId: String(r.EventId || ''),
    eventTitle: r.EventTitle || '',
    eventDate: r.EventDate || '',
    clientId: String(r.ClientId || ''),
    clientName: r.ClientName || '',
    clientPhone: r.ClientPhone || '',
    clientEmail: r.ClientEmail || '',
    qty: Number(r.Qty) || 1,
    totalPrice: Number(r.TotalPrice) || 0,
    paymentStatus: r.PaymentStatus || 'Gratuit',
    used: Boolean(r.Used),
    usedAt: r.UsedAt || null,
    createdAt: r.CreatedAt || ''
  };
}

async function listTickets() {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'tickets');
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    return rows.map(mapTicketRow).reverse();
  }
  return getLocalFeaturesDb().tickets;
}

async function createTicket(t) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'tickets');
  if (tid) {
    const created = await createBaserowRow(cfg, tid, {
      Code: t.code,
      EventId: String(t.eventId),
      EventTitle: t.eventTitle,
      EventDate: t.eventDate,
      ClientId: String(t.clientId || ''),
      ClientName: t.clientName,
      ClientPhone: t.clientPhone,
      ClientEmail: t.clientEmail,
      Qty: String(t.qty),
      TotalPrice: String(t.totalPrice),
      PaymentStatus: t.paymentStatus,
      Used: Boolean(t.used),
      UsedAt: t.usedAt || '',
      CreatedAt: t.createdAt
    });
    return { ...mapTicketRow(created), qrDataUrl: t.qrDataUrl };
  }
  const db = getLocalFeaturesDb();
  db.tickets.unshift(t);
  saveLocalFeaturesDb(db);
  return t;
}

async function markTicketUsed(code) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'tickets');
  const norm = String(code || '').trim().toUpperCase();
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    const row = rows.find((r) => String(r.Code || '').toUpperCase() === norm);
    if (!row) return { status: 'not_found' };
    if (row.Used) return { status: 'already_used', ticket: mapTicketRow(row) };
    const updated = await updateBaserowRow(cfg, tid, row.id, {
      Used: true,
      UsedAt: new Date().toISOString()
    });
    return { status: 'ok', ticket: mapTicketRow(updated) };
  }
  const db = getLocalFeaturesDb();
  const t = db.tickets.find((x) => x.code.toUpperCase() === norm);
  if (!t) return { status: 'not_found' };
  if (t.used) return { status: 'already_used', ticket: t };
  t.used = true;
  t.usedAt = new Date().toISOString();
  saveLocalFeaturesDb(db);
  return { status: 'ok', ticket: t };
}

// --- LOYALTY ---
function mapLoyaltyRow(r) {
  let history = [];
  try { history = r.HistoryJson ? JSON.parse(r.HistoryJson) : []; } catch {}
  return {
    _rowId: r.id,
    stamps: Number(r.Stamps) || 0,
    totalVisits: Number(r.TotalVisits) || 0,
    rewardsClaimed: Number(r.RewardsClaimed) || 0,
    history: Array.isArray(history) ? history : []
  };
}

async function getLoyaltyMap() {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'loyalty');
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    const map = {};
    for (const r of rows) {
      if (r.ClientId) map[String(r.ClientId)] = mapLoyaltyRow(r);
    }
    return map;
  }
  return getLocalFeaturesDb().loyalty;
}

async function getClientLoyalty(clientId) {
  const map = await getLoyaltyMap();
  return map[String(clientId)] || null;
}

async function upsertClientLoyalty(clientId, entry) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'loyalty');
  const cid = String(clientId);
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    const existing = rows.find((r) => String(r.ClientId) === cid);
    const payload = {
      ClientId: cid,
      Stamps: String(entry.stamps || 0),
      TotalVisits: String(entry.totalVisits || 0),
      RewardsClaimed: String(entry.rewardsClaimed || 0),
      HistoryJson: JSON.stringify((entry.history || []).slice(0, 30))
    };
    if (existing) {
      await updateBaserowRow(cfg, tid, existing.id, payload);
    } else {
      await createBaserowRow(cfg, tid, payload);
    }
    return entry;
  }
  const db = getLocalFeaturesDb();
  db.loyalty[cid] = entry;
  saveLocalFeaturesDb(db);
  return entry;
}

// --- OFFERS ---
function mapOfferRow(r) {
  return {
    id: String(r.id),
    title: r.Title || '',
    description: r.Description || '',
    badge: r.Badge || 'Offre',
    memberOnly: Boolean(r.MemberOnly),
    validUntil: r.ValidUntil || '',
    active: r.Active !== false,
    createdAt: r.CreatedAt || ''
  };
}

async function listOffers() {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'offers');
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    return rows.map(mapOfferRow).reverse();
  }
  return getLocalFeaturesDb().offers;
}

async function createOffer(o) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'offers');
  if (tid) {
    const created = await createBaserowRow(cfg, tid, {
      Title: o.title,
      Description: o.description,
      Badge: o.badge,
      MemberOnly: Boolean(o.memberOnly),
      ValidUntil: o.validUntil,
      Active: Boolean(o.active),
      CreatedAt: o.createdAt
    });
    return mapOfferRow(created);
  }
  const db = getLocalFeaturesDb();
  db.offers.unshift(o);
  saveLocalFeaturesDb(db);
  return o;
}

async function deleteOffer(id) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'offers');
  if (tid) {
    await deleteBaserowRow(cfg, tid, id);
    return;
  }
  const db = getLocalFeaturesDb();
  db.offers = db.offers.filter((x) => String(x.id) !== String(id));
  saveLocalFeaturesDb(db);
}

// --- GALLERY ---
function mapGalleryRow(r) {
  return {
    id: String(r.id),
    title: r.Title || '',
    imageUrl: r.ImageUrl || '',
    eventDate: r.EventDate || '',
    createdAt: r.CreatedAt || ''
  };
}

async function listGallery() {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'gallery');
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    return rows.map(mapGalleryRow).reverse();
  }
  return getLocalFeaturesDb().gallery;
}

async function createGalleryItem(g) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'gallery');
  if (tid) {
    const created = await createBaserowRow(cfg, tid, {
      Title: g.title,
      ImageUrl: g.imageUrl,
      EventDate: g.eventDate,
      CreatedAt: g.createdAt
    });
    return mapGalleryRow(created);
  }
  const db = getLocalFeaturesDb();
  db.gallery.unshift(g);
  saveLocalFeaturesDb(db);
  return g;
}

async function deleteGalleryItem(id) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'gallery');
  if (tid) {
    await deleteBaserowRow(cfg, tid, id);
    return;
  }
  const db = getLocalFeaturesDb();
  db.gallery = db.gallery.filter((x) => String(x.id) !== String(id));
  saveLocalFeaturesDb(db);
}

// --- RESERVATIONS ---
function mapReservationRow(r) {
  return {
    id: String(r.id),
    eventId: String(r.EventId || ''),
    eventTitle: r.EventTitle || '',
    clientName: r.ClientName || '',
    clientPhone: r.ClientPhone || '',
    guests: Number(r.Guests) || 2,
    dateTime: r.DateTime || '',
    notes: r.Notes || '',
    status: r.Status || 'En attente',
    createdAt: r.CreatedAt || ''
  };
}

async function listReservations() {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'reservations');
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    return rows.map(mapReservationRow).reverse();
  }
  return getLocalFeaturesDb().reservations;
}

async function createReservation(r) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'reservations');
  if (tid) {
    const created = await createBaserowRow(cfg, tid, {
      EventId: String(r.eventId || ''),
      EventTitle: r.eventTitle,
      ClientName: r.clientName,
      ClientPhone: r.clientPhone,
      Guests: String(r.guests),
      DateTime: r.dateTime,
      Notes: r.notes,
      Status: r.status,
      CreatedAt: r.createdAt
    });
    return mapReservationRow(created);
  }
  const db = getLocalFeaturesDb();
  db.reservations.unshift(r);
  saveLocalFeaturesDb(db);
  return r;
}

async function updateReservation(id, patch) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'reservations');
  if (tid) {
    const updated = await updateBaserowRow(cfg, tid, id, {
      ...(patch.status !== undefined ? { Status: patch.status } : {})
    });
    return mapReservationRow(updated);
  }
  const db = getLocalFeaturesDb();
  const idx = db.reservations.findIndex((x) => String(x.id) === String(id));
  if (idx === -1) return null;
  db.reservations[idx] = { ...db.reservations[idx], ...patch };
  saveLocalFeaturesDb(db);
  return db.reservations[idx];
}

async function deleteReservation(id) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'reservations');
  if (tid) {
    await deleteBaserowRow(cfg, tid, id);
    return;
  }
  const db = getLocalFeaturesDb();
  db.reservations = db.reservations.filter((x) => String(x.id) !== String(id));
  saveLocalFeaturesDb(db);
}

// --- IDEAS ---
function mapIdeaRow(r) {
  return {
    id: String(r.id),
    clientName: r.ClientName || '',
    clientContact: r.ClientContact || '',
    title: r.Title || '',
    description: r.Description || '',
    status: r.Status || 'À étudier',
    createdAt: r.CreatedAt || ''
  };
}

async function listIdeas() {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'ideas');
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    return rows.map(mapIdeaRow).reverse();
  }
  return getLocalFeaturesDb().ideas;
}

async function createIdea(i) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'ideas');
  if (tid) {
    const created = await createBaserowRow(cfg, tid, {
      ClientName: i.clientName,
      ClientContact: i.clientContact,
      Title: i.title,
      Description: i.description,
      Status: i.status,
      CreatedAt: i.createdAt
    });
    return mapIdeaRow(created);
  }
  const db = getLocalFeaturesDb();
  db.ideas.unshift(i);
  saveLocalFeaturesDb(db);
  return i;
}

async function updateIdea(id, patch) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'ideas');
  if (tid) {
    const updated = await updateBaserowRow(cfg, tid, id, {
      ...(patch.status !== undefined ? { Status: patch.status } : {})
    });
    return mapIdeaRow(updated);
  }
  const db = getLocalFeaturesDb();
  const idx = db.ideas.findIndex((x) => String(x.id) === String(id));
  if (idx === -1) return null;
  db.ideas[idx] = { ...db.ideas[idx], ...patch };
  saveLocalFeaturesDb(db);
  return db.ideas[idx];
}

// --- NOTIFICATIONS ---
function mapNotifRow(r) {
  return {
    id: String(r.id),
    title: r.Title || '',
    message: r.Message || '',
    channel: r.Channel || 'push',
    targetCount: Number(r.TargetCount) || 0,
    createdAt: r.CreatedAt || ''
  };
}

async function listNotifications() {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'notifications');
  if (tid) {
    const rows = await listBaserowRows(cfg, tid);
    return rows.map(mapNotifRow).reverse().slice(0, 50);
  }
  return getLocalFeaturesDb().notifications;
}

async function createNotification(n) {
  const cfg = getConfig();
  const tid = getTableId(cfg, 'notifications');
  if (tid) {
    const created = await createBaserowRow(cfg, tid, {
      Title: n.title,
      Message: n.message,
      Channel: n.channel,
      TargetCount: String(n.targetCount || 0),
      CreatedAt: n.createdAt
    });
    return mapNotifRow(created);
  }
  const db = getLocalFeaturesDb();
  db.notifications.unshift(n);
  db.notifications = db.notifications.slice(0, 50);
  saveLocalFeaturesDb(db);
  return n;
}

module.exports = {
  makeId,
  makeTicketCode,
  getEventMetaMap,
  upsertEventMeta,
  listTickets,
  createTicket,
  markTicketUsed,
  getLoyaltyMap,
  getClientLoyalty,
  upsertClientLoyalty,
  listOffers,
  createOffer,
  deleteOffer,
  listGallery,
  createGalleryItem,
  deleteGalleryItem,
  listReservations,
  createReservation,
  updateReservation,
  deleteReservation,
  listIdeas,
  createIdea,
  updateIdea,
  listNotifications,
  createNotification
};
