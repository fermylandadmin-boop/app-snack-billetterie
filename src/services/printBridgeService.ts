import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  CompletedOrder,
  PrintBridgeStatus,
  PrinterDeviceConfig,
  PrinterTarget,
  PrintJob,
  TicketCustomizationConfig,
} from '../types';
import {
  encodeOrderForPrinterTarget,
  encodeTestPageEscpos,
} from '../utils/escposEncoder';
import { triggerPrintContent } from '../utils/printUtils';
import { isFirebaseSyncTestMode, sanitizeFirestoreDocId } from './firebaseSync';

export interface DispatchPrintResult {
  ok: boolean;
  mode: 'direct_tcp' | 'local_bridge' | 'cloud_bridge' | 'browser' | 'test_simulated';
  message: string;
  jobId?: string;
}

export function isValidPrivateLanIp(rawIp?: string): boolean {
  if (!rawIp || typeof rawIp !== 'string') return false;
  const trimmed = rawIp.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;

  const [a, b] = nums;
  if (a === 192 && b === 168) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (trimmed === '127.0.0.1') return true;
  return false;
}

function isRunningOnLocalNetworkHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h.endsWith('.local') ||
    /^192\.168\./.test(h) ||
    /^10\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

async function tryDirectServerTcpPrint(payload: {
  printerIp: string;
  printerPort: number;
  escposBase64: string;
}): Promise<{ ok: boolean; error?: string; code?: string }> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2200);
    const resp = await fetch('/api/print/escpos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    const data = (await resp.json()) as { ok?: boolean; error?: string; code?: string };
    return { ok: Boolean(resp.ok && data.ok), error: data.error, code: data.code };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Direct TCP unreachable',
    };
  }
}

async function tryLoopbackBridgePrint(payload: {
  printerIp: string;
  printerPort: number;
  escposBase64: string;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  // Loopback HTTP from HTTPS can be blocked by Safari iOS; only attempt on localhost/HTTP or Chromium loopback
  const isLocal = isRunningOnLocalNetworkHost() || window.location.protocol === 'http:';
  if (!isLocal) return false;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 750);
    const resp = await fetch('http://127.0.0.1:3131/print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!resp.ok) return false;
    const data = (await resp.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export async function enqueuePrintJobInFirestore(job: PrintJob): Promise<void> {
  if (isFirebaseSyncTestMode()) return;
  const safeId = sanitizeFirestoreDocId(job.id, 'pjob');
  await setDoc(doc(db, 'print_jobs', safeId), { ...job, id: safeId });
}

export async function deletePrintJobFromFirestore(jobId: string): Promise<void> {
  if (isFirebaseSyncTestMode()) return;
  const safeId = sanitizeFirestoreDocId(jobId, 'pjob');
  await deleteDoc(doc(db, 'print_jobs', safeId));
}

export async function clearFinishedPrintJobs(jobs: PrintJob[]): Promise<void> {
  if (isFirebaseSyncTestMode() || jobs.length === 0) return;
  const finished = jobs.filter((j) => j.status === 'printed' || j.status === 'error');
  if (finished.length === 0) return;
  const batch = writeBatch(db);
  for (const job of finished.slice(0, 200)) {
    const safeId = sanitizeFirestoreDocId(job.id, 'pjob');
    batch.delete(doc(db, 'print_jobs', safeId));
  }
  await batch.commit();
}

export function subscribeToPrintJobs(
  onData: (jobs: PrintJob[]) => void,
  onError?: (err: unknown) => void
): () => void {
  try {
    const q = query(collection(db, 'print_jobs'), orderBy('createdAt', 'desc'), limit(25));
    return onSnapshot(
      q,
      (snap) => {
        const list: PrintJob[] = [];
        snap.forEach((d) => list.push(d.data() as PrintJob));
        onData(list);
      },
      (err) => onError?.(err)
    );
  } catch (err) {
    onError?.(err);
    return () => {};
  }
}

export function subscribeToPrintBridges(
  onData: (bridges: PrintBridgeStatus[]) => void,
  onError?: (err: unknown) => void
): () => void {
  try {
    return onSnapshot(
      collection(db, 'print_bridges'),
      (snap) => {
        const list: PrintBridgeStatus[] = [];
        snap.forEach((d) => list.push(d.data() as PrintBridgeStatus));
        list.sort(
          (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
        );
        onData(list);
      },
      (err) => onError?.(err)
    );
  } catch (err) {
    onError?.(err);
    return () => {};
  }
}

export function isBridgeOnline(bridges: PrintBridgeStatus[]): boolean {
  const now = Date.now();
  return bridges.some(
    (b) =>
      b.status === 'online' &&
      now - new Date(b.lastSeenAt).getTime() < 35_000
  );
}

/**
 * Unified silent Wi-Fi & browser print dispatcher.
 * When printer `type === 'network'` and a valid local IP is configured, sends raw ESC/POS bytes
 * through the Wi-Fi Passerelle without opening any browser print dialog.
 */
export async function dispatchPrintForTarget(params: {
  target: PrinterTarget;
  printers: PrinterDeviceConfig[];
  ticketConfig: TicketCustomizationConfig;
  order?: CompletedOrder;
  htmlContent?: string;
  title?: string;
  isTestPrint?: boolean;
}): Promise<DispatchPrintResult> {
  const { target, printers, ticketConfig, order, htmlContent, title, isTestPrint } = params;
  const printer = printers.find((p) => p.id === target);

  if (printer && printer.type === 'network') {
    const ip = (printer.ipAddress || '').trim();
    const port = printer.port && printer.port >= 1 && printer.port <= 65535 ? printer.port : 9100;

    if (!isValidPrivateLanIp(ip)) {
      return {
        ok: false,
        mode: 'cloud_bridge',
        message: `Adresse IP Wi-Fi invalide ou manquante pour « ${printer.name} » (ex: 192.168.1.50).`,
      };
    }

    if (isFirebaseSyncTestMode() && !isTestPrint) {
      return {
        ok: true,
        mode: 'test_simulated',
        message: `Impression Wi-Fi simulée vers ${printer.name} (${ip}) en Mode Test.`,
      };
    }

    const escposBase64 = isTestPrint
      ? encodeTestPageEscpos(printer, ticketConfig)
      : order
      ? encodeOrderForPrinterTarget(target, order, ticketConfig, printer)
      : encodeTestPageEscpos(printer, ticketConfig);

    // 1. If app is accessed locally on the park LAN, print straight via Express TCP socket
    if (isRunningOnLocalNetworkHost()) {
      const directRes = await tryDirectServerTcpPrint({
        printerIp: ip,
        printerPort: port,
        escposBase64,
      });
      if (directRes.ok) {
        return {
          ok: true,
          mode: 'direct_tcp',
          message: `Ticket imprimé directement en Wi-Fi sur ${printer.name} (${ip}).`,
        };
      }
      const loopbackOk = await tryLoopbackBridgePrint({
        printerIp: ip,
        printerPort: port,
        escposBase64,
      });
      if (loopbackOk) {
        return {
          ok: true,
          mode: 'local_bridge',
          message: `Ticket imprimé via la passerelle locale sur ${printer.name} (${ip}).`,
        };
      }
    }

    // 2. Otherwise (tablets / Render Cloud), push ESC/POS job to Firestore Passerelle queue
    const jobId = `pj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const job: PrintJob = {
      id: jobId,
      target: isTestPrint ? 'test' : target,
      printerName: printer.name,
      printerIp: ip,
      printerPort: port,
      paperWidth: printer.paperWidth || '80mm',
      escposBase64,
      ...(order ? { orderNumber: order.orderNumber, orderId: order.id } : {}),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    await enqueuePrintJobInFirestore(job);

    return {
      ok: true,
      mode: 'cloud_bridge',
      jobId,
      message: `Envoyé sans boîte de dialogue vers ${printer.name} (${ip}) via la Passerelle Wi-Fi.`,
    };
  }

  // Standard browser / AirPrint mode
  if (htmlContent) {
    triggerPrintContent(htmlContent, title || 'Ticket');
  }
  return {
    ok: true,
    mode: 'browser',
    message: 'Boîte de dialogue d’impression ouverte.',
  };
}
