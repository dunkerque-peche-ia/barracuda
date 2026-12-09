let state = {
  status: null,
  config: null,
  clients: [],
  events: [],
  responses: [],
  tickets: [],
  loyalty: {},
  offers: [],
  gallery: [],
  reservations: [],
  ideas: []
};

function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3200);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erreur (${res.status})`);
  }
  return data;
}

function switchTab(tabName) {
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabName}`);
  });
}

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('baserowStatusPill').addEventListener('click', () => switchTab('settings'));

async function loadAll() {
  try {
    const [status, config, clientsRes, eventsRes, responsesRes, ticketsRes, loyaltyRes, offersRes, galleryRes, resRes, ideasRes] =
      await Promise.all([
        api('/api/status'),
        api('/api/config'),
        api('/api/clients'),
        api('/api/events'),
        api('/api/responses'),
        api('/api/tickets'),
        api('/api/loyalty'),
        api('/api/offers'),
        api('/api/gallery'),
        api('/api/reservations'),
        api('/api/ideas')
      ]);

    state.status = status;
    state.config = config;
    state.clients = clientsRes.items || [];
    state.events = eventsRes.items || [];
    state.responses = responsesRes.items || [];
    state.tickets = ticketsRes.items || [];
    state.loyalty = loyaltyRes.loyalty || {};
    state.offers = offersRes.items || [];
    state.gallery = galleryRes.items || [];
    state.reservations = resRes.items || [];
    state.ideas = ideasRes.items || [];

    renderStatus();
    renderDashboard();
    renderClients();
    renderEvents();
    renderAdminTickets();
    renderAdminLoyalty();
    renderSmsClients();
    renderAdminOffers();
    renderAdminReservations();
    renderAdminIdeas();
    renderAdminGallery();
    fillSettingsForm();
  } catch (err) {
    showToast(`Erreur de chargement : ${err.message}`);
  }
}

function renderStatus() {
  const ready = Boolean(state.status?.baserowReady);
  const dot = document.getElementById('baserowDot');
  const txt = document.getElementById('baserowStatusText');
  const banner = document.getElementById('demoBanner');

  dot.classList.toggle('ok', ready);
  txt.textContent = ready ? 'Base Cloud connectée' : 'Mode local actif';
  banner.style.display = ready ? 'none' : 'block';
  const cloudBadge = document.getElementById('cloudDbStatusBadge');
  if (cloudBadge) {
    cloudBadge.textContent = ready
      ? '✅ Base de données Cloud connectée et opérationnelle'
      : '⚠️ Mode local actif (contactez Dunkirk Informatique pour activer le Cloud)';
    cloudBadge.style.color = ready ? 'var(--success)' : 'var(--warning)';
  }
}

function renderDashboard() {
  const optInCount = state.clients.filter((c) => c['Opt-in'] !== false).length;
  const activeEvents = state.events.filter((e) => e.Statut !== 'Terminé').length;

  document.getElementById('statClients').textContent = state.clients.length;
  document.getElementById('statOptIn').textContent = `${optInCount} avec accord contact`;
  document.getElementById('statEvents').textContent = state.events.length;
  document.getElementById('statActiveEvents').textContent = `${activeEvents} actif(s)`;
  document.getElementById('statResponses').textContent = state.responses.length;

  const recentEl = document.getElementById('recentResponsesList');
  if (state.responses.length === 0) {
    recentEl.innerHTML = '<p style="color:var(--muted);">Aucune réponse reçue pour le moment.</p>';
    return;
  }

  recentEl.innerHTML = state.responses
    .slice(0, 6)
    .map(
      (r) => `
      <div style="padding:10px 0; border-bottom:1px solid var(--border);">
        <div style="display:flex; justify-content:space-between; gap:8px;">
          <strong style="color:var(--text);">${escapeHtml(r['Nom client'] || 'Anonyme')}</strong>
          <span class="badge badge-ok">${escapeHtml(r.Réponse)}</span>
        </div>
        <div style="font-size:12px; color:var(--muted); margin-top:2px;">
          ${escapeHtml(r['Titre événement'])} • ${escapeHtml(r['Date réponse'] || '')}
        </div>
        ${r.Commentaire ? `<div style="font-size:13px; margin-top:4px; color:#cbd5e1;">« ${escapeHtml(r.Commentaire)} »</div>` : ''}
      </div>`
    )
    .join('');
}

function renderClients() {
  const q = (document.getElementById('clientSearch').value || '').toLowerCase().trim();
  const filtered = state.clients.filter((c) => {
    const hay = `${c.Prénom || ''} ${c.Nom || ''} ${c.Email || ''} ${c.Téléphone || ''} ${c.Notes || ''}`.toLowerCase();
    return hay.includes(q);
  });

  document.getElementById('clientsCountLabel').textContent = `${filtered.length} client(s)`;
  const tbody = document.getElementById('clientsTableBody');

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--muted);">Aucun client trouvé.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)}</strong></td>
        <td>${escapeHtml(c.Email || '—')}</td>
        <td>${escapeHtml(c.Téléphone || '—')}</td>
        <td style="max-width:220px; color:var(--muted);">${escapeHtml(c.Notes || '—')}</td>
        <td>${c['Opt-in'] !== false ? '<span class="badge badge-ok">Oui</span>' : '<span class="badge badge-muted">Non</span>'}</td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" onclick="editClient('${escapeHtml(c.id)}')">✏️</button>
            <button class="btn btn-sm btn-danger" onclick="removeClient('${escapeHtml(c.id)}')">🗑️</button>
          </div>
        </td>
      </tr>`
    )
    .join('');
}

function renderEvents() {
  const container = document.getElementById('eventsList');
  if (state.events.length === 0) {
    container.innerHTML =
      '<div class="card" style="text-align:center; color:var(--muted);">Aucun événement ou sondage créé pour le moment.</div>';
    return;
  }

  const baseUrl = state.status?.baseUrl || window.location.origin;

  container.innerHTML = state.events
    .map((ev) => {
      const evResponses = state.responses.filter((r) => String(r['Événement ID']) === String(ev.id));
      const options = String(ev['Options sondage'] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const total = evResponses.length;
      const statsHtml =
        options.length > 0
          ? `<div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border);">
              <div style="font-size:13px; font-weight:700; color:var(--muted); margin-bottom:8px;">
                Résultats (${total} réponse${total > 1 ? 's' : ''})
              </div>
              ${options
                .map((opt) => {
                  const count = evResponses.filter((r) => r.Réponse === opt).length;
                  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                  return `
                  <div class="progress-row">
                    <div class="progress-label">
                      <span>${escapeHtml(opt)}</span>
                      <span>${count} (${pct}%)</span>
                    </div>
                    <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
                  </div>`;
                })
                .join('')}
            </div>`
          : '';

      const publicLink = `${baseUrl}/repondre/${encodeURIComponent(ev.id)}`;
      const shareText = `${ev.Type === 'Sondage' ? '📊 Sondage BAR\'RACUDA' : '🎉 Invitation BAR\'RACUDA'} : ${ev.Titre}\nRépondez en 1 clic ici : ${publicLink}`;
      const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

      return `
      <div class="event-card">
        ${ev.meta?.posterUrl ? `<img src="${escapeHtml(ev.meta.posterUrl)}" alt="${escapeHtml(ev.Titre)}" style="width:100%; max-height:220px; object-fit:cover; border-radius:10px; margin-bottom:12px; display:block;" />` : ''}
        <div class="event-header">
          <div>
            <span class="badge ${ev.Type === 'Sondage' ? 'badge-sondage' : 'badge-invitation'}">
              ${ev.Type === 'Sondage' ? '📊 Sondage' : '🎉 Invitation'}
            </span>
            <span class="badge ${ev.Statut === 'Terminé' ? 'badge-muted' : 'badge-ok'}" style="margin-left:6px;">
              ${escapeHtml(ev.Statut || 'Actif')}
            </span>
            <h3 style="margin:8px 0 4px; color:var(--gold-light);">${escapeHtml(ev.Titre)}</h3>
            <div style="font-size:13px; color:var(--muted);">
              ${ev['Date événement'] ? `📅 ${escapeHtml(ev['Date événement'])} • ` : ''}
              📍 ${escapeHtml(ev.Lieu || "BAR'RACUDA Bouchain")}
            </div>
          </div>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" onclick="editEvent('${escapeHtml(ev.id)}')">✏️ Modifier</button>
            <button class="btn btn-sm btn-danger" onclick="removeEvent('${escapeHtml(ev.id)}')">🗑️</button>
          </div>
        </div>
        ${ev.Description ? `<p style="margin:12px 0 0; color:#cbd5e1; white-space:pre-line;">${escapeHtml(ev.Description)}</p>` : ''}
        ${statsHtml}
        <div class="event-actions">
          <button class="btn btn-primary btn-sm" onclick="sendEventEmails('${escapeHtml(ev.id)}')">✉️ Envoyer par Email</button>
          <a class="btn btn-success btn-sm" href="${waUrl}" target="_blank" rel="noopener">💬 Partager WhatsApp</a>
          <button class="btn btn-sm" onclick="copyLink('${escapeHtml(publicLink)}')">🔗 Copier le lien</button>
          <button class="btn btn-sm" onclick="showEventQrCode('${escapeHtml(ev.id)}', '${escapeHtml(ev.Titre)}')">📱 QR Code</button>
          <a class="btn btn-sm" href="/repondre/${encodeURIComponent(ev.id)}" target="_blank">👁️ Voir le formulaire</a>
        </div>
      </div>`;
    })
    .join('');
}

// --- MODALS ---
function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

function openClientModal(client = null) {
  document.getElementById('clientModalTitle').textContent = client ? 'Modifier le client' : 'Nouveau client';
  document.getElementById('clientId').value = client?.id || '';
  document.getElementById('clientPrenom').value = client?.Prénom || '';
  document.getElementById('clientNom').value = client?.Nom || '';
  document.getElementById('clientEmail').value = client?.Email || '';
  document.getElementById('clientPhone').value = client?.Téléphone || '';
  document.getElementById('clientNotes').value = client?.Notes || '';
  document.getElementById('clientOptIn').checked = client ? client['Opt-in'] !== false : true;
  openModal('clientModal');
}

function editClient(id) {
  const client = state.clients.find((c) => String(c.id) === String(id));
  if (client) openClientModal(client);
}

async function saveClient() {
  const id = document.getElementById('clientId').value;
  const payload = {
    Prénom: document.getElementById('clientPrenom').value,
    Nom: document.getElementById('clientNom').value,
    Email: document.getElementById('clientEmail').value,
    Téléphone: document.getElementById('clientPhone').value,
    Notes: document.getElementById('clientNotes').value,
    'Opt-in': document.getElementById('clientOptIn').checked
  };

  try {
    if (id) {
      await api(`/api/clients/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
      showToast('Client mis à jour !');
    } else {
      await api('/api/clients', { method: 'POST', body: JSON.stringify(payload) });
      showToast('Client enregistré !');
    }
    closeModal('clientModal');
    await // --- BILLETTERIE & FIDELITE ---
function renderAdminTickets() {
  const el = document.getElementById('adminTicketsList');
  if (!el) return;
  if (state.tickets.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun billet réservé.</p>';
    return;
  }
  el.innerHTML = state.tickets
    .map(
      (t) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(t.code)}</strong> — ${escapeHtml(t.clientName)} (${t.qty} pl.)<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(t.eventTitle)}</span>
      </div>
      <span class="badge ${t.used ? 'badge-gold' : 'badge-ok'}">${t.used ? 'Validé' : 'Valide'}</span>
    </div>`
    )
    .join('');
}

async function verifyTicket() {
  const code = document.getElementById('verifyTicketCode').value.trim();
  const box = document.getElementById('verifyTicketResult');
  try {
    const res = await api('/api/tickets/verify', { method: 'POST', body: JSON.stringify({ code }) });
    box.innerHTML = `<div class="alert alert-success">✅ ${escapeHtml(res.message)} — ${escapeHtml(res.ticket.clientName)} (${res.ticket.qty} place(s))</div>`;
    document.getElementById('verifyTicketCode').value = '';
    await loadAll();
  } catch (err) {
    box.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminLoyalty() {
  const el = document.getElementById('adminLoyaltyList');
  if (!el) return;
  const q = (document.getElementById('loyaltySearch')?.value || '').toLowerCase();
  const req = state.config?.loyalty?.stampsRequired || 8;
  const filtered = state.clients.filter((c) =>
    `${c.Prénom} ${c.Nom} ${c.Téléphone}`.toLowerCase().includes(q)
  );
  if (filtered.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun client trouvé.</p>';
    return;
  }
  el.innerHTML = filtered
    .map((c) => {
      const loy = state.loyalty[String(c.id)] || { stamps: 0, rewardsClaimed: 0 };
      const canClaim = loy.stamps >= req;
      return `
      <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)}</strong>
          <div style="font-size:12px; color:var(--muted);">${loy.stamps} / ${req} tampons • ${loy.rewardsClaimed || 0} récompense(s)</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm btn-primary" onclick="stampClient('${c.id}', 1)">+1 Tampon</button>
          ${canClaim ? `<button class="btn btn-sm" onclick="claimClientReward('${c.id}')">🎁 Offrir</button>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

async function stampClient(clientId, delta) {
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    });
    showToast('+1 tampon ajouté !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function claimClientReward(clientId) {
  if (!confirm('Valider la récompense fidélité pour ce client ?')) return;
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ claim: true })
    });
    showToast('Récompense validée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

// --- PUSH, SMS & OFFRES ---
async function sendPushAlert() {
  const title = document.getElementById('pushTitle').value.trim();
  const message = document.getElementById('pushMessage').value.trim();
  if (!title || !message) return showToast('Titre et message requis.');
  try {
    await api('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ title, message, channel: 'push', targetCount: state.clients.length })
    });
    document.getElementById('pushTitle').value = '';
    document.getElementById('pushMessage').value = '';
    showToast('Notification Push envoyée aux téléphones !');
  } catch (err) {
    showToast(err.message);
  }
}

function renderSmsClients() {
  const el = document.getElementById('smsClientsCheckboxes');
  if (!el) return;
  const withPhone = state.clients.filter((c) => c.Téléphone && c['Opt-in'] !== false);
  if (withPhone.length === 0) {
    el.innerHTML = '<span style="color:var(--muted); font-size:12px;">Aucun client avec téléphone et accord.</span>';
    return;
  }
  el.innerHTML = withPhone
    .map(
      (c) => `
    <label style="display:flex; align-items:center; gap:6px; font-size:13px; padding:3px 0;">
      <input type="checkbox" class="sms-cb" value="${escapeHtml(c.Téléphone)}" checked />
      <span>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)} (${escapeHtml(c.Téléphone)})</span>
    </label>`
    )
    .join('');
}

function getSelectedSmsNumbers() {
  return Array.from(document.querySelectorAll('.sms-cb:checked')).map((cb) =>
    cb.value.replace(/\s+/g, '')
  );
}

function launchSmsApp() {
  const nums = getSelectedSmsNumbers();
  const msg = document.getElementById('smsMessage').value.trim();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  const sep = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? '&' : '?';
  window.location.href = `sms:${nums.join(',')}${sep}body=${encodeURIComponent(msg)}`;
}

function copySmsNumbers() {
  const nums = getSelectedSmsNumbers();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  copyLink(nums.join(', '));
}

function renderAdminOffers() {
  const el = document.getElementById('adminOffersList');
  if (!el) return;
  el.innerHTML = state.offers
    .map(
      (o) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(o.title)}</strong> <span class="badge">${escapeHtml(o.badge)}</span>
        <div style="font-size:12px; color:var(--muted);">${escapeHtml(o.description)}</div>
      </div>
      <button class="btn btn-sm" onclick="deleteOffer('${o.id}')">🗑️</button>
    </div>`
    )
    .join('');
}

async function createOffer() {
  const title = document.getElementById('offerTitle').value.trim();
  if (!title) return showToast('Titre requis.');
  try {
    await api('/api/offers', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description: document.getElementById('offerDesc').value.trim(),
        badge: document.getElementById('offerBadge').value.trim() || 'Offre',
        validUntil: document.getElementById('offerValidUntil').value,
        memberOnly: document.getElementById('offerMemberOnly').checked
      })
    });
    document.getElementById('offerTitle').value = '';
    document.getElementById('offerDesc').value = '';
    showToast('Offre publiée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteOffer(id) {
  await api(`/api/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

// --- TABLES, IDEES & GALERIE ---
function renderAdminReservations() {
  const el = document.getElementById('adminReservationsList');
  if (!el) return;
  if (state.reservations.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune demande de réservation.</p>';
    return;
  }
  el.innerHTML = state.reservations
    .map(
      (r) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(r.clientName)}</strong> (${r.guests} pers.) — ${escapeHtml(r.clientPhone)}<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(r.eventTitle)} • ${escapeHtml(r.notes || '')}</span>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <span class="badge ${r.status === 'Confirmée' ? 'badge-ok' : ''}">${escapeHtml(r.status)}</span>
        ${r.status !== 'Confirmée' ? `<button class="btn btn-sm btn-primary" onclick="confirmReservation('${r.id}')">✓</button>` : ''}
      </div>
    </div>`
    )
    .join('');
}

async function confirmReservation(id) {
  await api(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Confirmée' })
  });
  showToast('Réservation confirmée !');
  await loadAll();
}

function renderAdminIdeas() {
  const el = document.getElementById('adminIdeasList');
  if (!el) return;
  if (state.ideas.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune idée proposée.</p>';
    return;
  }
  el.innerHTML = state.ideas
    .map(
      (i) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border);">
      <strong>${escapeHtml(i.title)}</strong> <span style="font-size:12px; color:var(--muted);">par ${escapeHtml(i.clientName)}</span>
      <div style="font-size:13px; color:var(--muted);">${escapeHtml(i.description)}</div>
    </div>`
    )
    .join('');
}

function renderAdminGallery() {
  const el = document.getElementById('adminGalleryList');
  if (!el) return;
  el.innerHTML = state.gallery
    .map(
      (g) => `
    <div style="border:1px solid var(--border); border-radius:10px; overflow:hidden; background:var(--surface-2);">
      <img src="${escapeHtml(g.imageUrl)}" style="width:100%; height:110px; object-fit:cover; display:block;" />
      <div style="padding:6px 8px; display:flex; justify-content:space-between; align-items:center; font-size:12px;">
        <span>${escapeHtml(g.title)}</span>
        <button class="btn btn-sm" onclick="deleteGallery('${g.id}')">🗑️</button>
      </div>
    </div>`
    )
    .join('');
}

async function uploadGalleryPhoto() {
  const fileInput = document.getElementById('galleryFile');
  const title = document.getElementById('galleryTitle').value.trim() || "Soirée au BAR'RACUDA";
  const file = fileInput.files?.[0];
  if (!file) return showToast('Sélectionnez une image.');
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api('/api/gallery', {
        method: 'POST',
        body: JSON.stringify({ title, imageUrl: reader.result })
      });
      fileInput.value = '';
      document.getElementById('galleryTitle').value = '';
      showToast('Photo ajoutée à la galerie !');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteGallery(id) {
  await api(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function removeClient(id) {
  if (!confirm('Supprimer ce client ?')) return;
  try {
    await api(`/api/clients/${encodeURIComponent(id)}`, { method: 'DELETE' });
    showToast('Client supprimé.');
    await // --- BILLETTERIE & FIDELITE ---
function renderAdminTickets() {
  const el = document.getElementById('adminTicketsList');
  if (!el) return;
  if (state.tickets.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun billet réservé.</p>';
    return;
  }
  el.innerHTML = state.tickets
    .map(
      (t) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(t.code)}</strong> — ${escapeHtml(t.clientName)} (${t.qty} pl.)<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(t.eventTitle)}</span>
      </div>
      <span class="badge ${t.used ? 'badge-gold' : 'badge-ok'}">${t.used ? 'Validé' : 'Valide'}</span>
    </div>`
    )
    .join('');
}

async function verifyTicket() {
  const code = document.getElementById('verifyTicketCode').value.trim();
  const box = document.getElementById('verifyTicketResult');
  try {
    const res = await api('/api/tickets/verify', { method: 'POST', body: JSON.stringify({ code }) });
    box.innerHTML = `<div class="alert alert-success">✅ ${escapeHtml(res.message)} — ${escapeHtml(res.ticket.clientName)} (${res.ticket.qty} place(s))</div>`;
    document.getElementById('verifyTicketCode').value = '';
    await loadAll();
  } catch (err) {
    box.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminLoyalty() {
  const el = document.getElementById('adminLoyaltyList');
  if (!el) return;
  const q = (document.getElementById('loyaltySearch')?.value || '').toLowerCase();
  const req = state.config?.loyalty?.stampsRequired || 8;
  const filtered = state.clients.filter((c) =>
    `${c.Prénom} ${c.Nom} ${c.Téléphone}`.toLowerCase().includes(q)
  );
  if (filtered.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun client trouvé.</p>';
    return;
  }
  el.innerHTML = filtered
    .map((c) => {
      const loy = state.loyalty[String(c.id)] || { stamps: 0, rewardsClaimed: 0 };
      const canClaim = loy.stamps >= req;
      return `
      <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)}</strong>
          <div style="font-size:12px; color:var(--muted);">${loy.stamps} / ${req} tampons • ${loy.rewardsClaimed || 0} récompense(s)</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm btn-primary" onclick="stampClient('${c.id}', 1)">+1 Tampon</button>
          ${canClaim ? `<button class="btn btn-sm" onclick="claimClientReward('${c.id}')">🎁 Offrir</button>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

async function stampClient(clientId, delta) {
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    });
    showToast('+1 tampon ajouté !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function claimClientReward(clientId) {
  if (!confirm('Valider la récompense fidélité pour ce client ?')) return;
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ claim: true })
    });
    showToast('Récompense validée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

// --- PUSH, SMS & OFFRES ---
async function sendPushAlert() {
  const title = document.getElementById('pushTitle').value.trim();
  const message = document.getElementById('pushMessage').value.trim();
  if (!title || !message) return showToast('Titre et message requis.');
  try {
    await api('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ title, message, channel: 'push', targetCount: state.clients.length })
    });
    document.getElementById('pushTitle').value = '';
    document.getElementById('pushMessage').value = '';
    showToast('Notification Push envoyée aux téléphones !');
  } catch (err) {
    showToast(err.message);
  }
}

function renderSmsClients() {
  const el = document.getElementById('smsClientsCheckboxes');
  if (!el) return;
  const withPhone = state.clients.filter((c) => c.Téléphone && c['Opt-in'] !== false);
  if (withPhone.length === 0) {
    el.innerHTML = '<span style="color:var(--muted); font-size:12px;">Aucun client avec téléphone et accord.</span>';
    return;
  }
  el.innerHTML = withPhone
    .map(
      (c) => `
    <label style="display:flex; align-items:center; gap:6px; font-size:13px; padding:3px 0;">
      <input type="checkbox" class="sms-cb" value="${escapeHtml(c.Téléphone)}" checked />
      <span>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)} (${escapeHtml(c.Téléphone)})</span>
    </label>`
    )
    .join('');
}

function getSelectedSmsNumbers() {
  return Array.from(document.querySelectorAll('.sms-cb:checked')).map((cb) =>
    cb.value.replace(/\s+/g, '')
  );
}

function launchSmsApp() {
  const nums = getSelectedSmsNumbers();
  const msg = document.getElementById('smsMessage').value.trim();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  const sep = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? '&' : '?';
  window.location.href = `sms:${nums.join(',')}${sep}body=${encodeURIComponent(msg)}`;
}

function copySmsNumbers() {
  const nums = getSelectedSmsNumbers();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  copyLink(nums.join(', '));
}

function renderAdminOffers() {
  const el = document.getElementById('adminOffersList');
  if (!el) return;
  el.innerHTML = state.offers
    .map(
      (o) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(o.title)}</strong> <span class="badge">${escapeHtml(o.badge)}</span>
        <div style="font-size:12px; color:var(--muted);">${escapeHtml(o.description)}</div>
      </div>
      <button class="btn btn-sm" onclick="deleteOffer('${o.id}')">🗑️</button>
    </div>`
    )
    .join('');
}

async function createOffer() {
  const title = document.getElementById('offerTitle').value.trim();
  if (!title) return showToast('Titre requis.');
  try {
    await api('/api/offers', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description: document.getElementById('offerDesc').value.trim(),
        badge: document.getElementById('offerBadge').value.trim() || 'Offre',
        validUntil: document.getElementById('offerValidUntil').value,
        memberOnly: document.getElementById('offerMemberOnly').checked
      })
    });
    document.getElementById('offerTitle').value = '';
    document.getElementById('offerDesc').value = '';
    showToast('Offre publiée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteOffer(id) {
  await api(`/api/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

// --- TABLES, IDEES & GALERIE ---
function renderAdminReservations() {
  const el = document.getElementById('adminReservationsList');
  if (!el) return;
  if (state.reservations.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune demande de réservation.</p>';
    return;
  }
  el.innerHTML = state.reservations
    .map(
      (r) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(r.clientName)}</strong> (${r.guests} pers.) — ${escapeHtml(r.clientPhone)}<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(r.eventTitle)} • ${escapeHtml(r.notes || '')}</span>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <span class="badge ${r.status === 'Confirmée' ? 'badge-ok' : ''}">${escapeHtml(r.status)}</span>
        ${r.status !== 'Confirmée' ? `<button class="btn btn-sm btn-primary" onclick="confirmReservation('${r.id}')">✓</button>` : ''}
      </div>
    </div>`
    )
    .join('');
}

async function confirmReservation(id) {
  await api(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Confirmée' })
  });
  showToast('Réservation confirmée !');
  await loadAll();
}

function renderAdminIdeas() {
  const el = document.getElementById('adminIdeasList');
  if (!el) return;
  if (state.ideas.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune idée proposée.</p>';
    return;
  }
  el.innerHTML = state.ideas
    .map(
      (i) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border);">
      <strong>${escapeHtml(i.title)}</strong> <span style="font-size:12px; color:var(--muted);">par ${escapeHtml(i.clientName)}</span>
      <div style="font-size:13px; color:var(--muted);">${escapeHtml(i.description)}</div>
    </div>`
    )
    .join('');
}

function renderAdminGallery() {
  const el = document.getElementById('adminGalleryList');
  if (!el) return;
  el.innerHTML = state.gallery
    .map(
      (g) => `
    <div style="border:1px solid var(--border); border-radius:10px; overflow:hidden; background:var(--surface-2);">
      <img src="${escapeHtml(g.imageUrl)}" style="width:100%; height:110px; object-fit:cover; display:block;" />
      <div style="padding:6px 8px; display:flex; justify-content:space-between; align-items:center; font-size:12px;">
        <span>${escapeHtml(g.title)}</span>
        <button class="btn btn-sm" onclick="deleteGallery('${g.id}')">🗑️</button>
      </div>
    </div>`
    )
    .join('');
}

async function uploadGalleryPhoto() {
  const fileInput = document.getElementById('galleryFile');
  const title = document.getElementById('galleryTitle').value.trim() || "Soirée au BAR'RACUDA";
  const file = fileInput.files?.[0];
  if (!file) return showToast('Sélectionnez une image.');
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api('/api/gallery', {
        method: 'POST',
        body: JSON.stringify({ title, imageUrl: reader.result })
      });
      fileInput.value = '';
      document.getElementById('galleryTitle').value = '';
      showToast('Photo ajoutée à la galerie !');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteGallery(id) {
  await api(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

function onEventTypeChange() {
  const type = document.getElementById('eventType').value;
  const optInput = document.getElementById('eventOptions');
  if (!document.getElementById('eventId').value) {
    optInput.value =
      type === 'Sondage'
        ? 'Soirée Karaoké, Tournoi de Belote, Blind Test, Retransmission Match'
        : 'Oui, je participe !, Peut-être, Non disponible';
  }
}

function setEventPosterPreview(url) {
  const hidden = document.getElementById('eventPosterData');
  const prev = document.getElementById('eventPosterPreview');
  if (!hidden || !prev) return;
  hidden.value = url || '';
  if (url) {
    prev.src = url;
    prev.style.display = 'block';
  } else {
    prev.src = '';
    prev.style.display = 'none';
  }
}

function onEventPosterFileChange(input) {
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxW = 1000;
      const scale = img.width > maxW ? maxW / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setEventPosterPreview(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => setEventPosterPreview(reader.result);
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function clearEventPoster() {
  const f = document.getElementById('eventPosterFile');
  if (f) f.value = '';
  setEventPosterPreview('');
}

function openEventModal(defaultType = 'Invitation', ev = null) {
  document.getElementById('eventModalTitle').textContent = ev
    ? "Modifier l'événement / sondage"
    : defaultType === 'Sondage'
      ? "Nouveau sondage d'intéressement"
      : 'Nouvelle invitation';
  document.getElementById('eventId').value = ev?.id || '';
  document.getElementById('eventType').value = ev?.Type || defaultType;
  document.getElementById('eventCategory').value = ev?.meta?.category || 'Soirée';
  document.getElementById('eventTitle').value = ev?.Titre || '';
  document.getElementById('eventDate').value = ev?.['Date événement'] || '';
  document.getElementById('eventPrice').value = ev?.meta?.price ?? 0;
  document.getElementById('eventCapacity').value = ev?.meta?.capacity ?? 0;
  document.getElementById('eventAllowTable').checked = ev?.meta?.allowTableBooking !== false;
  document.getElementById('eventStatus').value = ev?.Statut || 'Actif';
  document.getElementById('eventLocation').value =
    ev?.Lieu || "BAR'RACUDA - 678, rue Hubert Gallez, 59111 Bouchain";
  const fileIn = document.getElementById('eventPosterFile');
  if (fileIn) fileIn.value = '';
  setEventPosterPreview(ev?.meta?.posterUrl || '');
  document.getElementById('eventDescription').value = ev?.Description || '';
  document.getElementById('eventOptions').value =
    ev?.['Options sondage'] ||
    (defaultType === 'Sondage'
      ? 'Soirée Karaoké, Tournoi de Belote, Blind Test, Retransmission Match'
      : 'Oui, je participe !, Peut-être, Non disponible');
  openModal('eventModal');
}

function editEvent(id) {
  const ev = state.events.find((e) => String(e.id) === String(id));
  if (ev) openEventModal(ev.Type, ev);
}

async function saveEvent() {
  const id = document.getElementById('eventId').value;
  const payload = {
    Type: document.getElementById('eventType').value,
    Titre: document.getElementById('eventTitle').value,
    'Date événement': document.getElementById('eventDate').value,
    Statut: document.getElementById('eventStatus').value,
    Lieu: document.getElementById('eventLocation').value,
    Description: document.getElementById('eventDescription').value,
    'Options sondage': document.getElementById('eventOptions').value,
    meta: {
      category: document.getElementById('eventCategory').value,
      price: Number(document.getElementById('eventPrice').value) || 0,
      capacity: Number(document.getElementById('eventCapacity').value) || 0,
      allowTableBooking: document.getElementById('eventAllowTable').checked,
      ticketingEnabled: true,
      posterUrl: document.getElementById('eventPosterData')?.value || ''
    }
  };

  try {
    if (id) {
      await api(`/api/events/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
      showToast('Mis à jour !');
    } else {
      await api('/api/events', { method: 'POST', body: JSON.stringify(payload) });
      showToast('Créé avec succès !');
    }
    closeModal('eventModal');
    await // --- BILLETTERIE & FIDELITE ---
function renderAdminTickets() {
  const el = document.getElementById('adminTicketsList');
  if (!el) return;
  if (state.tickets.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun billet réservé.</p>';
    return;
  }
  el.innerHTML = state.tickets
    .map(
      (t) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(t.code)}</strong> — ${escapeHtml(t.clientName)} (${t.qty} pl.)<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(t.eventTitle)}</span>
      </div>
      <span class="badge ${t.used ? 'badge-gold' : 'badge-ok'}">${t.used ? 'Validé' : 'Valide'}</span>
    </div>`
    )
    .join('');
}

async function verifyTicket() {
  const code = document.getElementById('verifyTicketCode').value.trim();
  const box = document.getElementById('verifyTicketResult');
  try {
    const res = await api('/api/tickets/verify', { method: 'POST', body: JSON.stringify({ code }) });
    box.innerHTML = `<div class="alert alert-success">✅ ${escapeHtml(res.message)} — ${escapeHtml(res.ticket.clientName)} (${res.ticket.qty} place(s))</div>`;
    document.getElementById('verifyTicketCode').value = '';
    await loadAll();
  } catch (err) {
    box.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminLoyalty() {
  const el = document.getElementById('adminLoyaltyList');
  if (!el) return;
  const q = (document.getElementById('loyaltySearch')?.value || '').toLowerCase();
  const req = state.config?.loyalty?.stampsRequired || 8;
  const filtered = state.clients.filter((c) =>
    `${c.Prénom} ${c.Nom} ${c.Téléphone}`.toLowerCase().includes(q)
  );
  if (filtered.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun client trouvé.</p>';
    return;
  }
  el.innerHTML = filtered
    .map((c) => {
      const loy = state.loyalty[String(c.id)] || { stamps: 0, rewardsClaimed: 0 };
      const canClaim = loy.stamps >= req;
      return `
      <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)}</strong>
          <div style="font-size:12px; color:var(--muted);">${loy.stamps} / ${req} tampons • ${loy.rewardsClaimed || 0} récompense(s)</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm btn-primary" onclick="stampClient('${c.id}', 1)">+1 Tampon</button>
          ${canClaim ? `<button class="btn btn-sm" onclick="claimClientReward('${c.id}')">🎁 Offrir</button>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

async function stampClient(clientId, delta) {
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    });
    showToast('+1 tampon ajouté !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function claimClientReward(clientId) {
  if (!confirm('Valider la récompense fidélité pour ce client ?')) return;
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ claim: true })
    });
    showToast('Récompense validée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

// --- PUSH, SMS & OFFRES ---
async function sendPushAlert() {
  const title = document.getElementById('pushTitle').value.trim();
  const message = document.getElementById('pushMessage').value.trim();
  if (!title || !message) return showToast('Titre et message requis.');
  try {
    await api('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ title, message, channel: 'push', targetCount: state.clients.length })
    });
    document.getElementById('pushTitle').value = '';
    document.getElementById('pushMessage').value = '';
    showToast('Notification Push envoyée aux téléphones !');
  } catch (err) {
    showToast(err.message);
  }
}

function renderSmsClients() {
  const el = document.getElementById('smsClientsCheckboxes');
  if (!el) return;
  const withPhone = state.clients.filter((c) => c.Téléphone && c['Opt-in'] !== false);
  if (withPhone.length === 0) {
    el.innerHTML = '<span style="color:var(--muted); font-size:12px;">Aucun client avec téléphone et accord.</span>';
    return;
  }
  el.innerHTML = withPhone
    .map(
      (c) => `
    <label style="display:flex; align-items:center; gap:6px; font-size:13px; padding:3px 0;">
      <input type="checkbox" class="sms-cb" value="${escapeHtml(c.Téléphone)}" checked />
      <span>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)} (${escapeHtml(c.Téléphone)})</span>
    </label>`
    )
    .join('');
}

function getSelectedSmsNumbers() {
  return Array.from(document.querySelectorAll('.sms-cb:checked')).map((cb) =>
    cb.value.replace(/\s+/g, '')
  );
}

function launchSmsApp() {
  const nums = getSelectedSmsNumbers();
  const msg = document.getElementById('smsMessage').value.trim();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  const sep = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? '&' : '?';
  window.location.href = `sms:${nums.join(',')}${sep}body=${encodeURIComponent(msg)}`;
}

function copySmsNumbers() {
  const nums = getSelectedSmsNumbers();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  copyLink(nums.join(', '));
}

function renderAdminOffers() {
  const el = document.getElementById('adminOffersList');
  if (!el) return;
  el.innerHTML = state.offers
    .map(
      (o) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(o.title)}</strong> <span class="badge">${escapeHtml(o.badge)}</span>
        <div style="font-size:12px; color:var(--muted);">${escapeHtml(o.description)}</div>
      </div>
      <button class="btn btn-sm" onclick="deleteOffer('${o.id}')">🗑️</button>
    </div>`
    )
    .join('');
}

async function createOffer() {
  const title = document.getElementById('offerTitle').value.trim();
  if (!title) return showToast('Titre requis.');
  try {
    await api('/api/offers', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description: document.getElementById('offerDesc').value.trim(),
        badge: document.getElementById('offerBadge').value.trim() || 'Offre',
        validUntil: document.getElementById('offerValidUntil').value,
        memberOnly: document.getElementById('offerMemberOnly').checked
      })
    });
    document.getElementById('offerTitle').value = '';
    document.getElementById('offerDesc').value = '';
    showToast('Offre publiée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteOffer(id) {
  await api(`/api/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

// --- TABLES, IDEES & GALERIE ---
function renderAdminReservations() {
  const el = document.getElementById('adminReservationsList');
  if (!el) return;
  if (state.reservations.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune demande de réservation.</p>';
    return;
  }
  el.innerHTML = state.reservations
    .map(
      (r) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(r.clientName)}</strong> (${r.guests} pers.) — ${escapeHtml(r.clientPhone)}<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(r.eventTitle)} • ${escapeHtml(r.notes || '')}</span>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <span class="badge ${r.status === 'Confirmée' ? 'badge-ok' : ''}">${escapeHtml(r.status)}</span>
        ${r.status !== 'Confirmée' ? `<button class="btn btn-sm btn-primary" onclick="confirmReservation('${r.id}')">✓</button>` : ''}
      </div>
    </div>`
    )
    .join('');
}

async function confirmReservation(id) {
  await api(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Confirmée' })
  });
  showToast('Réservation confirmée !');
  await loadAll();
}

function renderAdminIdeas() {
  const el = document.getElementById('adminIdeasList');
  if (!el) return;
  if (state.ideas.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune idée proposée.</p>';
    return;
  }
  el.innerHTML = state.ideas
    .map(
      (i) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border);">
      <strong>${escapeHtml(i.title)}</strong> <span style="font-size:12px; color:var(--muted);">par ${escapeHtml(i.clientName)}</span>
      <div style="font-size:13px; color:var(--muted);">${escapeHtml(i.description)}</div>
    </div>`
    )
    .join('');
}

function renderAdminGallery() {
  const el = document.getElementById('adminGalleryList');
  if (!el) return;
  el.innerHTML = state.gallery
    .map(
      (g) => `
    <div style="border:1px solid var(--border); border-radius:10px; overflow:hidden; background:var(--surface-2);">
      <img src="${escapeHtml(g.imageUrl)}" style="width:100%; height:110px; object-fit:cover; display:block;" />
      <div style="padding:6px 8px; display:flex; justify-content:space-between; align-items:center; font-size:12px;">
        <span>${escapeHtml(g.title)}</span>
        <button class="btn btn-sm" onclick="deleteGallery('${g.id}')">🗑️</button>
      </div>
    </div>`
    )
    .join('');
}

async function uploadGalleryPhoto() {
  const fileInput = document.getElementById('galleryFile');
  const title = document.getElementById('galleryTitle').value.trim() || "Soirée au BAR'RACUDA";
  const file = fileInput.files?.[0];
  if (!file) return showToast('Sélectionnez une image.');
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api('/api/gallery', {
        method: 'POST',
        body: JSON.stringify({ title, imageUrl: reader.result })
      });
      fileInput.value = '';
      document.getElementById('galleryTitle').value = '';
      showToast('Photo ajoutée à la galerie !');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteGallery(id) {
  await api(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function removeEvent(id) {
  if (!confirm('Supprimer cet événement / sondage ?')) return;
  try {
    await api(`/api/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
    showToast('Supprimé.');
    await // --- BILLETTERIE & FIDELITE ---
function renderAdminTickets() {
  const el = document.getElementById('adminTicketsList');
  if (!el) return;
  if (state.tickets.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun billet réservé.</p>';
    return;
  }
  el.innerHTML = state.tickets
    .map(
      (t) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(t.code)}</strong> — ${escapeHtml(t.clientName)} (${t.qty} pl.)<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(t.eventTitle)}</span>
      </div>
      <span class="badge ${t.used ? 'badge-gold' : 'badge-ok'}">${t.used ? 'Validé' : 'Valide'}</span>
    </div>`
    )
    .join('');
}

async function verifyTicket() {
  const code = document.getElementById('verifyTicketCode').value.trim();
  const box = document.getElementById('verifyTicketResult');
  try {
    const res = await api('/api/tickets/verify', { method: 'POST', body: JSON.stringify({ code }) });
    box.innerHTML = `<div class="alert alert-success">✅ ${escapeHtml(res.message)} — ${escapeHtml(res.ticket.clientName)} (${res.ticket.qty} place(s))</div>`;
    document.getElementById('verifyTicketCode').value = '';
    await loadAll();
  } catch (err) {
    box.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminLoyalty() {
  const el = document.getElementById('adminLoyaltyList');
  if (!el) return;
  const q = (document.getElementById('loyaltySearch')?.value || '').toLowerCase();
  const req = state.config?.loyalty?.stampsRequired || 8;
  const filtered = state.clients.filter((c) =>
    `${c.Prénom} ${c.Nom} ${c.Téléphone}`.toLowerCase().includes(q)
  );
  if (filtered.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun client trouvé.</p>';
    return;
  }
  el.innerHTML = filtered
    .map((c) => {
      const loy = state.loyalty[String(c.id)] || { stamps: 0, rewardsClaimed: 0 };
      const canClaim = loy.stamps >= req;
      return `
      <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)}</strong>
          <div style="font-size:12px; color:var(--muted);">${loy.stamps} / ${req} tampons • ${loy.rewardsClaimed || 0} récompense(s)</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm btn-primary" onclick="stampClient('${c.id}', 1)">+1 Tampon</button>
          ${canClaim ? `<button class="btn btn-sm" onclick="claimClientReward('${c.id}')">🎁 Offrir</button>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

async function stampClient(clientId, delta) {
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    });
    showToast('+1 tampon ajouté !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function claimClientReward(clientId) {
  if (!confirm('Valider la récompense fidélité pour ce client ?')) return;
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ claim: true })
    });
    showToast('Récompense validée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

// --- PUSH, SMS & OFFRES ---
async function sendPushAlert() {
  const title = document.getElementById('pushTitle').value.trim();
  const message = document.getElementById('pushMessage').value.trim();
  if (!title || !message) return showToast('Titre et message requis.');
  try {
    await api('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ title, message, channel: 'push', targetCount: state.clients.length })
    });
    document.getElementById('pushTitle').value = '';
    document.getElementById('pushMessage').value = '';
    showToast('Notification Push envoyée aux téléphones !');
  } catch (err) {
    showToast(err.message);
  }
}

function renderSmsClients() {
  const el = document.getElementById('smsClientsCheckboxes');
  if (!el) return;
  const withPhone = state.clients.filter((c) => c.Téléphone && c['Opt-in'] !== false);
  if (withPhone.length === 0) {
    el.innerHTML = '<span style="color:var(--muted); font-size:12px;">Aucun client avec téléphone et accord.</span>';
    return;
  }
  el.innerHTML = withPhone
    .map(
      (c) => `
    <label style="display:flex; align-items:center; gap:6px; font-size:13px; padding:3px 0;">
      <input type="checkbox" class="sms-cb" value="${escapeHtml(c.Téléphone)}" checked />
      <span>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)} (${escapeHtml(c.Téléphone)})</span>
    </label>`
    )
    .join('');
}

function getSelectedSmsNumbers() {
  return Array.from(document.querySelectorAll('.sms-cb:checked')).map((cb) =>
    cb.value.replace(/\s+/g, '')
  );
}

function launchSmsApp() {
  const nums = getSelectedSmsNumbers();
  const msg = document.getElementById('smsMessage').value.trim();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  const sep = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? '&' : '?';
  window.location.href = `sms:${nums.join(',')}${sep}body=${encodeURIComponent(msg)}`;
}

function copySmsNumbers() {
  const nums = getSelectedSmsNumbers();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  copyLink(nums.join(', '));
}

function renderAdminOffers() {
  const el = document.getElementById('adminOffersList');
  if (!el) return;
  el.innerHTML = state.offers
    .map(
      (o) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(o.title)}</strong> <span class="badge">${escapeHtml(o.badge)}</span>
        <div style="font-size:12px; color:var(--muted);">${escapeHtml(o.description)}</div>
      </div>
      <button class="btn btn-sm" onclick="deleteOffer('${o.id}')">🗑️</button>
    </div>`
    )
    .join('');
}

async function createOffer() {
  const title = document.getElementById('offerTitle').value.trim();
  if (!title) return showToast('Titre requis.');
  try {
    await api('/api/offers', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description: document.getElementById('offerDesc').value.trim(),
        badge: document.getElementById('offerBadge').value.trim() || 'Offre',
        validUntil: document.getElementById('offerValidUntil').value,
        memberOnly: document.getElementById('offerMemberOnly').checked
      })
    });
    document.getElementById('offerTitle').value = '';
    document.getElementById('offerDesc').value = '';
    showToast('Offre publiée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteOffer(id) {
  await api(`/api/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

// --- TABLES, IDEES & GALERIE ---
function renderAdminReservations() {
  const el = document.getElementById('adminReservationsList');
  if (!el) return;
  if (state.reservations.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune demande de réservation.</p>';
    return;
  }
  el.innerHTML = state.reservations
    .map(
      (r) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(r.clientName)}</strong> (${r.guests} pers.) — ${escapeHtml(r.clientPhone)}<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(r.eventTitle)} • ${escapeHtml(r.notes || '')}</span>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <span class="badge ${r.status === 'Confirmée' ? 'badge-ok' : ''}">${escapeHtml(r.status)}</span>
        ${r.status !== 'Confirmée' ? `<button class="btn btn-sm btn-primary" onclick="confirmReservation('${r.id}')">✓</button>` : ''}
      </div>
    </div>`
    )
    .join('');
}

async function confirmReservation(id) {
  await api(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Confirmée' })
  });
  showToast('Réservation confirmée !');
  await loadAll();
}

function renderAdminIdeas() {
  const el = document.getElementById('adminIdeasList');
  if (!el) return;
  if (state.ideas.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune idée proposée.</p>';
    return;
  }
  el.innerHTML = state.ideas
    .map(
      (i) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border);">
      <strong>${escapeHtml(i.title)}</strong> <span style="font-size:12px; color:var(--muted);">par ${escapeHtml(i.clientName)}</span>
      <div style="font-size:13px; color:var(--muted);">${escapeHtml(i.description)}</div>
    </div>`
    )
    .join('');
}

function renderAdminGallery() {
  const el = document.getElementById('adminGalleryList');
  if (!el) return;
  el.innerHTML = state.gallery
    .map(
      (g) => `
    <div style="border:1px solid var(--border); border-radius:10px; overflow:hidden; background:var(--surface-2);">
      <img src="${escapeHtml(g.imageUrl)}" style="width:100%; height:110px; object-fit:cover; display:block;" />
      <div style="padding:6px 8px; display:flex; justify-content:space-between; align-items:center; font-size:12px;">
        <span>${escapeHtml(g.title)}</span>
        <button class="btn btn-sm" onclick="deleteGallery('${g.id}')">🗑️</button>
      </div>
    </div>`
    )
    .join('');
}

async function uploadGalleryPhoto() {
  const fileInput = document.getElementById('galleryFile');
  const title = document.getElementById('galleryTitle').value.trim() || "Soirée au BAR'RACUDA";
  const file = fileInput.files?.[0];
  if (!file) return showToast('Sélectionnez une image.');
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api('/api/gallery', {
        method: 'POST',
        body: JSON.stringify({ title, imageUrl: reader.result })
      });
      fileInput.value = '';
      document.getElementById('galleryTitle').value = '';
      showToast('Photo ajoutée à la galerie !');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteGallery(id) {
  await api(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function sendEventEmails(eventId) {
  if (!state.status?.smtpReady) {
    alert(
      "L'envoi d'emails automatique n'est pas encore configuré.\n\nAllez dans '⚙️ Baserow & Emails' pour renseigner votre compte email, ou utilisez le bouton WhatsApp / Copier le lien !"
    );
    return;
  }
  const optInWithEmail = state.clients.filter((c) => c.Email && c['Opt-in'] !== false);
  if (optInWithEmail.length === 0) {
    alert("Aucun client n'a d'adresse email avec accord de contact.");
    return;
  }
  if (!confirm(`Envoyer cet email à ${optInWithEmail.length} client(s) ?`)) return;

  try {
    const res = await api(`/api/events/${encodeURIComponent(eventId)}/send-emails`, {
      method: 'POST',
      body: JSON.stringify({})
    });
    showToast(`Emails envoyés : ${res.sent} réussi(s), ${res.failed.length} échec(s).`);
  } catch (err) {
    alert(`Erreur d'envoi : ${err.message}`);
  }
}

function copyLink(url) {
  navigator.clipboard.writeText(url).then(
    () => showToast('Lien copié ! Collez-le dans un SMS, WhatsApp ou Facebook.'),
    () => prompt('Copiez ce lien :', url)
  );
}

async function showQrModal(title, url, subtitle) {
  try {
    const res = await api(`/api/qrcode?url=${encodeURIComponent(url)}`);
    document.getElementById('shareModalTitle').textContent = title;
    document.getElementById('shareModalBody').innerHTML = `
      <p style="color:var(--muted); margin-top:0;">${escapeHtml(subtitle)}</p>
      <div class="qr-box">
        <img src="${res.dataUrl}" alt="QR Code" style="width:240px; height:240px; display:block;" />
        <div style="font-weight:700; margin-top:6px;">BAR'RACUDA • BOUCHAIN</div>
      </div>
      <p style="font-size:12px; color:var(--muted); word-break:break-all; margin:14px 0;">${escapeHtml(url)}</p>
      <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="copyLink('${escapeHtml(url)}')">🔗 Copier le lien</button>
        <button class="btn" onclick="window.print()">🖨️ Imprimer</button>
      </div>
    `;
    openModal('shareModal');
  } catch (err) {
    showToast(err.message);
  }
}

function showBarQrCode() {
  const baseUrl = state.status?.baseUrl || window.location.origin;
  showQrModal(
    'QR Code — Inscription Client',
    `${baseUrl}/inscription`,
    'Affichez ce QR Code au comptoir pour que vos clients enregistrent leurs coordonnées en 15 secondes !'
  );
}

function showEventQrCode(id, title) {
  const baseUrl = state.status?.baseUrl || window.location.origin;
  showQrModal(
    `QR Code — ${title}`,
    `${baseUrl}/repondre/${encodeURIComponent(id)}`,
    'Vos clients peuvent scanner ce QR Code pour répondre immédiatement.'
  );
}

// --- SETTINGS ---
function fillSettingsForm() {
  const cfg = state.config;
  if (!cfg) return;

  document.getElementById('cfgSmtpEnabled').checked = Boolean(cfg.smtp?.enabled);
  document.getElementById('cfgSmtpHost').value = cfg.smtp?.host || '';
  document.getElementById('cfgSmtpPort').value = cfg.smtp?.port || 587;
  document.getElementById('cfgSmtpFromEmail').value = cfg.smtp?.fromEmail || '';
  document.getElementById('cfgSmtpUser').value = cfg.smtp?.user || '';
  document.getElementById('cfgSmtpPass').value = cfg.smtp?.pass || '';
  document.getElementById('cfgPublicBaseUrl').value = cfg.publicBaseUrl || '';

  document.getElementById('cfgBarPhone').value = cfg.barInfo?.phone || '';
  document.getElementById('cfgGoogleReviewUrl').value = cfg.barInfo?.googleReviewUrl || '';
  document.getElementById('cfgMapsUrl').value = cfg.barInfo?.mapsUrl || '';
  document.getElementById('cfgLoyaltyStamps').value = cfg.loyalty?.stampsRequired || 8;
  document.getElementById('cfgLoyaltyReward').value = cfg.loyalty?.rewardText || '';
}

function readSettingsFromForm() {
  return {
    barInfo: {
      ...(state.config?.barInfo || {}),
      phone: document.getElementById('cfgBarPhone').value.trim(),
      googleReviewUrl: document.getElementById('cfgGoogleReviewUrl').value.trim(),
      mapsUrl: document.getElementById('cfgMapsUrl').value.trim()
    },
    loyalty: {
      ...(state.config?.loyalty || {}),
      stampsRequired: Math.max(2, Number(document.getElementById('cfgLoyaltyStamps').value) || 8),
      rewardText: document.getElementById('cfgLoyaltyReward').value.trim()
    },
    smtp: {
      enabled: document.getElementById('cfgSmtpEnabled').checked,
      host: document.getElementById('cfgSmtpHost').value.trim(),
      port: Number(document.getElementById('cfgSmtpPort').value) || 587,
      secure: Number(document.getElementById('cfgSmtpPort').value) === 465,
      fromEmail: document.getElementById('cfgSmtpFromEmail').value.trim(),
      fromName: "BAR'RACUDA Bouchain",
      user: document.getElementById('cfgSmtpUser').value.trim(),
      pass: document.getElementById('cfgSmtpPass').value
    },
    publicBaseUrl: document.getElementById('cfgPublicBaseUrl').value.trim()
  };
}

async function saveSettings() {
  try {
    const payload = readSettingsFromForm();
    await api('/api/config', { method: 'POST', body: JSON.stringify(payload) });
    showToast('Paramètres enregistrés !');
    await // --- BILLETTERIE & FIDELITE ---
function renderAdminTickets() {
  const el = document.getElementById('adminTicketsList');
  if (!el) return;
  if (state.tickets.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun billet réservé.</p>';
    return;
  }
  el.innerHTML = state.tickets
    .map(
      (t) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(t.code)}</strong> — ${escapeHtml(t.clientName)} (${t.qty} pl.)<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(t.eventTitle)}</span>
      </div>
      <span class="badge ${t.used ? 'badge-gold' : 'badge-ok'}">${t.used ? 'Validé' : 'Valide'}</span>
    </div>`
    )
    .join('');
}

async function verifyTicket() {
  const code = document.getElementById('verifyTicketCode').value.trim();
  const box = document.getElementById('verifyTicketResult');
  try {
    const res = await api('/api/tickets/verify', { method: 'POST', body: JSON.stringify({ code }) });
    box.innerHTML = `<div class="alert alert-success">✅ ${escapeHtml(res.message)} — ${escapeHtml(res.ticket.clientName)} (${res.ticket.qty} place(s))</div>`;
    document.getElementById('verifyTicketCode').value = '';
    await loadAll();
  } catch (err) {
    box.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminLoyalty() {
  const el = document.getElementById('adminLoyaltyList');
  if (!el) return;
  const q = (document.getElementById('loyaltySearch')?.value || '').toLowerCase();
  const req = state.config?.loyalty?.stampsRequired || 8;
  const filtered = state.clients.filter((c) =>
    `${c.Prénom} ${c.Nom} ${c.Téléphone}`.toLowerCase().includes(q)
  );
  if (filtered.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun client trouvé.</p>';
    return;
  }
  el.innerHTML = filtered
    .map((c) => {
      const loy = state.loyalty[String(c.id)] || { stamps: 0, rewardsClaimed: 0 };
      const canClaim = loy.stamps >= req;
      return `
      <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)}</strong>
          <div style="font-size:12px; color:var(--muted);">${loy.stamps} / ${req} tampons • ${loy.rewardsClaimed || 0} récompense(s)</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm btn-primary" onclick="stampClient('${c.id}', 1)">+1 Tampon</button>
          ${canClaim ? `<button class="btn btn-sm" onclick="claimClientReward('${c.id}')">🎁 Offrir</button>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

async function stampClient(clientId, delta) {
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    });
    showToast('+1 tampon ajouté !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function claimClientReward(clientId) {
  if (!confirm('Valider la récompense fidélité pour ce client ?')) return;
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ claim: true })
    });
    showToast('Récompense validée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

// --- PUSH, SMS & OFFRES ---
async function sendPushAlert() {
  const title = document.getElementById('pushTitle').value.trim();
  const message = document.getElementById('pushMessage').value.trim();
  if (!title || !message) return showToast('Titre et message requis.');
  try {
    await api('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ title, message, channel: 'push', targetCount: state.clients.length })
    });
    document.getElementById('pushTitle').value = '';
    document.getElementById('pushMessage').value = '';
    showToast('Notification Push envoyée aux téléphones !');
  } catch (err) {
    showToast(err.message);
  }
}

function renderSmsClients() {
  const el = document.getElementById('smsClientsCheckboxes');
  if (!el) return;
  const withPhone = state.clients.filter((c) => c.Téléphone && c['Opt-in'] !== false);
  if (withPhone.length === 0) {
    el.innerHTML = '<span style="color:var(--muted); font-size:12px;">Aucun client avec téléphone et accord.</span>';
    return;
  }
  el.innerHTML = withPhone
    .map(
      (c) => `
    <label style="display:flex; align-items:center; gap:6px; font-size:13px; padding:3px 0;">
      <input type="checkbox" class="sms-cb" value="${escapeHtml(c.Téléphone)}" checked />
      <span>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)} (${escapeHtml(c.Téléphone)})</span>
    </label>`
    )
    .join('');
}

function getSelectedSmsNumbers() {
  return Array.from(document.querySelectorAll('.sms-cb:checked')).map((cb) =>
    cb.value.replace(/\s+/g, '')
  );
}

function launchSmsApp() {
  const nums = getSelectedSmsNumbers();
  const msg = document.getElementById('smsMessage').value.trim();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  const sep = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? '&' : '?';
  window.location.href = `sms:${nums.join(',')}${sep}body=${encodeURIComponent(msg)}`;
}

function copySmsNumbers() {
  const nums = getSelectedSmsNumbers();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  copyLink(nums.join(', '));
}

function renderAdminOffers() {
  const el = document.getElementById('adminOffersList');
  if (!el) return;
  el.innerHTML = state.offers
    .map(
      (o) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(o.title)}</strong> <span class="badge">${escapeHtml(o.badge)}</span>
        <div style="font-size:12px; color:var(--muted);">${escapeHtml(o.description)}</div>
      </div>
      <button class="btn btn-sm" onclick="deleteOffer('${o.id}')">🗑️</button>
    </div>`
    )
    .join('');
}

async function createOffer() {
  const title = document.getElementById('offerTitle').value.trim();
  if (!title) return showToast('Titre requis.');
  try {
    await api('/api/offers', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description: document.getElementById('offerDesc').value.trim(),
        badge: document.getElementById('offerBadge').value.trim() || 'Offre',
        validUntil: document.getElementById('offerValidUntil').value,
        memberOnly: document.getElementById('offerMemberOnly').checked
      })
    });
    document.getElementById('offerTitle').value = '';
    document.getElementById('offerDesc').value = '';
    showToast('Offre publiée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteOffer(id) {
  await api(`/api/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

// --- TABLES, IDEES & GALERIE ---
function renderAdminReservations() {
  const el = document.getElementById('adminReservationsList');
  if (!el) return;
  if (state.reservations.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune demande de réservation.</p>';
    return;
  }
  el.innerHTML = state.reservations
    .map(
      (r) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(r.clientName)}</strong> (${r.guests} pers.) — ${escapeHtml(r.clientPhone)}<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(r.eventTitle)} • ${escapeHtml(r.notes || '')}</span>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <span class="badge ${r.status === 'Confirmée' ? 'badge-ok' : ''}">${escapeHtml(r.status)}</span>
        ${r.status !== 'Confirmée' ? `<button class="btn btn-sm btn-primary" onclick="confirmReservation('${r.id}')">✓</button>` : ''}
      </div>
    </div>`
    )
    .join('');
}

async function confirmReservation(id) {
  await api(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Confirmée' })
  });
  showToast('Réservation confirmée !');
  await loadAll();
}

function renderAdminIdeas() {
  const el = document.getElementById('adminIdeasList');
  if (!el) return;
  if (state.ideas.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune idée proposée.</p>';
    return;
  }
  el.innerHTML = state.ideas
    .map(
      (i) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border);">
      <strong>${escapeHtml(i.title)}</strong> <span style="font-size:12px; color:var(--muted);">par ${escapeHtml(i.clientName)}</span>
      <div style="font-size:13px; color:var(--muted);">${escapeHtml(i.description)}</div>
    </div>`
    )
    .join('');
}

function renderAdminGallery() {
  const el = document.getElementById('adminGalleryList');
  if (!el) return;
  el.innerHTML = state.gallery
    .map(
      (g) => `
    <div style="border:1px solid var(--border); border-radius:10px; overflow:hidden; background:var(--surface-2);">
      <img src="${escapeHtml(g.imageUrl)}" style="width:100%; height:110px; object-fit:cover; display:block;" />
      <div style="padding:6px 8px; display:flex; justify-content:space-between; align-items:center; font-size:12px;">
        <span>${escapeHtml(g.title)}</span>
        <button class="btn btn-sm" onclick="deleteGallery('${g.id}')">🗑️</button>
      </div>
    </div>`
    )
    .join('');
}

async function uploadGalleryPhoto() {
  const fileInput = document.getElementById('galleryFile');
  const title = document.getElementById('galleryTitle').value.trim() || "Soirée au BAR'RACUDA";
  const file = fileInput.files?.[0];
  if (!file) return showToast('Sélectionnez une image.');
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api('/api/gallery', {
        method: 'POST',
        body: JSON.stringify({ title, imageUrl: reader.result })
      });
      fileInput.value = '';
      document.getElementById('galleryTitle').value = '';
      showToast('Photo ajoutée à la galerie !');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteGallery(id) {
  await api(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function testBaserow() {
  const resultBox = document.getElementById('baserowTestResult');
  resultBox.innerHTML = '<div class="alert">Test de connexion en cours...</div>';
  try {
    const payload = readSettingsFromForm();
    const res = await api('/api/baserow/test', {
      method: 'POST',
      body: JSON.stringify({ baserow: payload.baserow })
    });
    if (res.error) {
      resultBox.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(res.error)}</div>`;
      return;
    }
    const labels = { clients: 'Clients', events: 'Événements', responses: 'Réponses' };
    const lines = Object.entries(res.tables || {}).map(([k, v]) => {
      if (!v.ok) return `❌ Table ${labels[k]} : ${escapeHtml(v.error)}`;
      if (v.missingColumns?.length) {
        return `⚠️ Table ${labels[k]} connectée, mais colonnes manquantes : <code>${escapeHtml(v.missingColumns.join(', '))}</code>`;
      }
      return `✅ Table ${labels[k]} : OK (${v.fieldCount} colonnes)`;
    });
    resultBox.innerHTML = `<div class="alert ${res.ok ? 'alert-success' : 'alert-warning'}">${lines.join('<br>')}</div>`;
  } catch (err) {
    resultBox.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(err.message)}</div>`;
  }
}

async function syncLocalToBaserow() {
  if (!confirm('Envoyer toutes les fiches locales (clients, événements, réponses) vers Baserow ?')) return;
  try {
    await saveSettings();
    const res = await api('/api/baserow/sync-local', { method: 'POST' });
    showToast(
      `Synchronisé : ${res.counts.clients} clients, ${res.counts.events} événements, ${res.counts.responses} réponses.`
    );
    await // --- BILLETTERIE & FIDELITE ---
function renderAdminTickets() {
  const el = document.getElementById('adminTicketsList');
  if (!el) return;
  if (state.tickets.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun billet réservé.</p>';
    return;
  }
  el.innerHTML = state.tickets
    .map(
      (t) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(t.code)}</strong> — ${escapeHtml(t.clientName)} (${t.qty} pl.)<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(t.eventTitle)}</span>
      </div>
      <span class="badge ${t.used ? 'badge-gold' : 'badge-ok'}">${t.used ? 'Validé' : 'Valide'}</span>
    </div>`
    )
    .join('');
}

async function verifyTicket() {
  const code = document.getElementById('verifyTicketCode').value.trim();
  const box = document.getElementById('verifyTicketResult');
  try {
    const res = await api('/api/tickets/verify', { method: 'POST', body: JSON.stringify({ code }) });
    box.innerHTML = `<div class="alert alert-success">✅ ${escapeHtml(res.message)} — ${escapeHtml(res.ticket.clientName)} (${res.ticket.qty} place(s))</div>`;
    document.getElementById('verifyTicketCode').value = '';
    await loadAll();
  } catch (err) {
    box.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminLoyalty() {
  const el = document.getElementById('adminLoyaltyList');
  if (!el) return;
  const q = (document.getElementById('loyaltySearch')?.value || '').toLowerCase();
  const req = state.config?.loyalty?.stampsRequired || 8;
  const filtered = state.clients.filter((c) =>
    `${c.Prénom} ${c.Nom} ${c.Téléphone}`.toLowerCase().includes(q)
  );
  if (filtered.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun client trouvé.</p>';
    return;
  }
  el.innerHTML = filtered
    .map((c) => {
      const loy = state.loyalty[String(c.id)] || { stamps: 0, rewardsClaimed: 0 };
      const canClaim = loy.stamps >= req;
      return `
      <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)}</strong>
          <div style="font-size:12px; color:var(--muted);">${loy.stamps} / ${req} tampons • ${loy.rewardsClaimed || 0} récompense(s)</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm btn-primary" onclick="stampClient('${c.id}', 1)">+1 Tampon</button>
          ${canClaim ? `<button class="btn btn-sm" onclick="claimClientReward('${c.id}')">🎁 Offrir</button>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

async function stampClient(clientId, delta) {
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    });
    showToast('+1 tampon ajouté !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function claimClientReward(clientId) {
  if (!confirm('Valider la récompense fidélité pour ce client ?')) return;
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ claim: true })
    });
    showToast('Récompense validée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

// --- PUSH, SMS & OFFRES ---
async function sendPushAlert() {
  const title = document.getElementById('pushTitle').value.trim();
  const message = document.getElementById('pushMessage').value.trim();
  if (!title || !message) return showToast('Titre et message requis.');
  try {
    await api('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ title, message, channel: 'push', targetCount: state.clients.length })
    });
    document.getElementById('pushTitle').value = '';
    document.getElementById('pushMessage').value = '';
    showToast('Notification Push envoyée aux téléphones !');
  } catch (err) {
    showToast(err.message);
  }
}

function renderSmsClients() {
  const el = document.getElementById('smsClientsCheckboxes');
  if (!el) return;
  const withPhone = state.clients.filter((c) => c.Téléphone && c['Opt-in'] !== false);
  if (withPhone.length === 0) {
    el.innerHTML = '<span style="color:var(--muted); font-size:12px;">Aucun client avec téléphone et accord.</span>';
    return;
  }
  el.innerHTML = withPhone
    .map(
      (c) => `
    <label style="display:flex; align-items:center; gap:6px; font-size:13px; padding:3px 0;">
      <input type="checkbox" class="sms-cb" value="${escapeHtml(c.Téléphone)}" checked />
      <span>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)} (${escapeHtml(c.Téléphone)})</span>
    </label>`
    )
    .join('');
}

function getSelectedSmsNumbers() {
  return Array.from(document.querySelectorAll('.sms-cb:checked')).map((cb) =>
    cb.value.replace(/\s+/g, '')
  );
}

function launchSmsApp() {
  const nums = getSelectedSmsNumbers();
  const msg = document.getElementById('smsMessage').value.trim();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  const sep = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? '&' : '?';
  window.location.href = `sms:${nums.join(',')}${sep}body=${encodeURIComponent(msg)}`;
}

function copySmsNumbers() {
  const nums = getSelectedSmsNumbers();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  copyLink(nums.join(', '));
}

function renderAdminOffers() {
  const el = document.getElementById('adminOffersList');
  if (!el) return;
  el.innerHTML = state.offers
    .map(
      (o) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(o.title)}</strong> <span class="badge">${escapeHtml(o.badge)}</span>
        <div style="font-size:12px; color:var(--muted);">${escapeHtml(o.description)}</div>
      </div>
      <button class="btn btn-sm" onclick="deleteOffer('${o.id}')">🗑️</button>
    </div>`
    )
    .join('');
}

async function createOffer() {
  const title = document.getElementById('offerTitle').value.trim();
  if (!title) return showToast('Titre requis.');
  try {
    await api('/api/offers', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description: document.getElementById('offerDesc').value.trim(),
        badge: document.getElementById('offerBadge').value.trim() || 'Offre',
        validUntil: document.getElementById('offerValidUntil').value,
        memberOnly: document.getElementById('offerMemberOnly').checked
      })
    });
    document.getElementById('offerTitle').value = '';
    document.getElementById('offerDesc').value = '';
    showToast('Offre publiée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteOffer(id) {
  await api(`/api/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

// --- TABLES, IDEES & GALERIE ---
function renderAdminReservations() {
  const el = document.getElementById('adminReservationsList');
  if (!el) return;
  if (state.reservations.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune demande de réservation.</p>';
    return;
  }
  el.innerHTML = state.reservations
    .map(
      (r) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(r.clientName)}</strong> (${r.guests} pers.) — ${escapeHtml(r.clientPhone)}<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(r.eventTitle)} • ${escapeHtml(r.notes || '')}</span>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <span class="badge ${r.status === 'Confirmée' ? 'badge-ok' : ''}">${escapeHtml(r.status)}</span>
        ${r.status !== 'Confirmée' ? `<button class="btn btn-sm btn-primary" onclick="confirmReservation('${r.id}')">✓</button>` : ''}
      </div>
    </div>`
    )
    .join('');
}

async function confirmReservation(id) {
  await api(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Confirmée' })
  });
  showToast('Réservation confirmée !');
  await loadAll();
}

function renderAdminIdeas() {
  const el = document.getElementById('adminIdeasList');
  if (!el) return;
  if (state.ideas.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune idée proposée.</p>';
    return;
  }
  el.innerHTML = state.ideas
    .map(
      (i) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border);">
      <strong>${escapeHtml(i.title)}</strong> <span style="font-size:12px; color:var(--muted);">par ${escapeHtml(i.clientName)}</span>
      <div style="font-size:13px; color:var(--muted);">${escapeHtml(i.description)}</div>
    </div>`
    )
    .join('');
}

function renderAdminGallery() {
  const el = document.getElementById('adminGalleryList');
  if (!el) return;
  el.innerHTML = state.gallery
    .map(
      (g) => `
    <div style="border:1px solid var(--border); border-radius:10px; overflow:hidden; background:var(--surface-2);">
      <img src="${escapeHtml(g.imageUrl)}" style="width:100%; height:110px; object-fit:cover; display:block;" />
      <div style="padding:6px 8px; display:flex; justify-content:space-between; align-items:center; font-size:12px;">
        <span>${escapeHtml(g.title)}</span>
        <button class="btn btn-sm" onclick="deleteGallery('${g.id}')">🗑️</button>
      </div>
    </div>`
    )
    .join('');
}

async function uploadGalleryPhoto() {
  const fileInput = document.getElementById('galleryFile');
  const title = document.getElementById('galleryTitle').value.trim() || "Soirée au BAR'RACUDA";
  const file = fileInput.files?.[0];
  if (!file) return showToast('Sélectionnez une image.');
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api('/api/gallery', {
        method: 'POST',
        body: JSON.stringify({ title, imageUrl: reader.result })
      });
      fileInput.value = '';
      document.getElementById('galleryTitle').value = '';
      showToast('Photo ajoutée à la galerie !');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteGallery(id) {
  await api(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

loadAll();
  } catch (err) {
    alert(err.message);
  }
}

async function testSmtp() {
  const recipient = document.getElementById('testSmtpEmail').value.trim();
  try {
    const payload = readSettingsFromForm();
    await api('/api/smtp/test', {
      method: 'POST',
      body: JSON.stringify({ smtp: payload.smtp, testRecipient: recipient })
    });
    showToast(recipient ? `Email test envoyé à ${recipient} !` : 'Connexion SMTP réussie !');
  } catch (err) {
    alert(`Erreur SMTP : ${err.message}`);
  }
}

// --- BILLETTERIE & FIDELITE ---
function renderAdminTickets() {
  const el = document.getElementById('adminTicketsList');
  if (!el) return;
  if (state.tickets.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun billet réservé.</p>';
    return;
  }
  el.innerHTML = state.tickets
    .map(
      (t) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(t.code)}</strong> — ${escapeHtml(t.clientName)} (${t.qty} pl.)<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(t.eventTitle)}</span>
      </div>
      <span class="badge ${t.used ? 'badge-gold' : 'badge-ok'}">${t.used ? 'Validé' : 'Valide'}</span>
    </div>`
    )
    .join('');
}

async function verifyTicket() {
  const code = document.getElementById('verifyTicketCode').value.trim();
  const box = document.getElementById('verifyTicketResult');
  try {
    const res = await api('/api/tickets/verify', { method: 'POST', body: JSON.stringify({ code }) });
    box.innerHTML = `<div class="alert alert-success">✅ ${escapeHtml(res.message)} — ${escapeHtml(res.ticket.clientName)} (${res.ticket.qty} place(s))</div>`;
    document.getElementById('verifyTicketCode').value = '';
    await loadAll();
  } catch (err) {
    box.innerHTML = `<div class="alert alert-warning">❌ ${escapeHtml(err.message)}</div>`;
  }
}

function renderAdminLoyalty() {
  const el = document.getElementById('adminLoyaltyList');
  if (!el) return;
  const q = (document.getElementById('loyaltySearch')?.value || '').toLowerCase();
  const req = state.config?.loyalty?.stampsRequired || 8;
  const filtered = state.clients.filter((c) =>
    `${c.Prénom} ${c.Nom} ${c.Téléphone}`.toLowerCase().includes(q)
  );
  if (filtered.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun client trouvé.</p>';
    return;
  }
  el.innerHTML = filtered
    .map((c) => {
      const loy = state.loyalty[String(c.id)] || { stamps: 0, rewardsClaimed: 0 };
      const canClaim = loy.stamps >= req;
      return `
      <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div>
          <strong>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)}</strong>
          <div style="font-size:12px; color:var(--muted);">${loy.stamps} / ${req} tampons • ${loy.rewardsClaimed || 0} récompense(s)</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-sm btn-primary" onclick="stampClient('${c.id}', 1)">+1 Tampon</button>
          ${canClaim ? `<button class="btn btn-sm" onclick="claimClientReward('${c.id}')">🎁 Offrir</button>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

async function stampClient(clientId, delta) {
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    });
    showToast('+1 tampon ajouté !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function claimClientReward(clientId) {
  if (!confirm('Valider la récompense fidélité pour ce client ?')) return;
  try {
    await api(`/api/loyalty/${encodeURIComponent(clientId)}/stamp`, {
      method: 'POST',
      body: JSON.stringify({ claim: true })
    });
    showToast('Récompense validée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

// --- PUSH, SMS & OFFRES ---
async function sendPushAlert() {
  const title = document.getElementById('pushTitle').value.trim();
  const message = document.getElementById('pushMessage').value.trim();
  if (!title || !message) return showToast('Titre et message requis.');
  try {
    await api('/api/notifications', {
      method: 'POST',
      body: JSON.stringify({ title, message, channel: 'push', targetCount: state.clients.length })
    });
    document.getElementById('pushTitle').value = '';
    document.getElementById('pushMessage').value = '';
    showToast('Notification Push envoyée aux téléphones !');
  } catch (err) {
    showToast(err.message);
  }
}

function renderSmsClients() {
  const el = document.getElementById('smsClientsCheckboxes');
  if (!el) return;
  const withPhone = state.clients.filter((c) => c.Téléphone && c['Opt-in'] !== false);
  if (withPhone.length === 0) {
    el.innerHTML = '<span style="color:var(--muted); font-size:12px;">Aucun client avec téléphone et accord.</span>';
    return;
  }
  el.innerHTML = withPhone
    .map(
      (c) => `
    <label style="display:flex; align-items:center; gap:6px; font-size:13px; padding:3px 0;">
      <input type="checkbox" class="sms-cb" value="${escapeHtml(c.Téléphone)}" checked />
      <span>${escapeHtml(c.Prénom)} ${escapeHtml(c.Nom)} (${escapeHtml(c.Téléphone)})</span>
    </label>`
    )
    .join('');
}

function getSelectedSmsNumbers() {
  return Array.from(document.querySelectorAll('.sms-cb:checked')).map((cb) =>
    cb.value.replace(/\s+/g, '')
  );
}

function launchSmsApp() {
  const nums = getSelectedSmsNumbers();
  const msg = document.getElementById('smsMessage').value.trim();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  const sep = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? '&' : '?';
  window.location.href = `sms:${nums.join(',')}${sep}body=${encodeURIComponent(msg)}`;
}

function copySmsNumbers() {
  const nums = getSelectedSmsNumbers();
  if (nums.length === 0) return showToast('Sélectionnez au moins un client.');
  copyLink(nums.join(', '));
}

function renderAdminOffers() {
  const el = document.getElementById('adminOffersList');
  if (!el) return;
  el.innerHTML = state.offers
    .map(
      (o) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(o.title)}</strong> <span class="badge">${escapeHtml(o.badge)}</span>
        <div style="font-size:12px; color:var(--muted);">${escapeHtml(o.description)}</div>
      </div>
      <button class="btn btn-sm" onclick="deleteOffer('${o.id}')">🗑️</button>
    </div>`
    )
    .join('');
}

async function createOffer() {
  const title = document.getElementById('offerTitle').value.trim();
  if (!title) return showToast('Titre requis.');
  try {
    await api('/api/offers', {
      method: 'POST',
      body: JSON.stringify({
        title,
        description: document.getElementById('offerDesc').value.trim(),
        badge: document.getElementById('offerBadge').value.trim() || 'Offre',
        validUntil: document.getElementById('offerValidUntil').value,
        memberOnly: document.getElementById('offerMemberOnly').checked
      })
    });
    document.getElementById('offerTitle').value = '';
    document.getElementById('offerDesc').value = '';
    showToast('Offre publiée !');
    await loadAll();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteOffer(id) {
  await api(`/api/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

// --- TABLES, IDEES & GALERIE ---
function renderAdminReservations() {
  const el = document.getElementById('adminReservationsList');
  if (!el) return;
  if (state.reservations.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune demande de réservation.</p>';
    return;
  }
  el.innerHTML = state.reservations
    .map(
      (r) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <strong>${escapeHtml(r.clientName)}</strong> (${r.guests} pers.) — ${escapeHtml(r.clientPhone)}<br />
        <span style="font-size:12px; color:var(--muted);">${escapeHtml(r.eventTitle)} • ${escapeHtml(r.notes || '')}</span>
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <span class="badge ${r.status === 'Confirmée' ? 'badge-ok' : ''}">${escapeHtml(r.status)}</span>
        ${r.status !== 'Confirmée' ? `<button class="btn btn-sm btn-primary" onclick="confirmReservation('${r.id}')">✓</button>` : ''}
      </div>
    </div>`
    )
    .join('');
}

async function confirmReservation(id) {
  await api(`/api/reservations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Confirmée' })
  });
  showToast('Réservation confirmée !');
  await loadAll();
}

function renderAdminIdeas() {
  const el = document.getElementById('adminIdeasList');
  if (!el) return;
  if (state.ideas.length === 0) {
    el.innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucune idée proposée.</p>';
    return;
  }
  el.innerHTML = state.ideas
    .map(
      (i) => `
    <div style="padding:8px 0; border-bottom:1px solid var(--border);">
      <strong>${escapeHtml(i.title)}</strong> <span style="font-size:12px; color:var(--muted);">par ${escapeHtml(i.clientName)}</span>
      <div style="font-size:13px; color:var(--muted);">${escapeHtml(i.description)}</div>
    </div>`
    )
    .join('');
}

function renderAdminGallery() {
  const el = document.getElementById('adminGalleryList');
  if (!el) return;
  el.innerHTML = state.gallery
    .map(
      (g) => `
    <div style="border:1px solid var(--border); border-radius:10px; overflow:hidden; background:var(--surface-2);">
      <img src="${escapeHtml(g.imageUrl)}" style="width:100%; height:110px; object-fit:cover; display:block;" />
      <div style="padding:6px 8px; display:flex; justify-content:space-between; align-items:center; font-size:12px;">
        <span>${escapeHtml(g.title)}</span>
        <button class="btn btn-sm" onclick="deleteGallery('${g.id}')">🗑️</button>
      </div>
    </div>`
    )
    .join('');
}

async function uploadGalleryPhoto() {
  const fileInput = document.getElementById('galleryFile');
  const title = document.getElementById('galleryTitle').value.trim() || "Soirée au BAR'RACUDA";
  const file = fileInput.files?.[0];
  if (!file) return showToast('Sélectionnez une image.');
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      await api('/api/gallery', {
        method: 'POST',
        body: JSON.stringify({ title, imageUrl: reader.result })
      });
      fileInput.value = '';
      document.getElementById('galleryTitle').value = '';
      showToast('Photo ajoutée à la galerie !');
      await loadAll();
    } catch (err) {
      showToast(err.message);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteGallery(id) {
  await api(`/api/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadAll();
}

loadAll();
