import {
  createCleanWorkerProfile,
  DEMO_PAYMENT_IDS,
  DEMO_WORK_IDS,
  INITIAL_PAYMENT_RECORDS,
  INITIAL_WAGE_RECORDS,
  INITIAL_WORK_RECORDS,
} from '../data/mockData';
import {
  PaymentRecord,
  WageRecord,
  WorkerProfile,
  WorkRecord,
} from '../types/kaamSaathi';

const STORAGE_KEY = 'kaam_saathi_saved_state_v1';

export interface PersistedAppState {
  workRecords: WorkRecord[];
  wageRecords: WageRecord[];
  paymentRecords: PaymentRecord[];
  profile: WorkerProfile;
  lastUpdatedIso: string;
  pendingSync: boolean;
}

const TELUGU_MONTHS = [
  'జనవరి',
  'ఫిబ్రవరి',
  'మార్చి',
  'ఏప్రిల్',
  'మే',
  'జూన్',
  'జూలై',
  'ఆగస్టు',
  'సెప్టెంబర్',
  'అక్టోబర్',
  'నవంబర్',
  'డిసెంబర్',
];

export function formatTeluguDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'ఇప్పుడే';
  }

  const day = date.getDate();
  const month = TELUGU_MONTHS[date.getMonth()] ?? '';
  const year = date.getFullYear();

  const hours24 = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;

  let period = 'ఉదయం';
  if (hours24 >= 12 && hours24 < 16) {
    period = 'మధ్యాహ్నం';
  } else if (hours24 >= 16 && hours24 < 20) {
    period = 'సాయంత్రం';
  } else if (hours24 >= 20 || hours24 < 4) {
    period = 'రాత్రి';
  }

  return `${day} ${month} ${year}, ${period} ${hours12}:${minutes}`;
}

export function isLegacyDemoProfile(profile: Partial<WorkerProfile>): boolean {
  return (
    profile.name === 'రాజు యాదవ్' &&
    (profile.phoneDisplay === '9848012312' ||
      profile.phoneDisplay === '+91 98480 ••••12') &&
    profile.village === 'నందిగామ'
  );
}

export function mergeWorkRecords(
  local: WorkRecord[],
  incoming: WorkRecord[],
  workerId?: string
): WorkRecord[] {
  const byId = new Map<string, WorkRecord>();

  const acceptRecord = (record: WorkRecord | undefined): boolean => {
    if (!record?.id || DEMO_WORK_IDS.has(record.id)) {
      return false;
    }
    if (workerId && record.workerId && record.workerId !== workerId) {
      return false;
    }
    return true;
  };

  for (const record of local) {
    if (acceptRecord(record)) {
      byId.set(record.id, record);
    }
  }

  for (const record of incoming) {
    if (!acceptRecord(record)) continue;
    const existing = byId.get(record.id);
    if (!existing) {
      byId.set(record.id, record);
      continue;
    }

    const existingTime = existing.updatedAt ? Date.parse(existing.updatedAt) : 0;
    const incomingTime = record.updatedAt ? Date.parse(record.updatedAt) : 0;
    if (incomingTime > existingTime) {
      byId.set(record.id, record);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const dateCmp = b.isoDate.localeCompare(a.isoDate);
    if (dateCmp !== 0) return dateCmp;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export function mergeWageRecords(
  local: WageRecord[],
  incoming: WageRecord[],
  workerId?: string
): WageRecord[] {
  const byId = new Map<string, WageRecord>();

  const acceptRecord = (record: WageRecord | undefined): boolean => {
    if (!record?.id) {
      return false;
    }
    if (workerId && record.workerId && record.workerId !== workerId) {
      return false;
    }
    return true;
  };

  for (const record of local) {
    if (acceptRecord(record)) {
      byId.set(record.id, record);
    }
  }

  for (const record of incoming) {
    if (!acceptRecord(record)) continue;
    const existing = byId.get(record.id);
    if (!existing) {
      byId.set(record.id, record);
      continue;
    }

    const existingTime = existing.updatedAt ? Date.parse(existing.updatedAt) : 0;
    const incomingTime = record.updatedAt ? Date.parse(record.updatedAt) : 0;
    if (incomingTime > existingTime) {
      byId.set(record.id, record);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const dateCmp = (b.isoDate || '').localeCompare(a.isoDate || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export function mergePaymentRecords(
  local: PaymentRecord[],
  incoming: PaymentRecord[],
  workerId?: string
): PaymentRecord[] {
  const byId = new Map<string, PaymentRecord>();

  const acceptRecord = (record: PaymentRecord | undefined): boolean => {
    if (!record?.id || DEMO_PAYMENT_IDS.has(record.id)) {
      return false;
    }
    if (workerId && record.workerId && record.workerId !== workerId) {
      return false;
    }
    return true;
  };

  for (const record of local) {
    if (acceptRecord(record)) {
      byId.set(record.id, record);
    }
  }

  for (const record of incoming) {
    if (!acceptRecord(record)) continue;
    const existing = byId.get(record.id);
    if (!existing) {
      byId.set(record.id, record);
      continue;
    }

    const existingTime = existing.updatedAt ? Date.parse(existing.updatedAt) : 0;
    const incomingTime = record.updatedAt ? Date.parse(record.updatedAt) : 0;
    if (incomingTime > existingTime) {
      byId.set(record.id, record);
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const dateCmp = (b.isoDate || '').localeCompare(a.isoDate || '');
    if (dateCmp !== 0) return dateCmp;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export function loadSavedState(): PersistedAppState {
  const cleanProfile = createCleanWorkerProfile('worker-default');
  const fallback: PersistedAppState = {
    workRecords: INITIAL_WORK_RECORDS,
    wageRecords: INITIAL_WAGE_RECORDS,
    paymentRecords: INITIAL_PAYMENT_RECORDS,
    profile: cleanProfile,
    lastUpdatedIso: new Date().toISOString(),
    pendingSync: false,
  };

  if (typeof window === 'undefined') {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;

    let profile: WorkerProfile = cleanProfile;
    if (
      parsed.profile &&
      typeof parsed.profile === 'object' &&
      !isLegacyDemoProfile(parsed.profile)
    ) {
      profile = {
        ...cleanProfile,
        ...parsed.profile,
        workerId: parsed.profile.workerId || cleanProfile.workerId,
      };
    }

    const workRecords = Array.isArray(parsed.workRecords)
      ? mergeWorkRecords(parsed.workRecords, [], profile.workerId)
      : INITIAL_WORK_RECORDS;
    const wageRecords = Array.isArray(parsed.wageRecords)
      ? mergeWageRecords(parsed.wageRecords, [], profile.workerId)
      : INITIAL_WAGE_RECORDS;
    const paymentRecords = Array.isArray(parsed.paymentRecords)
      ? mergePaymentRecords(parsed.paymentRecords, [], profile.workerId)
      : INITIAL_PAYMENT_RECORDS;
    const lastUpdatedIso =
      typeof parsed.lastUpdatedIso === 'string' && parsed.lastUpdatedIso
        ? parsed.lastUpdatedIso
        : fallback.lastUpdatedIso;
    const pendingSync = Boolean(parsed.pendingSync);

    return {
      workRecords,
      wageRecords,
      paymentRecords,
      profile,
      lastUpdatedIso,
      pendingSync,
    };
  } catch {
    return fallback;
  }
}

export function persistSavedState(state: PersistedAppState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota or privacy-mode errors
  }
}

export function clearSavedState(): PersistedAppState {
  const cleanState: PersistedAppState = {
    workRecords: INITIAL_WORK_RECORDS,
    wageRecords: INITIAL_WAGE_RECORDS,
    paymentRecords: INITIAL_PAYMENT_RECORDS,
    profile: createCleanWorkerProfile(`worker-${Date.now()}`),
    lastUpdatedIso: new Date().toISOString(),
    pendingSync: false,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanState));
    } catch {
      // Gracefully ignore storage quota or privacy-mode errors
    }
  }
  return cleanState;
}
