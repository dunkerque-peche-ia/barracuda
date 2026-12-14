const fs = require('fs');
const path = require('path');

function loadLocalEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {}
}

loadLocalEnv();

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? '/tmp/barracuda-data' : path.join(__dirname, '..', 'data');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const LOCAL_DB_PATH = path.join(DATA_DIR, 'local-db.json');

const DEFAULT_CONFIG = {
  barInfo: {
    name: "BAR'RACUDA",
    subtitle: 'Café - PMU',
    address: '678, rue Hubert Gallez - 59111 BOUCHAIN',
    phone: '06 49 56 40 84',
    email: '',
    googleReviewUrl: 'https://www.google.com/search?q=Bar+Racuda+Bouchain+avis',
    mapsUrl: 'https://maps.google.com/?q=678+rue+Hubert+Gallez+59111+Bouchain'
  },
  loyalty: {
    stampsRequired: 8,
    rewardText: '1 boisson offerte au choix (café, soft ou demi)',
    welcomeBonus: 1
  },
  baserow: {
    enabled: false,
    baseUrl: 'https://api.baserow.io',
    apiToken: '',
    tables: {
      clients: '',
      events: '',
      responses: '',
      eventMeta: '',
      tickets: '',
      loyalty: '',
      offers: '',
      gallery: '',
      reservations: '',
      ideas: '',
      notifications: ''
    }
  },
  smtp: {
    enabled: false,
    host: '',
    port: 587,
    secure: false,
    user: '',
    pass: '',
    fromName: "BAR'RACUDA Bouchain",
    fromEmail: ''
  },
  publicBaseUrl: ''
};

const DEFAULT_LOCAL_DB = {
  clients: [],
  events: [],
  responses: []
};

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch {}
}

function applyEnvOverrides(cfg) {
  const env = process.env;
  if (env.BAR_PHONE) cfg.barInfo.phone = env.BAR_PHONE;
  if (env.GOOGLE_REVIEW_URL) cfg.barInfo.googleReviewUrl = env.GOOGLE_REVIEW_URL;
  if (env.MAPS_URL) cfg.barInfo.mapsUrl = env.MAPS_URL;
  if (env.LOYALTY_STAMPS) cfg.loyalty.stampsRequired = Number(env.LOYALTY_STAMPS) || 8;
  if (env.LOYALTY_REWARD) cfg.loyalty.rewardText = env.LOYALTY_REWARD;
  if (env.PUBLIC_BASE_URL) cfg.publicBaseUrl = env.PUBLIC_BASE_URL;

  if (env.BASEROW_ENABLED !== undefined) {
    cfg.baserow.enabled = env.BASEROW_ENABLED === 'true' || env.BASEROW_ENABLED === '1';
  }
  if (env.BASEROW_URL) cfg.baserow.baseUrl = env.BASEROW_URL;
  if (env.BASEROW_API_TOKEN) cfg.baserow.apiToken = env.BASEROW_API_TOKEN;
  if (env.BASEROW_TABLE_CLIENTS) cfg.baserow.tables.clients = env.BASEROW_TABLE_CLIENTS;
  if (env.BASEROW_TABLE_EVENTS) cfg.baserow.tables.events = env.BASEROW_TABLE_EVENTS;
  if (env.BASEROW_TABLE_RESPONSES) cfg.baserow.tables.responses = env.BASEROW_TABLE_RESPONSES;
  if (env.BASEROW_TABLE_EVENTMETA) cfg.baserow.tables.eventMeta = env.BASEROW_TABLE_EVENTMETA;
  if (env.BASEROW_TABLE_TICKETS) cfg.baserow.tables.tickets = env.BASEROW_TABLE_TICKETS;
  if (env.BASEROW_TABLE_LOYALTY) cfg.baserow.tables.loyalty = env.BASEROW_TABLE_LOYALTY;
  if (env.BASEROW_TABLE_OFFERS) cfg.baserow.tables.offers = env.BASEROW_TABLE_OFFERS;
  if (env.BASEROW_TABLE_GALLERY) cfg.baserow.tables.gallery = env.BASEROW_TABLE_GALLERY;
  if (env.BASEROW_TABLE_RESERVATIONS) cfg.baserow.tables.reservations = env.BASEROW_TABLE_RESERVATIONS;
  if (env.BASEROW_TABLE_IDEAS) cfg.baserow.tables.ideas = env.BASEROW_TABLE_IDEAS;
  if (env.BASEROW_TABLE_NOTIFICATIONS) cfg.baserow.tables.notifications = env.BASEROW_TABLE_NOTIFICATIONS;

  if (env.SMTP_ENABLED !== undefined) {
    cfg.smtp.enabled = env.SMTP_ENABLED === 'true' || env.SMTP_ENABLED === '1';
  }
  if (env.SMTP_HOST) cfg.smtp.host = env.SMTP_HOST;
  if (env.SMTP_PORT) cfg.smtp.port = Number(env.SMTP_PORT) || 587;
  if (env.SMTP_USER) cfg.smtp.user = env.SMTP_USER;
  if (env.SMTP_PASS) cfg.smtp.pass = env.SMTP_PASS;
  if (env.SMTP_FROM_EMAIL) cfg.smtp.fromEmail = env.SMTP_FROM_EMAIL;
  return cfg;
}

function getConfig() {
  ensureDataDir();
  let base = structuredClone(DEFAULT_CONFIG);
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      base = {
        barInfo: { ...DEFAULT_CONFIG.barInfo, ...(raw.barInfo || {}) },
        loyalty: { ...DEFAULT_CONFIG.loyalty, ...(raw.loyalty || {}) },
        baserow: {
          ...DEFAULT_CONFIG.baserow,
          ...(raw.baserow || {}),
          tables: { ...DEFAULT_CONFIG.baserow.tables, ...(raw.baserow?.tables || {}) }
        },
        smtp: { ...DEFAULT_CONFIG.smtp, ...(raw.smtp || {}) },
        publicBaseUrl: raw.publicBaseUrl || ''
      };
    } catch {}
  }
  return applyEnvOverrides(base);
}

function saveConfig(newConfig) {
  ensureDataDir();
  const merged = {
    barInfo: { ...DEFAULT_CONFIG.barInfo, ...(newConfig.barInfo || {}) },
    loyalty: { ...DEFAULT_CONFIG.loyalty, ...(newConfig.loyalty || {}) },
    baserow: {
      ...DEFAULT_CONFIG.baserow,
      ...(newConfig.baserow || {}),
      tables: { ...DEFAULT_CONFIG.baserow.tables, ...(newConfig.baserow?.tables || {}) }
    },
    smtp: { ...DEFAULT_CONFIG.smtp, ...(newConfig.smtp || {}) },
    publicBaseUrl: newConfig.publicBaseUrl || ''
  };
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2), 'utf8');
  } catch {}
  return applyEnvOverrides(merged);
}

function getLocalDb() {
  ensureDataDir();
  if (!fs.existsSync(LOCAL_DB_PATH)) {
    try {
      fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(DEFAULT_LOCAL_DB, null, 2), 'utf8');
    } catch {}
    return structuredClone(DEFAULT_LOCAL_DB);
  }
  try {
    const raw = JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf8'));
    return {
      clients: Array.isArray(raw.clients) ? raw.clients : [],
      events: Array.isArray(raw.events) ? raw.events : [],
      responses: Array.isArray(raw.responses) ? raw.responses : []
    };
  } catch {
    return structuredClone(DEFAULT_LOCAL_DB);
  }
}

function saveLocalDb(db) {
  ensureDataDir();
  try {
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch {}
  return db;
}

module.exports = {
  DATA_DIR,
  getConfig,
  saveConfig,
  getLocalDb,
  saveLocalDb
};
