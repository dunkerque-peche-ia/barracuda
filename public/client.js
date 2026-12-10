const state = {
  status: null,
  client: null,
  loyalty: null,
  loyaltyConfig: { stampsRequired: 8, rewardText: '1 boisson offerte au choix' },
  loyaltyQr: '',
  events: [],
  offers: [],
  gallery: [],
  tickets: [],
  notifications: [],
  eventFilter: 'all',
  deferredPrompt: null
};

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 3200);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function switchView(viewName) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
  document.getElementById(`view-${viewName}`)?.classList.add('active');
  document.querySelector(`.nav-item[data-view="${viewName}"]`)?.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openModal(title, html) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modalBackdrop').classList.add('open');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.remove('open');
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Erreur serveur');
  return data;
}

// --- PWA & NOTIFICATIONS ---
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  state.deferredPrompt = e;
  document.getElementById('installBanner').style.display = 'flex';
});

document.getElementById('btnInstallApp').addEventListener('click', async () => {
  if (!state.deferredPrompt) return;
  state.deferredPrompt.prompt();
  await state.deferredPrompt.userChoice;
  state.deferredPrompt = null;
  document.getElementById('installBanner').style.display = 'none';
});

function connectNotificationStream() {
  try {
    const es = new EventSource('/api/notifications/stream');
    es.onmessage = (e) => {
      try {
        const notif = JSON.parse(e.data);
        state.notifications.unshift(notif);
        document.getElementById('notifDot').classList.add('show');
        showToast(`🔔 ${notif.title}`);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification(notif.title, { body: notif.message, icon: '/assets/logo.jpg' });
        }
      } catch {}
    };
  } catch {}
}

document.getElementById('btnEnablePush').addEventListener('click', async () => {
  if (!('Notification' in window)) {
    return showToast('Notifications non supportées sur ce navigateur.');
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    showToast('Notifications activées !');
  } else {
    showToast('Permission refusée dans les réglages du navigateur.');
  }
});

document.getElementById('btnNotifModal').addEventListener('click', () => {
  document.getElementById('notifDot').classList.remove('show');
  const html =
    state.notifications.length === 0
      ? '<p style="color:var(--muted);">Aucune notification pour le moment.</p>'
      : state.notifications
          .map(
            (n) => `
      <div class="card" style="margin-bottom:10px;">
        <div style="font-size:11px; color:var(--muted);">${new Date(n.createdAt).toLocaleString('fr-FR')}</div>
        <strong style="color:var(--gold-light);">${escapeHtml(n.title)}</strong>
        <p style="margin:4px 0 0; font-size:13px;">${escapeHtml(n.message)}</p>
      </div>`
          )
          .join('');
  openModal('🔔 Notifications du Bar\'Racuda', html);
});

// --- AUTH & PROFILE ---
function openAuthModal() {
  openModal(
    '🐟 Mon Compte BAR\'RACUDA',
    `
    <p style="font-size:13px; color:var(--muted); margin-top:0;">
      Déjà inscrit ? Entrez simplement votre téléphone ou e-mail. Première visite ? Remplissez les 4 champs.
    </p>
    <form id="modalAuthForm">
      <div class="field"><label>Téléphone *</label><input type="tel" id="mPhone" required placeholder="06 ..." /></div>
      <div class="field"><label>E-mail *</label><input type="email" id="mEmail" required placeholder="exemple@mail.fr" /></div>
      <div class="field"><label>Nom (si 1ère connexion)</label><input type="text" id="mNom" placeholder="Votre nom" /></div>
      <div class="field"><label>Prénom (si 1ère connexion)</label><input type="text" id="mPrenom" placeholder="Votre prénom" /></div>
      <button type="submit" class="btn btn-primary btn-block">Valider</button>
    </form>
    `
  );
  document.getElementById('modalAuthForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/client/auth', {
        method: 'POST',
        body: JSON.stringify({
          Téléphone: document.getElementById('mPhone').value,
          Email: document.getElementById('mEmail').value,
          Nom: document.getElementById('mNom').value,
          Prénom: document.getElementById('mPrenom').value
        })
      });
      applyClientSession(res);
      closeModal();
      showToast(res.isNew ? 'Compte créé ! +1 tampon de bienvenue 🎁' : 'Content de vous revoir !');
    } catch (err) {
      showToast(err.message);
    }
  });
}

function applyClientSession(data) {
  state.client = data.client;
  state.loyalty = data.loyalty;
  state.loyaltyConfig = data.loyaltyConfig || state.loyaltyConfig;
  state.loyaltyQr = data.loyaltyQr || '';
  if (data.tickets) state.tickets = data.tickets;
  localStorage.setItem('barracuda_client_id', String(data.client.id));
  renderClientProfile();
  renderLoyalty();
  renderTickets();
}

function renderClientProfile() {
  const c = state.client;
  const welcomeCard = document.getElementById('welcomeCard');
  const guestCard = document.getElementById('guestCard');
  if (c) {
    welcomeCard.style.display = 'block';
    guestCard.style.display = 'none';
    document.getElementById('welcomeName').textContent = `Bonjour ${c.Prénom || c.Nom || ''} !`;
    const req = state.loyaltyConfig?.stampsRequired || 8;
    const stamps = state.loyalty?.stamps || 0;
    document.getElementById('welcomeStamps').textContent = `🎁 ${stamps} / ${req} tampons fidélité`;

    document.getElementById('profNom').value = c.Nom || '';
    document.getElementById('profPrenom').value = c.Prénom || '';
    document.getElementById('profPhone').value = c.Téléphone || '';
    document.getElementById('profEmail').value = c.Email || '';
    document.getElementById('profOptIn').checked = c['Opt-in'] !== false;
    document.getElementById('btnSaveProfile').textContent = 'Mettre à jour mes informations';
    document.getElementById('btnLogout').style.display = 'block';
  } else {
    welcomeCard.style.display = 'none';
    guestCard.style.display = 'block';
    document.getElementById('btnSaveProfile').textContent = 'Créer mon compte / Me connecter';
    document.getElementById('btnLogout').style.display = 'none';
  }
}

document.getElementById('profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const payload = {
      Nom: document.getElementById('profNom').value,
      Prénom: document.getElementById('profPrenom').value,
      Téléphone: document.getElementById('profPhone').value,
      Email: document.getElementById('profEmail').value,
      'Opt-in': document.getElementById('profOptIn').checked
    };
    if (state.client) {
      await api(`/api/clients/${state.client.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      const refreshed = await api(`/api/client/${state.client.id}/profile`);
      applyClientSession(refreshed);
      showToast('Profil mis à jour !');
    } else {
      const res = await api('/api/client/auth', { method: 'POST', body: JSON.stringify(payload) });
      applyClientSession(res);
      showToast('Bienvenue au BAR\'RACUDA !');
    }
  } catch (err) {
    showToast(err.message);
  }
});

document.getElementById('btnLogout').addEventListener('click', () => {
  localStorage.removeItem('barracuda_client_id');
  state.client = null;
  state.loyalty = null;
  state.tickets = [];
  document.getElementById('profileForm').reset();
  renderClientProfile();
  renderLoyalty();
  renderTickets();
  showToast('Déconnecté.');
});

// --- RENDERERS ---
function renderLoyalty() {
  const notConn = document.getElementById('loyaltyNotConnected');
  const box = document.getElementById('loyaltyCardBox');
  if (!state.client) {
    notConn.style.display = 'block';
    box.style.display = 'none';
    return;
  }
  notConn.style.display = 'none';
  box.style.display = 'block';

  const req = Number(state.loyaltyConfig?.stampsRequired) || 8;
  const stamps = Number(state.loyalty?.stamps) || 0;
  document.getElementById('loyaltyOwnerName').textContent =
    `${state.client.Prénom || ''} ${state.client.Nom || ''}`.trim() || 'Membre';
  document.getElementById('loyaltyRewardDesc').textContent =
    `Objectif : ${req} tampons = ${state.loyaltyConfig?.rewardText || '1 boisson offerte'}`;

  const grid = document.getElementById('stampsGrid');
  grid.innerHTML = '';
  for (let i = 0; i < req; i++) {
    const filled = i < stamps;
    grid.innerHTML += `<div class="stamp-slot ${filled ? 'filled' : ''}">${filled ? '🐟' : i + 1}</div>`;
  }

  const remaining = Math.max(0, req - stamps);
  document.getElementById('loyaltyProgressText').textContent =
    remaining === 0
      ? '🎉 Bravo ! Votre récompense est prête à être réclamée au bar !'
      : `Plus que ${remaining} tampon(s) avant votre récompense !`;

  document.getElementById('loyaltyQrImg').src = state.loyaltyQr;
  const hist = state.loyalty?.history || [];
  document.getElementById('loyaltyHistory').innerHTML =
    hist.length === 0
      ? 'Aucun passage enregistré.'
      : hist
          .slice(0, 8)
          .map(
            (h) =>
              `<div style="display:flex; justify-content:space-between; padding:4px 0; border-bottom:1px solid var(--border);">
                <span>${escapeHtml(h.reason)} (${escapeHtml(h.date)})</span>
                <strong style="color:${h.delta > 0 ? 'var(--success)' : 'var(--gold-light)'};">${h.delta > 0 ? '+' + h.delta : h.delta}</strong>
              </div>`
          )
          .join('');
}

function renderOffers() {
  const el = document.getElementById('offersList');
  const active = state.offers.filter((o) => o.active !== false);
  if (active.length === 0) {
    el.innerHTML = '<div class="card" style="color:var(--muted); font-size:13px;">Aucune offre active pour le moment.</div>';
    return;
  }
  el.innerHTML = active
    .map(
      (o) => `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <strong style="color:var(--cream); font-size:15px;">${escapeHtml(o.title)}</strong>
        <span class="badge ${o.memberOnly ? 'badge-gold' : ''}">${escapeHtml(o.badge || 'Info')}</span>
      </div>
      <p style="margin:0; font-size:13px; color:var(--muted);">${escapeHtml(o.description)}</p>
      ${o.validUntil ? `<div style="margin-top:6px; font-size:11px; color:var(--gold-light);">Valable jusqu'au ${escapeHtml(o.validUntil)}</div>` : ''}
    </div>`
    )
    .join('');
}

function renderEvents() {
  const invitations = state.events.filter((e) => e.Type !== 'Sondage' && e.Statut !== 'Terminé');
  const nextEl = document.getElementById('homeNextEvent');
  if (invitations.length > 0) {
    nextEl.innerHTML = renderEventCard(invitations[0]);
  } else {
    nextEl.innerHTML = '<div class="card" style="color:var(--muted); font-size:13px;">Aucun événement programmé pour l\'instant.</div>';
  }

  const filtered =
    state.eventFilter === 'all'
      ? invitations
      : invitations.filter((e) => (e.meta?.category || 'Soirée') === state.eventFilter);

  const listEl = document.getElementById('eventsList');
  listEl.innerHTML =
    filtered.length === 0
      ? '<div class="card" style="color:var(--muted); font-size:13px;">Aucun événement dans cette catégorie.</div>'
      : filtered.map(renderEventCard).join('');
}

function renderEventCard(ev) {
  const meta = ev.meta || {};
  const priceText = meta.price > 0 ? `${meta.price} €` : 'Gratuit';
  const capText =
    meta.capacity > 0
      ? `${Math.max(0, meta.capacity - (meta.ticketsSold || 0))} / ${meta.capacity} places`
      : 'Entrée libre';
  return `
    <div class="card">
      ${meta.posterUrl ? `<img src="${escapeHtml(meta.posterUrl)}" alt="${escapeHtml(ev.Titre)}" style="width:100%; max-height:220px; object-fit:cover; border-radius:12px; margin-bottom:10px; display:block;" />` : ''}
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <span class="badge">${escapeHtml(meta.category || 'Soirée')}</span>
        <span class="badge badge-green">${escapeHtml(priceText)} • ${escapeHtml(capText)}</span>
      </div>
      <h3 style="margin:4px 0 6px; font-size:16px;">${escapeHtml(ev.Titre)}</h3>
      ${ev['Date événement'] ? `<div style="font-size:13px; color:var(--gold-light); margin-bottom:6px;">📅 ${escapeHtml(ev['Date événement'])}</div>` : ''}
      <p style="margin:0 0 12px; font-size:13px; color:var(--muted);">${escapeHtml(ev.Description || '')}</p>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" style="flex:1;" onclick="openTicketModal('${ev.id}')">🎟️ Réserver / Billet</button>
        ${meta.allowTableBooking ? `<button class="btn btn-outline btn-sm" onclick="openTableModal('${ev.id}')">🪑 Réserver table</button>` : ''}
      </div>
    </div>`;
}

function openTicketModal(eventId) {
  const ev = state.events.find((e) => String(e.id) === String(eventId));
  if (!ev) return;
  const price = ev.meta?.price || 0;
  openModal(
    '🎟️ Billetterie BAR\'RACUDA',
    `
    <h4 style="margin-top:0; color:var(--gold-light);">${escapeHtml(ev.Titre)}</h4>
    <p style="font-size:13px; color:var(--muted);">Tarif : <strong>${price > 0 ? price + ' € / place' : 'Gratuit'}</strong></p>
    <form id="ticketForm">
      <div class="field"><label>Nom complet *</label><input type="text" id="tName" required value="${escapeHtml(state.client ? (state.client.Prénom + ' ' + state.client.Nom).trim() : '')}" /></div>
      <div class="field"><label>Téléphone *</label><input type="tel" id="tPhone" required value="${escapeHtml(state.client?.Téléphone || '')}" /></div>
      <div class="field"><label>E-mail</label><input type="email" id="tEmail" value="${escapeHtml(state.client?.Email || '')}" /></div>
      <div class="field"><label>Nombre de places</label><input type="number" id="tQty" min="1" max="10" value="1" /></div>
      <button type="submit" class="btn btn-primary btn-block">Générer mon billet QR Code</button>
    </form>
    `
  );
  document.getElementById('ticketForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const ticket = await api('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({
          eventId: ev.id,
          clientId: state.client?.id || '',
          clientName: document.getElementById('tName').value,
          clientPhone: document.getElementById('tPhone').value,
          clientEmail: document.getElementById('tEmail').value,
          qty: Number(document.getElementById('tQty').value) || 1
        })
      });
      state.tickets.unshift(ticket);
      renderTickets();
      renderEvents();
      showTicketQrModal(ticket.id);
      showToast('Billet généré avec succès !');
    } catch (err) {
      showToast(err.message);
    }
  });
}

function showTicketQrModal(ticketId) {
  const t = state.tickets.find((x) => x.id === ticketId);
  if (!t) return;
  openModal(
    '🎟️ Votre Billet Électronique',
    `
    <div style="text-align:center;">
      <div class="badge badge-gold" style="margin-bottom:8px;">${escapeHtml(t.code)}</div>
      <h3 style="margin:4px 0;">${escapeHtml(t.eventTitle)}</h3>
      <p style="font-size:13px; color:var(--muted); margin:4px 0 12px;">
        ${escapeHtml(t.clientName)} • ${t.qty} place(s) • ${t.totalPrice > 0 ? t.totalPrice + ' €' : 'Gratuit'}
      </p>
      <div class="qr-box"><img src="${t.qrDataUrl}" alt="QR Billet" /></div>
      <p style="font-size:12px; color:var(--muted);">Présentez ce QR Code à l'entrée du Bar'Racuda.</p>
    </div>
    `
  );
}

function renderTickets() {
  const el = document.getElementById('myTicketsList');
  if (!state.tickets || state.tickets.length === 0) {
    el.innerHTML = '<div class="card" style="color:var(--muted); font-size:13px;">Aucun billet réservé pour le moment.</div>';
    return;
  }
  el.innerHTML = state.tickets
    .map(
      (t) => `
    <div class="card" style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
      <div>
        <div class="badge ${t.used ? 'badge-gold' : 'badge-green'}">${t.used ? 'Validé' : 'Valide'} • ${escapeHtml(t.code)}</div>
        <div style="font-weight:700; margin-top:4px;">${escapeHtml(t.eventTitle)}</div>
        <div style="font-size:12px; color:var(--muted);">${t.qty} place(s)</div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="showTicketQrModal('${t.id}')">Voir QR</button>
    </div>`
    )
    .join('');
}

function openTableModal(eventId) {
  const ev = state.events.find((e) => String(e.id) === String(eventId));
  openModal(
    '🪑 Réserver une table',
    `
    <p style="font-size:13px; color:var(--gold-light); margin-top:0;">${escapeHtml(ev?.Titre || '')}</p>
    <form id="tableForm">
      <div class="field"><label>Nom *</label><input type="text" id="resName" required value="${escapeHtml(state.client ? (state.client.Prénom + ' ' + state.client.Nom).trim() : '')}" /></div>
      <div class="field"><label>Téléphone *</label><input type="tel" id="resPhone" required value="${escapeHtml(state.client?.Téléphone || '')}" /></div>
      <div class="field"><label>Nombre de personnes</label><input type="number" id="resGuests" min="1" max="20" value="4" /></div>
      <div class="field"><label>Heure souhaitée / Précisions</label><input type="text" id="resNotes" placeholder="Ex : 20h00 près de l'écran" /></div>
      <button type="submit" class="btn btn-primary btn-block">Envoyer la demande</button>
    </form>
    `
  );
  document.getElementById('tableForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({
          eventId: ev?.id || '',
          eventTitle: ev?.Titre || 'Réservation table',
          clientName: document.getElementById('resName').value,
          clientPhone: document.getElementById('resPhone').value,
          guests: Number(document.getElementById('resGuests').value) || 2,
          dateTime: ev?.['Date événement'] || '',
          notes: document.getElementById('resNotes').value
        })
      });
      closeModal();
      showToast('Demande de table envoyée au Bar\'Racuda !');
    } catch (err) {
      showToast(err.message);
    }
  });
}

function renderPolls() {
  const polls = state.events.filter((e) => e.Type === 'Sondage' && e.Statut !== 'Terminé');
  const el = document.getElementById('pollsList');
  if (polls.length === 0) {
    el.innerHTML = '<div class="card" style="color:var(--muted); font-size:13px;">Aucun sondage actif en ce moment.</div>';
    return;
  }
  el.innerHTML = polls
    .map((p) => {
      const opts = String(p['Options sondage'] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return `
      <div class="card">
        <span class="badge badge-gold" style="margin-bottom:6px;">Sondage</span>
        <h3 style="margin:4px 0 6px;">${escapeHtml(p.Titre)}</h3>
        <p style="font-size:13px; color:var(--muted); margin:0 0 12px;">${escapeHtml(p.Description || '')}</p>
        ${opts
          .map(
            (opt) => `
          <button class="poll-opt" onclick="votePoll('${p.id}', '${escapeHtml(opt).replace(/'/g, "\\'")}')">
            <span>${escapeHtml(opt)}</span>
            <span style="color:var(--gold-light);">Voter →</span>
          </button>`
          )
          .join('')}
      </div>`;
    })
    .join('');
}

async function votePoll(eventId, choice) {
  const ev = state.events.find((e) => String(e.id) === String(eventId));
  try {
    await api('/api/responses', {
      method: 'POST',
      body: JSON.stringify({
        'Événement ID': eventId,
        'Titre événement': ev?.Titre || '',
        'Nom client': state.client ? `${state.client.Prénom} ${state.client.Nom}`.trim() : 'Client App',
        Email: state.client?.Email || '',
        Téléphone: state.client?.Téléphone || '',
        Réponse: choice
      })
    });
    showToast(`Vote enregistré : "${choice}" ! Merci 🙌`);
  } catch (err) {
    showToast(err.message);
  }
}

function renderGallery() {
  const el = document.getElementById('galleryGrid');
  if (state.gallery.length === 0) {
    el.innerHTML = '<div class="card" style="grid-column:1/-1; color:var(--muted); font-size:13px;">Les photos des prochaines soirées apparaîtront ici !</div>';
    return;
  }
  el.innerHTML = state.gallery
    .map(
      (g) => `
    <div class="gallery-item">
      <img src="${escapeHtml(g.imageUrl)}" alt="${escapeHtml(g.title)}" />
      <div class="gallery-caption"><strong>${escapeHtml(g.title)}</strong></div>
    </div>`
    )
    .join('');
}

// --- EVENT LISTENERS ---
document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

document.querySelectorAll('#eventFilterChips .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#eventFilterChips .chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    state.eventFilter = chip.dataset.cat;
    renderEvents();
  });
});

document.getElementById('ideaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/ideas', {
      method: 'POST',
      body: JSON.stringify({
        clientName: state.client ? `${state.client.Prénom} ${state.client.Nom}`.trim() : 'Client App',
        clientContact: state.client?.Téléphone || state.client?.Email || '',
        title: document.getElementById('ideaTitle').value,
        description: document.getElementById('ideaDesc').value
      })
    });
    document.getElementById('ideaForm').reset();
    showToast('Merci ! Votre idée a bien été transmise au gérant.');
  } catch (err) {
    showToast(err.message);
  }
});

// --- INIT ---
async function init() {
  try {
    const [status, eventsRes, offersRes, galleryRes, notifsRes] = await Promise.all([
      api('/api/status'),
      api('/api/events'),
      api('/api/offers'),
      api('/api/gallery'),
      api('/api/notifications')
    ]);
    state.status = status;
    state.loyaltyConfig = status.loyalty || state.loyaltyConfig;
    state.events = eventsRes.items || [];
    state.offers = offersRes.items || [];
    state.gallery = galleryRes.items || [];
    state.notifications = notifsRes.items || [];

    const info = status.barInfo || {};
    document.getElementById('barName').textContent = info.name || "BAR'RACUDA";
    document.getElementById('barSubtitle').textContent = `${info.subtitle || 'Café - PMU'} • Bouchain`;
    document.getElementById('btnGoogleReview').href = info.googleReviewUrl || '#';
    document.getElementById('btnCallBar').href = `tel:${(info.phone || '0649564084').replace(/\s+/g, '')}`;
    document.getElementById('btnMapsBar').href = info.mapsUrl || '#';
    document.getElementById('footerAddress').textContent = info.address || '';
    document.getElementById('footerPhone').textContent = info.phone || '';

    const savedId = localStorage.getItem('barracuda_client_id');
    if (savedId) {
      try {
        const prof = await api(`/api/client/${encodeURIComponent(savedId)}/profile`);
        applyClientSession(prof);
      } catch {
        localStorage.removeItem('barracuda_client_id');
      }
    } else {
      renderClientProfile();
      renderLoyalty();
    }

    renderOffers();
    renderEvents();
    renderPolls();
    renderGallery();
    renderTickets();
    connectNotificationStream();
  } catch (err) {
    showToast('Erreur de chargement: ' + err.message);
  }
}

init();
