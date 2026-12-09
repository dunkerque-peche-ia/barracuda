const express = require('express');
const path = require('path');
const QRCode = require('qrcode');

const { getConfig, saveConfig } = require('./lib/config');
const {
  EXPECTED_COLUMNS,
  isBaserowReady,
  testBaserowConnection,
  listItems,
  createItem,
  updateItem,
  deleteItem,
  syncLocalToBaserow
} = require('./lib/baserow');
const { sendCampaignEmails, testSmtpConnection } = require('./lib/mailer');
const features = require('./lib/features');
const { makeId, makeTicketCode } = features;

const app = express();
const PORT = process.env.PORT || 3456;

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const sseClients = new Set();
function broadcastPushNotification(notif) {
  const payload = `data: ${JSON.stringify(notif)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function getBaseUrl(req) {
  const cfg = getConfig();
  if (cfg.publicBaseUrl && cfg.publicBaseUrl.trim()) {
    return cfg.publicBaseUrl.trim().replace(/\/+$/, '');
  }
  return `${req.protocol}://${req.get('host')}`;
}

app.get('/api/status', (req, res) => {
  const cfg = getConfig();
  res.json({
    barInfo: cfg.barInfo,
    loyalty: cfg.loyalty,
    baserowReady: isBaserowReady(cfg),
    smtpReady: Boolean(cfg.smtp?.enabled && cfg.smtp?.host),
    expectedColumns: EXPECTED_COLUMNS,
    baseUrl: getBaseUrl(req)
  });
});

app.get('/api/config', (req, res) => {
  const cfg = getConfig();
  res.json({
    barInfo: cfg.barInfo,
    loyalty: cfg.loyalty,
    baserow: {
      enabled: Boolean(cfg.baserow?.enabled),
      managed: true
    },
    smtp: {
      ...cfg.smtp,
      pass: cfg.smtp?.pass ? '••••••••' : ''
    },
    publicBaseUrl: cfg.publicBaseUrl || ''
  });
});

app.post('/api/config', (req, res) => {
  try {
    const current = getConfig();
    const incoming = req.body || {};
    const mergedSmtp = {
      ...current.smtp,
      ...(incoming.smtp || {}),
      pass:
        incoming.smtp?.pass && incoming.smtp.pass !== '••••••••'
          ? incoming.smtp.pass
          : current.smtp.pass
    };
    const mergedBaserow = incoming.baserow?.apiToken ? incoming.baserow : current.baserow;
    const saved = saveConfig({
      ...current,
      ...incoming,
      baserow: mergedBaserow,
      smtp: mergedSmtp
    });
    res.json({ ok: true, baserowReady: isBaserowReady(saved) });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/baserow/test', async (req, res) => {
  try {
    const result = await testBaserowConnection(req.body?.baserow);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/baserow/sync-local', async (req, res) => {
  try {
    const counts = await syncLocalToBaserow();
    res.json({ ok: true, counts });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/smtp/test', async (req, res) => {
  try {
    const smtpCfg = req.body?.smtp || getConfig().smtp;
    const recipient = req.body?.testRecipient || '';
    const result = await testSmtpConnection(smtpCfg, recipient);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- CLIENTS ---
app.get('/api/clients', async (req, res) => {
  try {
    const data = await listItems('clients');
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/clients', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.Nom && !b.Prénom && !b.Email && !b.Téléphone) {
      return res.status(400).json({ error: 'Veuillez renseigner au moins un nom ou un contact.' });
    }
    const payload = {
      Nom: String(b.Nom || '').trim(),
      Prénom: String(b.Prénom || '').trim(),
      Email: String(b.Email || '').trim(),
      Téléphone: String(b.Téléphone || '').trim(),
      'Opt-in': b['Opt-in'] !== undefined ? Boolean(b['Opt-in']) : true,
      Notes: String(b.Notes || '').trim(),
      'Date inscription': b['Date inscription'] || new Date().toISOString().split('T')[0]
    };
    const created = await createItem('clients', payload);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/clients/:id', async (req, res) => {
  try {
    const updated = await updateItem('clients', req.params.id, req.body || {});
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/clients/:id', async (req, res) => {
  try {
    const result = await deleteItem('clients', req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- EVENTS & SURVEYS ---
async function enrichEventsWithMeta(items) {
  const [metaMap, allTickets] = await Promise.all([
    features.getEventMetaMap(),
    features.listTickets()
  ]);
  return items.map((ev) => {
    const meta = metaMap[String(ev.id)] || {};
    const ticketsSold = allTickets
      .filter((t) => String(t.eventId) === String(ev.id))
      .reduce((sum, t) => sum + (Number(t.qty) || 1), 0);
    return {
      ...ev,
      meta: {
        category: meta.category || (ev.Type === 'Sondage' ? 'Sondage' : 'Soirée'),
        price: Number(meta.price) || 0,
        capacity: Number(meta.capacity) || 0,
        allowTableBooking: Boolean(meta.allowTableBooking),
        ticketingEnabled: Boolean(meta.ticketingEnabled),
        posterUrl: String(meta.posterUrl || ''),
        ticketsSold
      }
    };
  });
}

app.get('/api/events', async (req, res) => {
  try {
    const data = await listItems('events');
    res.json({ ...data, items: await enrichEventsWithMeta(data.items) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/events/:id/public', async (req, res) => {
  try {
    const cfg = getConfig();
    const data = await listItems('events');
    const enriched = await enrichEventsWithMeta(data.items);
    const event = enriched.find((e) => String(e.id) === String(req.params.id));
    if (!event) {
      return res.status(404).json({ error: 'Événement ou sondage introuvable.' });
    }
    res.json({ barInfo: cfg.barInfo, event });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/events', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.Titre || !String(b.Titre).trim()) {
      return res.status(400).json({ error: 'Le titre est obligatoire.' });
    }
    const cfg = getConfig();
    const payload = {
      Titre: String(b.Titre).replace(/[\r\n]+/g, ' ').trim(),
      Type: b.Type === 'Sondage' ? 'Sondage' : 'Invitation',
      Description: String(b.Description || '').trim(),
      'Date événement': String(b['Date événement'] || '').replace(/[\r\n]+/g, ' ').trim(),
      Lieu: String(b.Lieu || `${cfg.barInfo.name} - ${cfg.barInfo.address}`).replace(/[\r\n]+/g, ' ').trim(),
      'Options sondage': String(
        b['Options sondage'] ||
          (b.Type === 'Sondage'
            ? 'Oui très intéressé, Peut-être, Pas intéressé'
            : 'Oui, je participe !, Peut-être, Non disponible')
      ).trim(),
      Statut: b.Statut === 'Terminé' ? 'Terminé' : 'Actif',
      'Date création': b['Date création'] || new Date().toISOString().split('T')[0]
    };
    const created = await createItem('events', payload);
    const createdId = created?.item?.id || created?.id;
    if (b.meta && createdId) {
      await features.upsertEventMeta(createdId, {
        category: String(b.meta.category || (payload.Type === 'Sondage' ? 'Sondage' : 'Soirée')),
        price: Math.max(0, Number(b.meta.price) || 0),
        capacity: Math.max(0, Number(b.meta.capacity) || 0),
        allowTableBooking: Boolean(b.meta.allowTableBooking),
        ticketingEnabled: Boolean(b.meta.ticketingEnabled),
        posterUrl: String(b.meta.posterUrl || '')
      });
    }
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/events/:id', async (req, res) => {
  try {
    const raw = req.body || {};
    const meta = raw.meta;
    const allowed = ['Titre', 'Type', 'Description', 'Date événement', 'Lieu', 'Options sondage', 'Statut'];
    const body = {};
    for (const k of allowed) {
      if (raw[k] !== undefined) {
        body[k] =
          k === 'Titre' || k === 'Date événement' || k === 'Lieu'
            ? String(raw[k]).replace(/[\r\n]+/g, ' ').trim()
            : String(raw[k]);
      }
    }
    let updated = { id: req.params.id };
    if (Object.keys(body).length > 0) {
      updated = await updateItem('events', req.params.id, body);
    }
    if (meta) {
      await features.upsertEventMeta(req.params.id, meta);
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/events/:id', async (req, res) => {
  try {
    const result = await deleteItem('events', req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- RESPONSES ---
app.get('/api/responses', async (req, res) => {
  try {
    const data = await listItems('responses');
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/responses', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.Réponse || !String(b.Réponse).trim()) {
      return res.status(400).json({ error: 'Veuillez choisir une réponse.' });
    }
    const payload = {
      'Événement ID': String(b['Événement ID'] || ''),
      'Titre événement': String(b['Titre événement'] || ''),
      'Nom client': String(b['Nom client'] || 'Anonyme').trim(),
      Email: String(b.Email || '').trim(),
      Téléphone: String(b.Téléphone || '').trim(),
      Réponse: String(b.Réponse).trim(),
      Commentaire: String(b.Commentaire || '').trim(),
      'Date réponse': new Date().toISOString().split('T')[0]
    };
    const created = await createItem('responses', payload);

    // Optionnel: si le client souhaite enregistrer ses coordonnées en même temps
    if (b.saveClient && (b.Email || b.Téléphone)) {
      const nameParts = String(b['Nom client'] || '').trim().split(/\s+/);
      const prenom = nameParts[0] || '';
      const nom = nameParts.slice(1).join(' ') || nameParts[0] || '';
      await createItem('clients', {
        Nom: nom,
        Prénom: prenom,
        Email: String(b.Email || '').trim(),
        Téléphone: String(b.Téléphone || '').trim(),
        'Opt-in': true,
        Notes: `Inscrit via : ${b['Titre événement'] || 'Formulaire'}`,
        'Date inscription': new Date().toISOString().split('T')[0]
      }).catch(() => {});
    }

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/responses/:id', async (req, res) => {
  try {
    const result = await deleteItem('responses', req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- SEND EMAIL CAMPAIGN ---
app.post('/api/events/:id/send-emails', async (req, res) => {
  try {
    const eventsData = await listItems('events');
    const event = eventsData.items.find((e) => String(e.id) === String(req.params.id));
    if (!event) {
      return res.status(404).json({ error: 'Événement introuvable.' });
    }

    const clientsData = await listItems('clients');
    const selectedIds = Array.isArray(req.body?.clientIds) ? req.body.clientIds.map(String) : null;

    const targetClients = clientsData.items.filter((c) => {
      if (!c.Email) return false;
      if (selectedIds && selectedIds.length > 0) {
        return selectedIds.includes(String(c.id));
      }
      return c['Opt-in'] !== false;
    });

    if (targetClients.length === 0) {
      return res.status(400).json({
        error: 'Aucun client avec adresse email et accord (Opt-in) sélectionné.'
      });
    }

    const publicLink = `${getBaseUrl(req)}/repondre/${encodeURIComponent(event.id)}`;
    const result = await sendCampaignEmails({ event, clients: targetClients, publicLink });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- QR CODE ---
app.get('/api/qrcode', async (req, res) => {
  try {
    const targetUrl = String(req.query.url || getBaseUrl(req));
    const dataUrl = await QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#14171c', light: '#ffffff' }
    });
    res.json({ dataUrl, url: targetUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CLIENT AUTH & PROFILE (PWA) ---
function normalizePhone(p) {
  return String(p || '').replace(/\D+/g, '');
}

app.post('/api/client/auth', async (req, res) => {
  try {
    const b = req.body || {};
    const nom = String(b.Nom || '').trim();
    const prenom = String(b.Prénom || '').trim();
    const email = String(b.Email || '').trim().toLowerCase();
    const phone = String(b.Téléphone || '').trim();
    const phoneDigits = normalizePhone(phone);

    if (!email && !phoneDigits) {
      return res.status(400).json({ error: 'Veuillez renseigner un numéro de téléphone ou un e-mail.' });
    }

    const clientsData = await listItems('clients');
    let client = clientsData.items.find((c) => {
      const cEmail = String(c.Email || '').trim().toLowerCase();
      const cPhone = normalizePhone(c.Téléphone);
      return (email && cEmail && cEmail === email) || (phoneDigits && cPhone && cPhone === phoneDigits);
    });

    let isNew = false;
    if (!client) {
      if (!nom || !prenom || !phone || !email) {
        return res.status(400).json({
          error: 'Première connexion : merci de renseigner Nom, Prénom, Téléphone et E-mail.',
          needSignup: true
        });
      }
      const createdClient = await createItem('clients', {
        Nom: nom,
        Prénom: prenom,
        Email: email,
        Téléphone: phone,
        'Opt-in': b['Opt-in'] !== undefined ? Boolean(b['Opt-in']) : true,
        Notes: 'Inscrit via App Mobile PWA',
        'Date inscription': new Date().toISOString().split('T')[0]
      });
      client = createdClient?.item || createdClient;
      isNew = true;
    }

    const cfg = getConfig();
    const cid = String(client.id);
    let loyalty = await features.getClientLoyalty(cid);
    if (!loyalty) {
      const welcome = Number(cfg.loyalty?.welcomeBonus) || 1;
      loyalty = {
        stamps: welcome,
        totalVisits: welcome,
        rewardsClaimed: 0,
        history: [
          {
            date: new Date().toISOString().split('T')[0],
            delta: welcome,
            reason: 'Cadeau de bienvenue'
          }
        ]
      };
      await features.upsertClientLoyalty(cid, loyalty);
    }

    const loyaltyQr = await QRCode.toDataURL(`BARRACUDA-CLIENT:${cid}`, {
      width: 240,
      margin: 2,
      color: { dark: '#0b1a1f', light: '#ffffff' }
    });

    res.json({
      isNew,
      client,
      loyalty,
      loyaltyConfig: cfg.loyalty,
      loyaltyQr
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/client/:id/profile', async (req, res) => {
  try {
    const cid = String(req.params.id);
    const clientsData = await listItems('clients');
    const client = clientsData.items.find((c) => String(c.id) === cid);
    if (!client) {
      return res.status(404).json({ error: 'Client introuvable.' });
    }
    const cfg = getConfig();
    const [loyaltyRaw, allTickets] = await Promise.all([
      features.getClientLoyalty(cid),
      features.listTickets()
    ]);
    const loyalty = loyaltyRaw || { stamps: 0, totalVisits: 0, rewardsClaimed: 0, history: [] };
    const tickets = await Promise.all(
      allTickets
        .filter((t) => String(t.clientId) === cid)
        .map(async (t) => ({
          ...t,
          qrDataUrl:
            t.qrDataUrl ||
            (await QRCode.toDataURL(t.code, {
              width: 240,
              margin: 2,
              color: { dark: '#0b1a1f', light: '#ffffff' }
            }))
        }))
    );
    const loyaltyQr = await QRCode.toDataURL(`BARRACUDA-CLIENT:${cid}`, {
      width: 240,
      margin: 2,
      color: { dark: '#0b1a1f', light: '#ffffff' }
    });
    res.json({
      client,
      loyalty,
      loyaltyConfig: cfg.loyalty,
      loyaltyQr,
      tickets
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- LOYALTY (ADMIN) ---
app.get('/api/loyalty', async (req, res) => {
  try {
    const loyalty = await features.getLoyaltyMap();
    const cfg = getConfig();
    res.json({ loyalty, config: cfg.loyalty });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/loyalty/:clientId/stamp', async (req, res) => {
  try {
    const cid = String(req.params.clientId);
    const b = req.body || {};
    const cfg = getConfig();
    const required = Number(cfg.loyalty?.stampsRequired) || 8;
    const entry = (await features.getClientLoyalty(cid)) || {
      stamps: 0,
      totalVisits: 0,
      rewardsClaimed: 0,
      history: []
    };
    const today = new Date().toISOString().split('T')[0];

    if (b.claim) {
      if (entry.stamps < required) {
        return res.status(400).json({ error: `Il faut ${required} tampons pour valider une récompense.` });
      }
      entry.stamps -= required;
      entry.rewardsClaimed += 1;
      entry.history.unshift({ date: today, delta: -required, reason: b.reason || 'Récompense utilisée' });
    } else {
      const delta = Number(b.delta) || 1;
      entry.stamps = Math.max(0, entry.stamps + delta);
      if (delta > 0) entry.totalVisits += delta;
      entry.history.unshift({ date: today, delta, reason: b.reason || 'Passage au bar' });
    }
    entry.history = entry.history.slice(0, 30);
    await features.upsertClientLoyalty(cid, entry);
    res.json({ ok: true, loyalty: entry });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- TICKETS & QR ENTRY CONTROL ---
app.get('/api/tickets', async (req, res) => {
  try {
    let items = await features.listTickets();
    if (req.query.clientId) {
      items = items.filter((t) => String(t.clientId) === String(req.query.clientId));
    }
    if (req.query.eventId) {
      items = items.filter((t) => String(t.eventId) === String(req.query.eventId));
    }
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tickets', async (req, res) => {
  try {
    const b = req.body || {};
    const eventId = String(b.eventId || '');
    const qty = Math.max(1, Math.min(10, Number(b.qty) || 1));
    const [eventsData, metaMap, allTickets] = await Promise.all([
      listItems('events'),
      features.getEventMetaMap(),
      features.listTickets()
    ]);
    const ev = eventsData.items.find((e) => String(e.id) === eventId);
    if (!ev) {
      return res.status(404).json({ error: 'Événement introuvable.' });
    }
    const meta = metaMap[eventId] || {};
    const capacity = Number(meta.capacity) || 0;
    const sold = allTickets
      .filter((t) => String(t.eventId) === eventId)
      .reduce((s, t) => s + (Number(t.qty) || 1), 0);
    if (capacity > 0 && sold + qty > capacity) {
      return res.status(400).json({
        error: `Plus assez de places disponibles (reste ${Math.max(0, capacity - sold)} place(s)).`
      });
    }

    const code = makeTicketCode();
    const unitPrice = Number(meta.price) || 0;
    const totalPrice = unitPrice * qty;
    const qrDataUrl = await QRCode.toDataURL(code, {
      width: 260,
      margin: 2,
      color: { dark: '#0b1a1f', light: '#ffffff' }
    });

    const created = await features.createTicket({
      id: makeId('tkt'),
      code,
      eventId,
      eventTitle: ev.Titre,
      eventDate: ev['Date événement'] || '',
      clientId: String(b.clientId || ''),
      clientName: String(b.clientName || 'Client').trim(),
      clientPhone: String(b.clientPhone || '').trim(),
      clientEmail: String(b.clientEmail || '').trim(),
      qty,
      totalPrice,
      paymentStatus: totalPrice > 0 ? 'À régler / Confirmé' : 'Gratuit',
      used: false,
      usedAt: null,
      qrDataUrl,
      createdAt: new Date().toISOString()
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tickets/verify', async (req, res) => {
  try {
    const code = String(req.body?.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ ok: false, error: 'Code billet requis.' });
    }
    const result = await features.markTicketUsed(code);
    if (result.status === 'not_found') {
      return res.status(404).json({ ok: false, error: `Billet "${code}" introuvable.` });
    }
    if (result.status === 'already_used') {
      return res.json({
        ok: false,
        alreadyUsed: true,
        error: `Billet déjà scanné le ${new Date(result.ticket.usedAt).toLocaleString('fr-FR')}.`,
        ticket: result.ticket
      });
    }
    res.json({ ok: true, message: 'Entrée validée !', ticket: result.ticket });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- OFFERS & NEWS ---
app.get('/api/offers', async (req, res) => {
  try {
    res.json({ items: await features.listOffers() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/offers', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.title || !String(b.title).trim()) {
      return res.status(400).json({ error: "Le titre de l'offre est obligatoire." });
    }
    const created = await features.createOffer({
      id: makeId('offer'),
      title: String(b.title).trim(),
      description: String(b.description || '').trim(),
      badge: String(b.badge || 'Offre').trim(),
      memberOnly: Boolean(b.memberOnly),
      validUntil: String(b.validUntil || '').trim(),
      active: b.active !== false,
      createdAt: new Date().toISOString().split('T')[0]
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/offers/:id', async (req, res) => {
  try {
    await features.deleteOffer(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- GALLERY ---
app.get('/api/gallery', async (req, res) => {
  try {
    res.json({ items: await features.listGallery() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/gallery', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.imageUrl) {
      return res.status(400).json({ error: 'Image requise.' });
    }
    const created = await features.createGalleryItem({
      id: makeId('img'),
      title: String(b.title || "Soirée au BAR'RACUDA").trim(),
      imageUrl: String(b.imageUrl),
      eventDate: String(b.eventDate || new Date().toISOString().split('T')[0]),
      createdAt: new Date().toISOString()
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/gallery/:id', async (req, res) => {
  try {
    await features.deleteGalleryItem(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- TABLE RESERVATIONS ---
app.get('/api/reservations', async (req, res) => {
  try {
    res.json({ items: await features.listReservations() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/reservations', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.clientName || !b.clientPhone) {
      return res.status(400).json({ error: 'Nom et téléphone obligatoires.' });
    }
    const created = await features.createReservation({
      id: makeId('res'),
      eventId: String(b.eventId || ''),
      eventTitle: String(b.eventTitle || 'Réservation de table'),
      clientName: String(b.clientName).trim(),
      clientPhone: String(b.clientPhone).trim(),
      guests: Math.max(1, Number(b.guests) || 2),
      dateTime: String(b.dateTime || '').trim(),
      notes: String(b.notes || '').trim(),
      status: 'En attente',
      createdAt: new Date().toISOString()
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/reservations/:id', async (req, res) => {
  try {
    const updated = await features.updateReservation(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Réservation introuvable.' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/reservations/:id', async (req, res) => {
  try {
    await features.deleteReservation(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- EVENT IDEAS ---
app.get('/api/ideas', async (req, res) => {
  try {
    res.json({ items: await features.listIdeas() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ideas', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.title || !String(b.title).trim()) {
      return res.status(400).json({ error: 'Veuillez décrire votre idée.' });
    }
    const created = await features.createIdea({
      id: makeId('idea'),
      clientName: String(b.clientName || 'Client').trim(),
      clientContact: String(b.clientContact || '').trim(),
      title: String(b.title).trim(),
      description: String(b.description || '').trim(),
      status: 'À étudier',
      createdAt: new Date().toISOString().split('T')[0]
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/ideas/:id', async (req, res) => {
  try {
    const updated = await features.updateIdea(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Idée introuvable.' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- PUSH NOTIFICATIONS & REALTIME STREAM ---
app.get('/api/notifications', async (req, res) => {
  try {
    res.json({ items: await features.listNotifications() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/notifications/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': connected\n\n');
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

app.post('/api/notifications', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.title || !b.message) {
      return res.status(400).json({ error: 'Titre et message requis.' });
    }
    const notif = await features.createNotification({
      id: makeId('notif'),
      title: String(b.title).trim(),
      message: String(b.message).trim(),
      channel: String(b.channel || 'push'),
      targetCount: Number(b.targetCount) || 0,
      createdAt: new Date().toISOString()
    });
    broadcastPushNotification(notif);
    res.status(201).json(notif);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- PUBLIC PAGES ---
app.get('/client', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'client.html'));
});

app.get('/repondre/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'respond.html'));
});

app.get('/inscription', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: err?.message || 'Erreur interne du serveur' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`  BAR'RACUDA - Bar-PMU (59111 BOUCHAIN)`);
    console.log(`  Application démarrée sur : http://localhost:${PORT}`);
    console.log(`==================================================\n`);
  });
}

module.exports = app;
