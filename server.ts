import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateInvoicePdfBuffer } from './src/server/invoicePdfGenerator.ts';
import {
  generateBridgeBatLauncher,
  generateBridgeCommandLauncher,
  generateBridgeMjsScript,
  isValidPrivateLanIp,
  parseValidPrinterPort,
  resolveBridgeFirebaseConfig,
  sendEscposTcpBuffer,
} from './src/server/wifiPrintBridge.ts';
import type {
  BilletwebCatalogEvent,
  BilletwebCatalogTicketType,
  CompletedOrder,
  InvoiceDetails,
  TicketCustomizationConfig,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface CachedAttendee {
  id: string;
  eventId: string;
  eventName: string;
  barcode: string;
  extId: string;
  orderExtId: string;
  ticketName: string;
  buyerName: string;
  buyerEmail: string;
  price: number;
  used: boolean;
  usedDate?: string;
  lane?: string;
}

// In-memory cache for Billetweb attendees (respecting Billetweb's 10 calls/min rate limit)
let billetwebByBarcode = new Map<string, CachedAttendee>();
let billetwebEventsList: Array<{ id: string; name: string }> = [];
let billetwebTariffsByEvent = new Map<
  string,
  Array<{ id: string; name: string; price: number }>
>();
let lastBilletwebTariffsSyncAt: number = 0;
let lastBilletwebSyncAt: number = 0;
let syncInProgressPromise: Promise<void> | null = null;

// Translate French AZERTY unshifted top-row characters to digits (for US-configured USB scanners on FR OS)
const AZERTY_DIGIT_MAP: Record<string, string> = {
  '&': '1',
  'é': '2',
  '"': '3',
  "'": '4',
  '(': '5',
  '-': '6',
  'è': '7',
  '_': '8',
  'ç': '9',
  'à': '0',
};

function normalizeBarcodeCandidates(rawInput: string): string[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  const candidates = new Set<string>();
  candidates.add(trimmed);
  candidates.add(trimmed.toUpperCase());

  // If QR code contains a URL or query parameter (e.g. ?barcode=XYZ or /ticket/XYZ)
  if (trimmed.includes('/') || trimmed.includes('=')) {
    try {
      const url = new URL(trimmed);
      const bcParam =
        url.searchParams.get('barcode') ||
        url.searchParams.get('code') ||
        url.searchParams.get('id') ||
        url.searchParams.get('ticket');
      if (bcParam) {
        candidates.add(bcParam.trim());
        candidates.add(bcParam.trim().toUpperCase());
      }
      const lastSeg = url.pathname.split('/').filter(Boolean).pop();
      if (lastSeg) {
        candidates.add(lastSeg.trim());
        candidates.add(lastSeg.trim().toUpperCase());
      }
    } catch {
      // Not a full URL
    }
  }

  // AZERTY top-row translation candidate
  let azertyTranslated = '';
  let changed = false;
  for (const ch of trimmed) {
    if (AZERTY_DIGIT_MAP[ch]) {
      azertyTranslated += AZERTY_DIGIT_MAP[ch];
      changed = true;
    } else {
      azertyTranslated += ch;
    }
  }
  if (changed) {
    candidates.add(azertyTranslated);
    candidates.add(azertyTranslated.toUpperCase());
  }

  return Array.from(candidates);
}

function getEmailProviderInfo(): {
  configured: boolean;
  provider: 'brevo_api' | 'resend_api' | 'smtp' | 'none';
  sender: string | null;
  brevoConfigured: boolean;
  brevoSender: string | null;
} {
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const brevoSenderRaw =
    process.env.BREVO_SENDER_EMAIL?.trim() ||
    process.env.SMTP_FROM?.replace(/.*<([^>]+)>.*/, '$1').trim() ||
    process.env.SMTP_USER?.trim() ||
    null;

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser || null;

  // Priority 1: Brevo HTTPS API (never blocked by Render's SMTP port restrictions)
  if (brevoKey) {
    return {
      configured: true,
      provider: 'brevo_api',
      sender: brevoSenderRaw,
      brevoConfigured: true,
      brevoSender: brevoSenderRaw,
    };
  }
  if (process.env.RESEND_API_KEY?.trim()) {
    return {
      configured: true,
      provider: 'resend_api',
      sender: smtpFrom || 'onboarding@resend.dev',
      brevoConfigured: false,
      brevoSender: null,
    };
  }
  if (smtpHost && smtpUser && smtpPass && smtpPass.length > 0) {
    return {
      configured: true,
      provider: 'smtp',
      sender: smtpFrom,
      brevoConfigured: false,
      brevoSender: null,
    };
  }

  return {
    configured: false,
    provider: 'none',
    sender: null,
    brevoConfigured: false,
    brevoSender: null,
  };
}

let lastBilletwebIncrementalUnix: number = 0;
let lastCredentialsFingerprint: string = '';

function getBilletwebCredentials(): {
  configured: boolean;
  userId: string;
  apiKey: string;
} {
  const userId = (process.env.BILLETWEB_USER_ID || '').trim();
  const apiKey = (process.env.BILLETWEB_API_KEY || '').trim();

  return {
    configured: Boolean(userId && apiKey),
    userId,
    apiKey,
  };
}

function upsertAttendeeRecord(
  targetMap: Map<string, CachedAttendee>,
  raw: Record<string, unknown>,
  evId: string,
  evName: string
): void {
  const id = String(raw.id || '').trim();
  const barcode = String(raw.barcode || raw.code || '').trim();
  const extId = String(raw.ext_id || '').trim();

  // If ticket was cancelled/disabled on Billetweb, remove it from cache if present
  if (String(raw.disabled || '0') === '1') {
    if (barcode) {
      targetMap.delete(barcode);
      targetMap.delete(barcode.toUpperCase());
    }
    if (extId) {
      targetMap.delete(extId);
      targetMap.delete(extId.toUpperCase());
    }
    if (id) {
      targetMap.delete(id);
    }
    return;
  }

  const firstName = String(raw.firstname || '').trim();
  const lastName = String(raw.name || '').trim();
  const buyerName = [firstName, lastName].filter(Boolean).join(' ') || 'Visiteur Billetweb';
  const ticketName = String(raw.ticket || raw.category || 'Billet Billetweb').trim();
  const rawPriceStr = raw.price !== undefined && raw.price !== null ? String(raw.price).trim() : '';
  let price = rawPriceStr !== '' ? parseFloat(rawPriceStr) || 0 : 0;
  if (rawPriceStr === '' && billetwebTariffsByEvent.has(evId)) {
    const matchedTariff = billetwebTariffsByEvent
      .get(evId)
      ?.find((t) => t.name.trim().toLowerCase() === ticketName.toLowerCase());
    if (matchedTariff && matchedTariff.price > 0) {
      price = matchedTariff.price;
    }
  }
  const rawUsed = String(raw.used ?? '0').trim();
  // Billetweb `used` values: 0 = non composté, 1 = composté, 2 = sorti temporairement, 3 = expiré
  const used = rawUsed === '1' || rawUsed === '3';

  let cleanUsedDate: string | undefined;
  const rawUsedDateUnix = Number(raw.used_date_unix || 0);
  const rawUsedDateStr = raw.used_date ? String(raw.used_date).trim() : '';

  if (used) {
    if (Number.isFinite(rawUsedDateUnix) && rawUsedDateUnix > 0) {
      cleanUsedDate = new Date(rawUsedDateUnix * 1000).toISOString();
    } else if (
      rawUsedDateStr &&
      !rawUsedDateStr.startsWith('0000-00-00') &&
      rawUsedDateStr !== '0'
    ) {
      cleanUsedDate = rawUsedDateStr;
    } else {
      // Preserve locally known timestamp if Billetweb hasn't populated used_date yet
      const prev =
        (barcode && billetwebByBarcode.get(barcode)) ||
        (id && billetwebByBarcode.get(id)) ||
        undefined;
      if (prev && prev.eventId === evId && prev.id === id && prev.usedDate) {
        cleanUsedDate = prev.usedDate;
      }
    }
  }

  const rawLane = raw.lane ? String(raw.lane).trim() : '';

  const record: CachedAttendee = {
    id,
    eventId: evId,
    eventName: evName,
    barcode: barcode || extId || id,
    extId,
    orderExtId: String(raw.order_ext_id || raw.order_id || ''),
    ticketName,
    buyerName,
    buyerEmail: String(raw.email || ''),
    price,
    used,
    usedDate: cleanUsedDate,
    lane: used && rawLane ? rawLane : undefined,
  };

  if (barcode) {
    targetMap.set(barcode, record);
    targetMap.set(barcode.toUpperCase(), record);
  }
  if (extId) {
    targetMap.set(extId, record);
    targetMap.set(extId.toUpperCase(), record);
  }
  if (id) {
    targetMap.set(id, record);
  }
}

async function syncBilletwebAttendees(force: boolean = false): Promise<void> {
  const creds = getBilletwebCredentials();
  if (!creds.configured) return;

  const fingerprint = `${creds.userId}:${creds.apiKey.slice(0, 6)}`;
  if (fingerprint !== lastCredentialsFingerprint) {
    billetwebByBarcode = new Map<string, CachedAttendee>();
    billetwebEventsList = [];
    billetwebTariffsByEvent = new Map();
    lastBilletwebTariffsSyncAt = 0;
    lastBilletwebSyncAt = 0;
    lastBilletwebIncrementalUnix = 0;
    lastCredentialsFingerprint = fingerprint;
  }

  const now = Date.now();
  // Respect Billetweb's 10 calls/minute fair-use rate limit (minimum 8s between forced syncs, 60s normal TTL)
  const minIntervalMs = force ? 8_000 : 60_000;
  if (lastBilletwebSyncAt > 0 && now - lastBilletwebSyncAt < minIntervalMs) {
    return;
  }

  if (syncInProgressPromise) {
    return syncInProgressPromise;
  }

  syncInProgressPromise = (async () => {
    try {
      const syncStartedUnix = Math.floor(Date.now() / 1000);
      const authQuery = `user=${encodeURIComponent(creds.userId)}&key=${encodeURIComponent(creds.apiKey)}&version=1`;

      // 1. Fetch ALL events on the Billetweb organizer account (active + ongoing/past)
      const eventsUrl = `https://www.billetweb.fr/api/events?${authQuery}&past=1`;
      const evResp = await fetch(eventsUrl);
      if (!evResp.ok) {
        throw new Error(`Erreur API Billetweb /events (${evResp.status})`);
      }
      const evJson = (await evResp.json()) as Array<Record<string, unknown>>;
      const allEvents: Array<{ id: string; name: string }> = Array.isArray(evJson)
        ? evJson
            .map((ev) => ({
              id: String(ev.id || '').trim(),
              name: String(ev.name || `Événement #${ev.id}`).trim(),
            }))
            .filter((e) => Boolean(e.id))
        : [];

      const eventsNameMap = new Map<string, string>();
      for (const ev of allEvents) {
        eventsNameMap.set(ev.id, ev.name);
      }

      // 2. Try account-wide /api/attendees first (fetches ALL events in 1 single API call!)
      // Always perform a full fetch when ticket count is moderate or force=true so that check-in / un-check
      // toggles (`used`) performed in Billetweb's back-office or mobile app are reflected immediately.
      const useGlobalIncremental =
        !force && lastBilletwebIncrementalUnix > 0 && billetwebByBarcode.size > 15_000;
      const globalIncrementalParam = useGlobalIncremental
        ? `&last_update=${Math.max(0, lastBilletwebIncrementalUnix - 120)}`
        : '';

      let workingMap = useGlobalIncremental
        ? new Map<string, CachedAttendee>(billetwebByBarcode)
        : new Map<string, CachedAttendee>();

      let syncedViaGlobalEndpoint = false;
      try {
        const globalAttUrl = `https://www.billetweb.fr/api/attendees?${authQuery}${globalIncrementalParam}`;
        const globalResp = await fetch(globalAttUrl);
        if (globalResp.ok) {
          const globalJson = (await globalResp.json()) as Array<Record<string, unknown>>;
          if (Array.isArray(globalJson)) {
            if (globalJson.length === 0) {
              syncedViaGlobalEndpoint = true;
            } else if (Boolean(globalJson[0].event || globalJson[0].event_id)) {
              for (const raw of globalJson) {
                const evId = String(raw.event || raw.event_id || '').trim();
                if (!evId) continue;
                const evName =
                  eventsNameMap.get(evId) ||
                  String(raw.event_name || `Événement #${evId}`).trim();
                upsertAttendeeRecord(workingMap, raw, evId, evName);
              }
              syncedViaGlobalEndpoint = true;
            }
          }
        }
      } catch {
        // Fallback to per-event endpoint below
      }

      // 3. Fallback: iterate ALL events (prioritizing active/upcoming events, with rate-limit safety)
      if (!syncedViaGlobalEndpoint) {
        const isFallbackIncremental =
          !force && lastBilletwebIncrementalUnix > 0 && billetwebByBarcode.size > 0;
        const fallbackIncrementalParam = isFallbackIncremental
          ? `&last_update=${Math.max(0, lastBilletwebIncrementalUnix - 120)}`
          : '';
        workingMap = isFallbackIncremental
          ? new Map<string, CachedAttendee>(billetwebByBarcode)
          : new Map<string, CachedAttendee>();

        let prioritizedEvents = allEvents;
        try {
          const activeResp = await fetch(
            `https://www.billetweb.fr/api/events?${authQuery}&past=0`
          );
          if (activeResp.ok) {
            const activeJson = (await activeResp.json()) as Array<Record<string, unknown>>;
            if (Array.isArray(activeJson) && activeJson.length > 0) {
              const activeIds = new Set(
                activeJson.map((ev) => String(ev.id || '').trim()).filter(Boolean)
              );
              const activeList = allEvents.filter((e) => activeIds.has(e.id));
              const otherList = allEvents.filter((e) => !activeIds.has(e.id));
              prioritizedEvents = [...activeList, ...otherList];
            }
          }
        } catch {
          // Keep allEvents order
        }

        for (let i = 0; i < prioritizedEvents.length; i++) {
          const ev = prioritizedEvents[i];
          // Respect Billetweb's 10 calls/minute rate limit on /attendees if account has > 8 events
          if (i > 0 && i % 8 === 0) {
            await new Promise((resolve) => setTimeout(resolve, 6_500));
          }
          const attendeesUrl = `https://www.billetweb.fr/api/event/${encodeURIComponent(ev.id)}/attendees?${authQuery}${fallbackIncrementalParam}`;
          const attResp = await fetch(attendeesUrl);
          if (!attResp.ok) continue;
          const attJson = (await attResp.json()) as Array<Record<string, unknown>>;
          if (!Array.isArray(attJson)) continue;

          for (const raw of attJson) {
            upsertAttendeeRecord(workingMap, raw, ev.id, ev.name);
          }
        }
      }

      billetwebByBarcode = workingMap;
      billetwebEventsList = allEvents;
      lastBilletwebSyncAt = Date.now();
      lastBilletwebIncrementalUnix = syncStartedUnix;
    } finally {
      syncInProgressPromise = null;
    }
  })();

  return syncInProgressPromise;
}

async function syncBilletwebConfiguredTariffs(force: boolean = false): Promise<void> {
  const creds = getBilletwebCredentials();
  if (!creds.configured || billetwebEventsList.length === 0) return;

  const now = Date.now();
  const minInterval = force ? 15_000 : 5 * 60_000;
  if (lastBilletwebTariffsSyncAt > 0 && now - lastBilletwebTariffsSyncAt < minInterval) {
    return;
  }

  const authQuery = `user=${encodeURIComponent(creds.userId)}&key=${encodeURIComponent(creds.apiKey)}&version=1`;
  // Fetch configured tariffs (/api/event/{id}/tickets) for up to 8 events per sync cycle to stay well below rate limits
  const eventsToQuery = billetwebEventsList.slice(0, 8);
  for (const ev of eventsToQuery) {
    try {
      const resp = await fetch(
        `https://www.billetweb.fr/api/event/${encodeURIComponent(ev.id)}/tickets?${authQuery}`
      );
      if (!resp.ok) continue;
      const json = (await resp.json()) as Array<Record<string, unknown>>;
      if (!Array.isArray(json)) continue;
      const tariffs = json
        .map((t) => ({
          id: String(t.id || '').trim(),
          name: String(t.name || t.full_name || '').trim(),
          price: parseFloat(String(t.price || '0')) || 0,
        }))
        .filter((t) => Boolean(t.name));
      billetwebTariffsByEvent.set(ev.id, tariffs);
    } catch {
      // Ignore individual event tariff fetch failure; attendee-derived tariffs still populate
    }
  }
  lastBilletwebTariffsSyncAt = Date.now();
}

function buildBilletwebCatalog(): BilletwebCatalogEvent[] {
  const eventsMap = new Map<
    string,
    {
      id: string;
      name: string;
      totalTickets: number;
      validTickets: number;
      usedTickets: number;
      ticketsByNormName: Map<string, BilletwebCatalogTicketType>;
    }
  >();

  for (const ev of billetwebEventsList) {
    eventsMap.set(ev.id, {
      id: ev.id,
      name: ev.name,
      totalTickets: 0,
      validTickets: 0,
      usedTickets: 0,
      ticketsByNormName: new Map(),
    });

    const configuredTariffs = billetwebTariffsByEvent.get(ev.id) || [];
    for (const tariff of configuredTariffs) {
      const normName = tariff.name.trim().toLowerCase();
      if (!normName) continue;
      eventsMap.get(ev.id)!.ticketsByNormName.set(normName, {
        key: `${ev.id}::${tariff.name.trim()}`,
        tariffId: tariff.id || undefined,
        eventId: ev.id,
        eventName: ev.name,
        name: tariff.name.trim(),
        price: tariff.price,
        totalCount: 0,
        validCount: 0,
        usedCount: 0,
      });
    }
  }

  // Deduplicate attendees across barcode / extId / id keys in billetwebByBarcode
  const seenAttendees = new Set<string>();
  for (const att of billetwebByBarcode.values()) {
    const uniqueKey = `${att.eventId}:${att.id || att.barcode}`;
    if (seenAttendees.has(uniqueKey)) continue;
    seenAttendees.add(uniqueKey);

    let evEntry = eventsMap.get(att.eventId);
    if (!evEntry) {
      evEntry = {
        id: att.eventId,
        name: att.eventName || `Événement #${att.eventId}`,
        totalTickets: 0,
        validTickets: 0,
        usedTickets: 0,
        ticketsByNormName: new Map(),
      };
      eventsMap.set(att.eventId, evEntry);
    }

    evEntry.totalTickets += 1;
    if (att.used) {
      evEntry.usedTickets += 1;
    } else {
      evEntry.validTickets += 1;
    }

    const cleanName = (att.ticketName || 'Billet Billetweb').trim();
    const normName = cleanName.toLowerCase();
    let tEntry = evEntry.ticketsByNormName.get(normName);
    if (!tEntry) {
      tEntry = {
        key: `${att.eventId}::${cleanName}`,
        eventId: att.eventId,
        eventName: evEntry.name,
        name: cleanName,
        price: att.price,
        totalCount: 0,
        validCount: 0,
        usedCount: 0,
      };
      evEntry.ticketsByNormName.set(normName, tEntry);
    }

    tEntry.totalCount += 1;
    if (att.used) {
      tEntry.usedCount += 1;
    } else {
      tEntry.validCount += 1;
    }
    if (tEntry.price === 0 && att.price > 0) {
      tEntry.price = att.price;
    }
  }

  return Array.from(eventsMap.values()).map((ev) => ({
    id: ev.id,
    name: ev.name,
    totalTickets: ev.totalTickets,
    validTickets: ev.validTickets,
    usedTickets: ev.usedTickets,
    ticketTypes: Array.from(ev.ticketsByNormName.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'fr')
    ),
  }));
}

function isBilletwebTicketAcceptedToday(
  ticket: CachedAttendee,
  restrictionMode?: 'all' | 'custom',
  acceptedEventIds?: string[],
  acceptedTicketKeys?: string[]
): boolean {
  if (restrictionMode !== 'custom') {
    return true;
  }

  const evId = String(ticket.eventId || '').trim();
  const normTicketName = String(ticket.ticketName || '').trim().toLowerCase();

  const eventSet = new Set(
    (Array.isArray(acceptedEventIds) ? acceptedEventIds : [])
      .map((x) => String(x || '').trim())
      .filter(Boolean)
  );
  if (eventSet.has(evId)) {
    return true;
  }

  const keySet = new Set(
    (Array.isArray(acceptedTicketKeys) ? acceptedTicketKeys : [])
      .map((x) => String(x || '').trim().toLowerCase())
      .filter(Boolean)
  );

  if (
    keySet.has(`${evId.toLowerCase()}::${normTicketName}`) ||
    keySet.has(`*::${normTicketName}`)
  ) {
    return true;
  }

  return false;
}

async function markAttendeeUsedInBilletweb(
  eventId: string,
  attendeeId: string,
  usedState: 0 | 1 | 2 = 1
): Promise<boolean> {
  const creds = getBilletwebCredentials();
  if (!creds.configured) return false;

  // Official Billetweb OpenAPI check-in endpoint: POST /api/event/{id}/check
  const url = `https://www.billetweb.fr/api/event/${encodeURIComponent(eventId)}/check?user=${encodeURIComponent(creds.userId)}&key=${encodeURIComponent(creds.apiKey)}&version=1`;

  const parsedId = Number(attendeeId);
  const usedDateUnix = Math.floor(Date.now() / 1000);
  const payload = {
    data: [
      {
        id: Number.isFinite(parsedId) && parsedId > 0 ? parsedId : attendeeId,
        used: usedState,
        lane: 'Caisse Parc',
        used_date_unix: usedDateUnix,
      },
    ],
  };

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const rawText = await resp.text();
  let parsedBody: unknown = null;
  if (rawText.trim()) {
    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      // non-JSON response
    }
  }

  if (resp.status === 401 || resp.status === 403) {
    throw new Error(
      `Billetweb a refusé le compostage (${resp.status}) : vérifiez que votre clé API Billetweb possède bien les droits d'écriture / contrôle d'accès.`
    );
  }

  if (!resp.ok) {
    const detail =
      parsedBody && typeof parsedBody === 'object' && 'description' in parsedBody
        ? String((parsedBody as Record<string, unknown>).description)
        : rawText.slice(0, 160);
    throw new Error(
      `Échec de validation Billetweb HTTP ${resp.status}${detail ? ` (${detail})` : ''}`
    );
  }

  if (
    parsedBody &&
    typeof parsedBody === 'object' &&
    !Array.isArray(parsedBody) &&
    Boolean((parsedBody as Record<string, unknown>).error)
  ) {
    const errObj = parsedBody as Record<string, unknown>;
    throw new Error(
      `Erreur Billetweb (${String(errObj.error)}) : ${String(errObj.description || errObj.message || 'compostage refusé')}`
    );
  }

  const isNowUsed = usedState === 1;
  const isoUsedDate = isNowUsed ? new Date(usedDateUnix * 1000).toISOString() : undefined;
  // Update cached entries matching this attendeeId
  for (const [key, item] of billetwebByBarcode.entries()) {
    if (item.id === attendeeId && item.eventId === eventId) {
      billetwebByBarcode.set(key, {
        ...item,
        used: isNowUsed,
        usedDate: isoUsedDate,
        lane: isNowUsed ? 'Caisse Parc' : undefined,
      });
    }
  }

  return true;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // ==========================================================================
  // 1. INTEGRATIONS STATUS (NO SECRETS EXPOSED)
  // ==========================================================================
  app.get('/api/integrations/status', (_req, res) => {
    const emailInfo = getEmailProviderInfo();
    const bwCreds = getBilletwebCredentials();

    // Count unique attendees in cache
    const uniqueAttendeeIds = new Set<string>();
    for (const item of billetwebByBarcode.values()) {
      uniqueAttendeeIds.add(`${item.eventId}:${item.id}`);
    }

    res.json({
      email: {
        configured: emailInfo.configured,
        provider: emailInfo.provider,
        sender: emailInfo.sender,
        brevoConfigured: emailInfo.brevoConfigured,
        brevoSender: emailInfo.brevoSender,
      },
      billetweb: {
        configured: bwCreds.configured,
        events: billetwebEventsList,
        cachedTicketsCount: uniqueAttendeeIds.size,
        lastSyncAt: lastBilletwebSyncAt ? new Date(lastBilletwebSyncAt).toISOString() : null,
      },
    });
  });

  // ==========================================================================
  // 2. A4 PDF INVOICE DOWNLOAD & AUTOMATIC EMAIL DISPATCH (PDF ATTACHMENT ONLY)
  // ==========================================================================
  app.post('/api/invoice-pdf', async (req, res) => {
    try {
      const { order, invoice, config } = req.body as {
        order?: CompletedOrder;
        invoice?: InvoiceDetails;
        config?: TicketCustomizationConfig;
      };

      if (!order || !invoice || !config) {
        res.status(400).json({ error: 'Données de facturation incomplètes pour générer le PDF.' });
        return;
      }

      const pdfBuffer = await generateInvoicePdfBuffer({ order, invoice, config });
      const safeInvoiceNum = (invoice.invoiceNumber || 'FACTURE').replace(/[^a-zA-Z0-9_-]/g, '_');

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeInvoiceNum}.pdf"`);
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.send(pdfBuffer);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erreur lors de la génération du PDF de la facture.';
      console.error('Generate invoice PDF error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/send-invoice', async (req, res) => {
    try {
      const {
        to,
        bcc,
        replyTo,
        senderName,
        senderEmail: gmailSenderEmail,
        subject,
        textBody,
        invoiceNumber,
        preferredProvider,
        order,
        invoice,
        config,
      } = req.body as {
        to?: string;
        bcc?: string;
        replyTo?: string;
        senderName?: string;
        senderEmail?: string;
        subject?: string;
        textBody?: string;
        invoiceNumber?: string;
        preferredProvider?: 'auto' | 'brevo' | 'gmail_oauth';
        order?: CompletedOrder;
        invoice?: InvoiceDetails;
        config?: TicketCustomizationConfig;
      };

      const cleanTo = typeof to === 'string' ? to.trim() : '';
      if (!cleanTo || !cleanTo.includes('@') || /[\r\n]/.test(cleanTo)) {
        res.status(400).json({ error: 'Adresse email destinataire invalide.' });
        return;
      }

      if (!order || !invoice || !config) {
        res.status(400).json({
          error: 'Données de commande ou de facture manquantes pour générer la pièce jointe PDF.',
        });
        return;
      }

      const safePreference: 'auto' | 'brevo' | 'gmail_oauth' =
        preferredProvider === 'brevo' || preferredProvider === 'gmail_oauth'
          ? preferredProvider
          : 'auto';

      const authHeader = req.headers.authorization || '';
      const rawBearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const gmailBearerToken = safePreference === 'brevo' ? '' : rawBearer;

      const emailInfo = getEmailProviderInfo();

      if (safePreference === 'brevo' && !emailInfo.brevoConfigured) {
        res.status(503).json({
          error:
            "Brevo est sélectionné mais la clé BREVO_API_KEY n'est pas encore configurée sur le serveur. Ajoutez BREVO_API_KEY et BREVO_SENDER_EMAIL dans Render > Environment puis redémarrez le service.",
          code: 'BREVO_NOT_CONFIGURED',
        });
        return;
      }

      if (safePreference === 'gmail_oauth' && !gmailBearerToken) {
        res.status(401).json({
          error:
            'Le mode Gmail est sélectionné mais aucune boîte Google n’est connectée. Cliquez sur « Sign in with Google (Relier Gmail) » ou passez sur Brevo dans Paramètres > Factures.',
          code: 'GMAIL_NOT_CONNECTED',
        });
        return;
      }

      if (!gmailBearerToken && !emailInfo.configured) {
        res.status(503).json({
          error:
            "Aucun service mail n'est actif. Configurez Brevo (BREVO_API_KEY + BREVO_SENDER_EMAIL dans Render > Environment) ou cliquez sur « Sign in with Google (Relier Gmail) ».",
          code: 'EMAIL_NOT_CONFIGURED',
        });
        return;
      }

      // Generate official A4 PDF attachment buffer
      const pdfBuffer = await generateInvoicePdfBuffer({ order, invoice, config });

      const safeInvoiceNum = (
        invoiceNumber ||
        invoice.invoiceNumber ||
        'FACTURE'
      ).replace(/[^a-zA-Z0-9_-]/g, '_');
      const pdfFilename = `${safeInvoiceNum}.pdf`;

      const finalSubject =
        subject || `Votre facture ${invoiceNumber || invoice.invoiceNumber || ''}`.trim();
      const plainGreeting = (
        textBody || 'Bonjour,\n\nVeuillez trouver ci-joint votre facture acquittée au format PDF.'
      ).trim();

      const greetingHtml = plainGreeting
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br/>');

      // Email body strictly contains ONLY the short greeting text (invoice is ONLY attached as PDF)
      const bodyOnlyHtml = `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #1e293b; font-size: 14px; line-height: 1.6;">${greetingHtml}</div>`;

      // Priority 1: Direct Gmail API using user's Google OAuth Bearer token
      if (gmailBearerToken) {
        const streamTransport = nodemailer.createTransport({
          streamTransport: true,
          newline: 'windows',
          buffer: true,
        });

        const formattedFrom =
          gmailSenderEmail && gmailSenderEmail.includes('@')
            ? senderName
              ? `"${senderName.replace(/"/g, '')}" <${gmailSenderEmail.trim()}>`
              : gmailSenderEmail.trim()
            : undefined;

        const compiled = await streamTransport.sendMail({
          ...(formattedFrom ? { from: formattedFrom } : {}),
          to: cleanTo,
          ...(bcc && bcc.includes('@') ? { bcc: bcc.trim() } : {}),
          ...(replyTo && replyTo.includes('@') ? { replyTo: replyTo.trim() } : {}),
          subject: finalSubject,
          text: plainGreeting,
          html: bodyOnlyHtml,
          attachments: [
            {
              filename: pdfFilename,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ],
        });

        const rawBuffer = Buffer.isBuffer(compiled.message)
          ? compiled.message
          : Buffer.from(String(compiled.message), 'utf-8');

        const base64UrlMessage = rawBuffer
          .toString('base64')
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');

        const gmailResp = await fetch(
          'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${gmailBearerToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ raw: base64UrlMessage }),
          }
        );

        if (!gmailResp.ok) {
          const errPayload = await gmailResp.text();
          if (gmailResp.status === 401 || gmailResp.status === 403) {
            res.status(401).json({
              error:
                'Votre session Gmail a expiré ou nécessite une reconnexion. Cliquez sur « Reconnecter Gmail ».',
              code: 'GMAIL_TOKEN_EXPIRED',
            });
            return;
          }
          throw new Error(`Erreur API Gmail (${gmailResp.status}): ${errPayload}`);
        }

        res.json({ ok: true, provider: 'gmail_oauth', sentTo: cleanTo, filename: pdfFilename });
        return;
      }

      if (safePreference !== 'brevo' && emailInfo.provider === 'smtp') {
        const port = parseInt(process.env.SMTP_PORT || '465', 10) || 465;
        const secure = port === 465;
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST?.trim(),
          port,
          secure,
          connectionTimeout: 8000,
          greetingTimeout: 8000,
          socketTimeout: 10000,
          auth: {
            user: process.env.SMTP_USER?.trim(),
            pass: process.env.SMTP_PASS?.trim(),
          },
        });

        const rawFromAddress =
          process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || '';
        const formattedFrom =
          senderName && !rawFromAddress.includes('<')
            ? `"${senderName.replace(/"/g, '')}" <${rawFromAddress}>`
            : rawFromAddress;

        await transporter.sendMail({
          from: formattedFrom,
          to: cleanTo,
          ...(bcc && bcc.includes('@') ? { bcc: bcc.trim() } : {}),
          ...(replyTo && replyTo.includes('@') ? { replyTo: replyTo.trim() } : {}),
          subject: finalSubject,
          text: plainGreeting,
          html: bodyOnlyHtml,
          attachments: [
            {
              filename: pdfFilename,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ],
        });

        res.json({ ok: true, provider: 'smtp', sentTo: cleanTo, filename: pdfFilename });
        return;
      }

      if (safePreference === 'brevo' || (!gmailBearerToken && emailInfo.provider === 'brevo_api')) {
        const brevoKey = process.env.BREVO_API_KEY?.trim();
        if (!brevoKey) {
          res.status(503).json({
            error:
              "Clé BREVO_API_KEY manquante sur le serveur. Ajoutez-la dans Render > Environment.",
            code: 'BREVO_NOT_CONFIGURED',
          });
          return;
        }

        const senderEmail =
          process.env.BREVO_SENDER_EMAIL?.trim() ||
          process.env.SMTP_USER?.trim() ||
          process.env.SMTP_FROM?.replace(/.*<([^>]+)>.*/, '$1').trim() ||
          (config.email && config.email.includes('@') ? config.email.trim() : '') ||
          (replyTo && replyTo.includes('@') ? replyTo.trim() : '');

        if (!senderEmail || !senderEmail.includes('@')) {
          res.status(400).json({
            error:
              "Adresse d'expéditeur Brevo manquante : ajoutez BREVO_SENDER_EMAIL dans Render > Environment (ou renseignez votre email d'établissement dans Paramètres > Factures) avec l'adresse validée sur Brevo.",
            code: 'BREVO_SENDER_MISSING',
          });
          return;
        }

        const brevoResp = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': brevoKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            sender: {
              name: senderName || config.invoiceCompanyName || config.storeName || 'Facturation',
              email: senderEmail,
            },
            to: [{ email: cleanTo }],
            ...(bcc && bcc.includes('@') ? { bcc: [{ email: bcc.trim() }] } : {}),
            ...(replyTo && replyTo.includes('@') ? { replyTo: { email: replyTo.trim() } } : {}),
            subject: finalSubject,
            htmlContent: bodyOnlyHtml,
            textContent: plainGreeting,
            attachment: [
              {
                name: pdfFilename,
                content: pdfBuffer.toString('base64'),
              },
            ],
          }),
        });

        if (!brevoResp.ok) {
          const errText = await brevoResp.text();
          let brevoDetail = errText;
          try {
            const parsed = JSON.parse(errText) as { message?: string; code?: string };
            if (parsed?.message) brevoDetail = parsed.message;
          } catch {
            // keep raw text
          }

          if (brevoResp.status === 401) {
            throw new Error(
              'Clé API Brevo refusée (401). Vérifiez la valeur de BREVO_API_KEY dans Render > Environment.'
            );
          }
          if (/sender|not valid|unverified/i.test(brevoDetail)) {
            throw new Error(
              `Adresse expéditeur « ${senderEmail} » non validée sur Brevo. Dans Brevo > Expéditeurs, domaines et IP > Expéditeurs, validez cette adresse puis réessayez.`
            );
          }
          throw new Error(`Erreur Brevo (${brevoResp.status}) : ${brevoDetail}`);
        }

        res.json({ ok: true, provider: 'brevo_api', sentTo: cleanTo, filename: pdfFilename });
        return;
      }

      if (emailInfo.provider === 'resend_api') {
        const resendKey = process.env.RESEND_API_KEY!.trim();
        const fromHeader =
          process.env.SMTP_FROM?.trim() ||
          `${senderName || 'Facturation'} <onboarding@resend.dev>`;

        const resendResp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromHeader,
            to: [cleanTo],
            ...(bcc && bcc.includes('@') ? { bcc: [bcc.trim()] } : {}),
            ...(replyTo && replyTo.includes('@') ? { reply_to: replyTo.trim() } : {}),
            subject: finalSubject,
            html: bodyOnlyHtml,
            text: plainGreeting,
            attachments: [
              {
                filename: pdfFilename,
                content: pdfBuffer.toString('base64'),
              },
            ],
          }),
        });

        if (!resendResp.ok) {
          const errText = await resendResp.text();
          throw new Error(`Erreur Resend (${resendResp.status}): ${errText}`);
        }

        res.json({ ok: true, provider: 'resend_api', sentTo: cleanTo, filename: pdfFilename });
        return;
      }

      res.status(500).json({ error: "Fournisseur d'email non reconnu." });
    } catch (err: unknown) {
      const rawMessage =
        err instanceof Error ? err.message : "Erreur lors de l'envoi de l'email.";
      console.error('Send invoice error:', rawMessage);
      const isSmtpBlocked =
        /ETIMEDOUT|ECONNREFUSED|ESOCKET|Connection timeout/i.test(rawMessage);
      const friendlyError = isSmtpBlocked
        ? "Connexion SMTP bloquée par l'hébergeur (l'offre gratuite Render bloque les ports SMTP 25, 465 et 587). Sur Render, utilisez soit le bouton « Sign in with Google (Relier Gmail) » (port 443), soit une clé gratuite BREVO_API_KEY + SMTP_USER dans Render > Environment."
        : rawMessage;
      res.status(500).json({ error: friendlyError });
    }
  });

  // ==========================================================================
  // 3. BILLETWEB SYNC, BARCODE SCAN & CHECK-IN VALIDATION
  // ==========================================================================
  app.get('/api/billetweb/catalog', async (req, res) => {
    try {
      const creds = getBilletwebCredentials();
      if (!creds.configured) {
        res.json({
          configured: false,
          events: [],
          cachedTicketsCount: 0,
          lastSyncAt: null,
        });
        return;
      }

      const forceRefresh = req.query.refresh === '1';
      await syncBilletwebAttendees(forceRefresh);
      await syncBilletwebConfiguredTariffs(forceRefresh);

      const catalog = buildBilletwebCatalog();
      const totalCached = catalog.reduce((sum, ev) => sum + ev.totalTickets, 0);

      res.json({
        configured: true,
        events: catalog,
        cachedTicketsCount: totalCached,
        lastSyncAt: lastBilletwebSyncAt ? new Date(lastBilletwebSyncAt).toISOString() : null,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erreur lors du chargement du catalogue Billetweb.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/billetweb/sync', async (_req, res) => {
    try {
      const creds = getBilletwebCredentials();
      if (!creds.configured) {
        res.status(503).json({
          error:
            'Les identifiants BILLETWEB_USER_ID et BILLETWEB_API_KEY ne sont pas encore renseignés sur le serveur.',
          code: 'BILLETWEB_NOT_CONFIGURED',
        });
        return;
      }

      await syncBilletwebAttendees(true);
      await syncBilletwebConfiguredTariffs(true);

      const catalog = buildBilletwebCatalog();
      const uniqueIds = new Set<string>();
      for (const item of billetwebByBarcode.values()) {
        uniqueIds.add(`${item.eventId}:${item.id}`);
      }

      res.json({
        ok: true,
        events: billetwebEventsList,
        catalogEvents: catalog,
        cachedTicketsCount: uniqueIds.size,
        lastSyncAt: lastBilletwebSyncAt ? new Date(lastBilletwebSyncAt).toISOString() : null,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur de synchronisation Billetweb.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/billetweb/scan', async (req, res) => {
    try {
      const {
        barcode,
        autoValidate = true,
        restrictionMode,
        acceptedEventIds,
        acceptedTicketKeys,
      } = req.body as {
        barcode?: string;
        autoValidate?: boolean;
        restrictionMode?: 'all' | 'custom';
        acceptedEventIds?: string[];
        acceptedTicketKeys?: string[];
      };

      if (!barcode || !barcode.trim()) {
        res.status(400).json({ error: 'Code-barres vide.' });
        return;
      }

      const creds = getBilletwebCredentials();
      if (!creds.configured) {
        res.status(503).json({
          error:
            'Billetweb non connecté : ajoutez BILLETWEB_USER_ID et BILLETWEB_API_KEY dans la configuration serveur.',
          code: 'BILLETWEB_NOT_CONFIGURED',
        });
        return;
      }

      // Sync if cache is empty or stale (> 60s)
      await syncBilletwebAttendees(false);

      const candidates = normalizeBarcodeCandidates(barcode);
      let found: CachedAttendee | undefined;
      for (const candidate of candidates) {
        found = billetwebByBarcode.get(candidate);
        if (found) break;
      }

      // If not found in cache (e.g. customer bought ticket online 15 seconds ago!), try one forced sync
      if (!found) {
        await syncBilletwebAttendees(true);
        for (const candidate of candidates) {
          found = billetwebByBarcode.get(candidate);
          if (found) break;
        }
      }

      if (!found) {
        res.status(404).json({
          found: false,
          error: `Aucun billet Billetweb trouvé pour le code « ${barcode.trim()} ».`,
        });
        return;
      }

      // If price is 0 and tariffs haven't been synced yet, try syncing configured tariffs once so facial price is known
      if (
        found.price === 0 &&
        !/gratuit|invit/i.test(found.ticketName) &&
        !billetwebTariffsByEvent.has(found.eventId)
      ) {
        await syncBilletwebConfiguredTariffs(false);
      }
      if (
        found.price === 0 &&
        !/gratuit|invit/i.test(found.ticketName) &&
        billetwebTariffsByEvent.has(found.eventId)
      ) {
        const matchedTariff = billetwebTariffsByEvent
          .get(found.eventId)
          ?.find((t) => t.name.trim().toLowerCase() === found!.ticketName.trim().toLowerCase());
        if (matchedTariff && matchedTariff.price > 0) {
          found = { ...found, price: matchedTariff.price };
        }
      }

      // Enforce daily accepted Billetweb events & season tickets BEFORE marking ticket as used!
      if (
        !isBilletwebTicketAcceptedToday(
          found,
          restrictionMode,
          acceptedEventIds,
          acceptedTicketKeys
        )
      ) {
        res.json({
          found: true,
          rejectedByRule: true,
          alreadyUsed: found.used,
          validatedNow: false,
          ticket: found,
          error: `Billet refusé aujourd'hui : le billet « ${found.ticketName} » (${
            found.eventName || `Événement #${found.eventId}`
          }) n'est pas autorisé dans les paramètres Billetterie du jour.`,
        });
        return;
      }

      if (found.used) {
        // If usedDate is missing and cache is older than 8s, refresh once from Billetweb to fetch used_date
        if (!found.usedDate && Date.now() - lastBilletwebSyncAt > 8_000) {
          await syncBilletwebAttendees(true);
          for (const candidate of candidates) {
            const refreshed = billetwebByBarcode.get(candidate);
            if (refreshed) {
              found = refreshed;
              break;
            }
          }
        }

        res.json({
          found: true,
          alreadyUsed: true,
          validatedNow: false,
          ticket: found,
        });
        return;
      }

      let validatedNow = false;
      let updatedTicket: CachedAttendee = found;
      if (autoValidate) {
        await markAttendeeUsedInBilletweb(found.eventId, found.id, 1);
        validatedNow = true;
        updatedTicket =
          billetwebByBarcode.get(found.barcode) || {
            ...found,
            used: true,
            usedDate: new Date().toISOString(),
            lane: 'Caisse Parc',
          };
      }

      res.json({
        found: true,
        alreadyUsed: false,
        validatedNow,
        ticket: updatedTicket,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erreur lors de la vérification Billetweb.';
      console.error('Billetweb scan error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/billetweb/validate', async (req, res) => {
    try {
      const { tickets } = req.body as {
        tickets?: Array<{ eventId: string; attendeeId: string }>;
      };

      if (!Array.isArray(tickets) || tickets.length === 0) {
        res.json({ ok: true, validatedCount: 0 });
        return;
      }

      const creds = getBilletwebCredentials();
      if (!creds.configured) {
        res.status(503).json({
          error: 'Billetweb non configuré.',
          code: 'BILLETWEB_NOT_CONFIGURED',
        });
        return;
      }

      let validatedCount = 0;
      for (const t of tickets) {
        if (t.eventId && t.attendeeId) {
          await markAttendeeUsedInBilletweb(String(t.eventId), String(t.attendeeId), 1);
          validatedCount++;
        }
      }

      res.json({ ok: true, validatedCount });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erreur de validation Billetweb.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/billetweb/unvalidate', async (req, res) => {
    try {
      const { eventId, attendeeId, barcode, tickets } = req.body as {
        eventId?: string;
        attendeeId?: string;
        barcode?: string;
        tickets?: Array<{ eventId?: string; attendeeId?: string; barcode?: string }>;
      };

      const creds = getBilletwebCredentials();
      if (!creds.configured) {
        res.status(503).json({
          error: 'Billetweb non configuré.',
          code: 'BILLETWEB_NOT_CONFIGURED',
        });
        return;
      }

      await syncBilletwebAttendees(false);

      const itemsToProcess = Array.isArray(tickets) && tickets.length > 0
        ? tickets
        : [{ eventId, attendeeId, barcode }];

      let unvalidatedCount = 0;
      let lastTicket: CachedAttendee | undefined;

      for (const entry of itemsToProcess) {
        let targetEventId = entry.eventId ? String(entry.eventId).trim() : '';
        let targetAttendeeId = entry.attendeeId ? String(entry.attendeeId).trim() : '';
        let matched: CachedAttendee | undefined;

        if (entry.barcode && entry.barcode.trim()) {
          const candidates = normalizeBarcodeCandidates(entry.barcode);
          for (const candidate of candidates) {
            matched = billetwebByBarcode.get(candidate);
            if (matched) break;
          }
          if (!matched && Date.now() - lastBilletwebSyncAt > 8_000) {
            await syncBilletwebAttendees(true);
            for (const candidate of candidates) {
              matched = billetwebByBarcode.get(candidate);
              if (matched) break;
            }
          }
          if (matched) {
            targetEventId = targetEventId || matched.eventId;
            targetAttendeeId = targetAttendeeId || matched.id;
          }
        }

        if (!targetEventId || !targetAttendeeId) {
          continue;
        }

        await markAttendeeUsedInBilletweb(targetEventId, targetAttendeeId, 0);
        unvalidatedCount++;

        const refreshed =
          (entry.barcode && billetwebByBarcode.get(entry.barcode.trim())) ||
          billetwebByBarcode.get(targetAttendeeId) ||
          (matched
            ? { ...matched, used: false, usedDate: undefined, lane: undefined }
            : undefined);
        if (refreshed) {
          lastTicket = refreshed;
        }
      }

      if (unvalidatedCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'Impossible de retrouver ce billet sur Billetweb pour le dévalider.',
        });
        return;
      }

      res.json({
        ok: true,
        unvalidatedCount,
        ticket: lastTicket,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erreur lors de la dévalidation Billetweb.';
      console.error('Billetweb unvalidate error:', message);
      res.status(500).json({ error: message });
    }
  });

  // ==========================================================================
  // 4. WI-FI ESC/POS PRINT BRIDGE & PASSERELLE DOWNLOADS
  // ==========================================================================
  app.post('/api/print/escpos', async (req, res) => {
    try {
      const { printerIp, printerPort, escposBase64 } = req.body as {
        printerIp?: string;
        printerPort?: number;
        escposBase64?: string;
      };

      const cleanIp = typeof printerIp === 'string' ? printerIp.trim() : '';
      if (!isValidPrivateLanIp(cleanIp)) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_LAN_IP',
          error:
            "Adresse IP Wi-Fi invalide : seules les adresses du réseau local (192.168.x.x, 10.x.x.x, 172.16-31.x.x) sont autorisées.",
        });
        return;
      }

      const validPort = parseValidPrinterPort(printerPort);
      if (!validPort) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_PORT',
          error: 'Port TCP invalide (utilisez 9100 par défaut).',
        });
        return;
      }

      if (
        typeof escposBase64 !== 'string' ||
        escposBase64.trim().length === 0 ||
        escposBase64.length > 260_000
      ) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_PAYLOAD',
          error: 'Données ticket ESC/POS invalides ou trop volumineuses.',
        });
        return;
      }

      const buffer = Buffer.from(escposBase64, 'base64');
      const result = await sendEscposTcpBuffer({
        ip: cleanIp,
        port: validPort,
        buffer,
      });

      if (!result.ok) {
        res.status(502).json({
          ok: false,
          code: result.code || 'PRINTER_UNREACHABLE',
          error: result.error,
        });
        return;
      }

      res.json({ ok: true, printedDirect: true, ip: cleanIp, port: validPort });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Erreur lors de l'envoi vers l'imprimante Wi-Fi.";
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/bridge/download/:kind', (req, res) => {
    const kind = String(req.params.kind || '').toLowerCase();
    const projectId =
      typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    const databaseId =
      typeof req.query.databaseId === 'string' ? req.query.databaseId : undefined;
    const apiKey = typeof req.query.apiKey === 'string' ? req.query.apiKey : undefined;

    if (kind === 'mjs') {
      const cfg = resolveBridgeFirebaseConfig({ projectId, databaseId, apiKey });
      if (!cfg.projectId) {
        res.status(400).json({
          error: 'Configuration Firebase introuvable pour générer la passerelle.',
        });
        return;
      }
      const script = generateBridgeMjsScript(cfg);
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="passerelle-wifi-fermyland.mjs"'
      );
      res.send(script);
      return;
    }

    if (kind === 'bat') {
      res.setHeader('Content-Type', 'application/x-bat; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Lancer-Passerelle-FERMYLAND.bat"'
      );
      res.send(generateBridgeBatLauncher());
      return;
    }

    if (kind === 'command') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Lancer-Passerelle-FERMYLAND.command"'
      );
      res.send(generateBridgeCommandLauncher());
      return;
    }

    res.status(404).json({ error: 'Format de passerelle non supporté.' });
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // ==========================================================================
  // 4. VITE DEV MIDDLEWARE OR PRODUCTION STATIC ASSETS
  // ==========================================================================
  const distPath = path.join(__dirname, 'dist');
  const distIndexPath = path.join(distPath, 'index.html');
  const isDevServer =
    process.env.npm_lifecycle_event === 'dev' || process.env.NODE_ENV === 'development';
  const useStaticDist = !isDevServer && fs.existsSync(distIndexPath);

  if (!useStaticDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`POS & Billetweb Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

