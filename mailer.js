const nodemailer = require('nodemailer');
const { getConfig } = require('./config');

function createTransporter(smtpCfg) {
  return nodemailer.createTransport({
    host: smtpCfg.host,
    port: Number(smtpCfg.port) || 587,
    secure: Boolean(smtpCfg.secure),
    auth:
      smtpCfg.user && smtpCfg.pass
        ? {
            user: smtpCfg.user,
            pass: smtpCfg.pass
          }
        : undefined
  });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInvitationHtml({ barInfo, event, publicLink, client }) {
  const isSurvey = event.Type === 'Sondage';
  const greeting = client?.Prénom ? `Bonjour ${escapeHtml(client.Prénom)},` : 'Bonjour,';
  const badge = isSurvey ? '📊 Sondage — Votre avis compte !' : '🎉 Invitation Événement';
  const ctaLabel = isSurvey ? 'Répondre au sondage' : 'Confirmer ma présence';

  return `
  <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #14171c; color: #f5f2eb; border-radius: 14px; overflow: hidden; border: 1px solid #2b313b;">
    <div style="background: linear-gradient(135deg, #c89b3c 0%, #8e671c 100%); padding: 24px 28px; color: #14171c;">
      <div style="font-size: 12px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase;">${escapeHtml(barInfo.subtitle || 'Bar - PMU')}</div>
      <h1 style="margin: 4px 0 0; font-size: 26px; font-weight: 800;">${escapeHtml(barInfo.name)}</h1>
      <div style="font-size: 13px; margin-top: 4px; opacity: 0.9;">${escapeHtml(barInfo.address)}</div>
    </div>
    <div style="padding: 28px;">
      <div style="display: inline-block; background: rgba(200,155,60,0.16); color: #e6bf65; padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 600; margin-bottom: 16px;">
        ${badge}
      </div>
      <p style="font-size: 16px; margin-top: 0;">${greeting}</p>
      <h2 style="color: #e6bf65; font-size: 22px; margin: 12px 0;">${escapeHtml(event.Titre)}</h2>
      ${
        event['Date événement']
          ? `<p style="margin: 8px 0; color: #cbd5e1;"><strong>📅 Date :</strong> ${escapeHtml(event['Date événement'])}</p>`
          : ''
      }
      ${
        event.Lieu
          ? `<p style="margin: 8px 0; color: #cbd5e1;"><strong>📍 Lieu :</strong> ${escapeHtml(event.Lieu)}</p>`
          : ''
      }
      <p style="line-height: 1.6; color: #e2e8f0; white-space: pre-line;">${escapeHtml(event.Description)}</p>
      <div style="margin: 28px 0; text-align: center;">
        <a href="${escapeHtml(publicLink)}" style="display: inline-block; background: #c89b3c; color: #14171c; font-weight: 700; text-decoration: none; padding: 14px 28px; border-radius: 10px; font-size: 16px;">
          ${ctaLabel}
        </a>
      </div>
      <p style="font-size: 12px; color: #94a3b8; border-top: 1px solid #2b313b; padding-top: 16px; margin-bottom: 0;">
        Vous recevez ce message car vous avez accepté les actualités du ${escapeHtml(barInfo.name)} à Bouchain.
      </p>
    </div>
  </div>`;
}

async function sendCampaignEmails({ event, clients, publicLink }) {
  const cfg = getConfig();
  if (!cfg.smtp?.enabled || !cfg.smtp?.host) {
    throw new Error("L'envoi d'emails SMTP n'est pas configuré dans les paramètres.");
  }

  const transporter = createTransporter(cfg.smtp);
  const fromEmail = cfg.smtp.fromEmail || cfg.smtp.user;
  const from = `"${cfg.smtp.fromName || cfg.barInfo.name}" <${fromEmail}>`;

  let sent = 0;
  const failed = [];

  for (const client of clients) {
    if (!client.Email) continue;
    try {
      await transporter.sendMail({
        from,
        to: client.Email,
        subject:
          event.Type === 'Sondage'
            ? `[${cfg.barInfo.name}] Sondage : ${event.Titre}`
            : `[${cfg.barInfo.name}] Invitation : ${event.Titre}`,
        html: buildInvitationHtml({
          barInfo: cfg.barInfo,
          event,
          publicLink,
          client
        })
      });
      sent += 1;
    } catch (err) {
      failed.push({ email: client.Email, error: err.message });
    }
  }

  return { sent, failed };
}

async function testSmtpConnection(smtpCfg, testRecipient) {
  const transporter = createTransporter(smtpCfg);
  await transporter.verify();
  if (testRecipient) {
    const fromEmail = smtpCfg.fromEmail || smtpCfg.user;
    await transporter.sendMail({
      from: `"${smtpCfg.fromName || "BAR'RACUDA"}" <${fromEmail}>`,
      to: testRecipient,
      subject: "Test email - Application BAR'RACUDA Bouchain",
      text: "La configuration email de votre application BAR'RACUDA fonctionne correctement !"
    });
  }
  return { ok: true };
}

module.exports = {
  sendCampaignEmails,
  testSmtpConnection
};
