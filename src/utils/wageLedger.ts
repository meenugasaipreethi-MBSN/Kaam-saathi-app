import {
  PaymentRecord,
  PaymentType,
  WageQuestionKind,
  WageRecord,
  WorkRecord,
} from '../types/kaamSaathi';
import { formatRupees, formatRupeesSpoken } from './speechGuidance';

export interface EmployerBalance {
  employerKey: string;
  employerName: string;
  totalWages: number;
  totalPaid: number;
  advancePaid: number;
  remainingBalance: number;
  overpaidCredit: number;
}

export interface LedgerSummary {
  totalEarned: number;
  totalReceived: number;
  totalPending: number;
  employerBalances: EmployerBalance[];
}

export function normalizeEmployerName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*(గారు|గారి|దగ్గర|నుండి)$/u, '')
    .trim()
    .toLowerCase();
}

export function cleanEmployerDisplayName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*(గారు|గారి|దగ్గర|నుండి)$/u, '')
    .trim();
}

export function getPaymentTypeLabelTelugu(type?: PaymentType): string {
  switch (type) {
    case 'advance':
      return 'అడ్వాన్స్';
    case 'full':
      return 'పూర్తి చెల్లింపు';
    case 'partial':
    default:
      return 'పాక్షిక చెల్లింపు';
  }
}

export function formatWorkSummaryTelugu(work: WorkRecord): string {
  const parts = [
    work.dateLabel,
    work.village || '',
    work.workType || 'కూలి పని',
    work.wageAmount > 0 ? formatRupees(work.wageAmount) : '',
  ].filter(Boolean);
  return parts.join(' · ');
}

export function findRelatedWorkRecord(
  workRecords: WorkRecord[],
  employerName: string,
  isoDate?: string
): WorkRecord | undefined {
  const key = normalizeEmployerName(employerName);
  if (!key) return undefined;

  const employerMatches = workRecords.filter(
    (w) => normalizeEmployerName(w.employerName) === key
  );
  if (employerMatches.length === 0) return undefined;

  if (isoDate) {
    const exactDate = employerMatches.find((w) => w.isoDate === isoDate);
    if (exactDate) return exactDate;
  }

  return employerMatches[0];
}

export function hasDuplicatePayment(
  paymentRecords: PaymentRecord[],
  candidate: {
    employerName: string;
    isoDate: string;
    amount: number;
    paymentType: PaymentType;
  },
  excludeId?: string
): boolean {
  const key = normalizeEmployerName(candidate.employerName);
  return paymentRecords.some(
    (p) =>
      p.id !== excludeId &&
      normalizeEmployerName(p.employerName) === key &&
      p.isoDate === candidate.isoDate &&
      p.amount === candidate.amount &&
      (p.paymentType || 'partial') === candidate.paymentType
  );
}

export function hasDuplicateWage(
  workRecords: WorkRecord[],
  wageRecords: WageRecord[],
  candidate: {
    employerName: string;
    isoDate: string;
    amount: number;
    linkedWorkRecordId?: string;
  },
  excludeWageId?: string
): boolean {
  const key = normalizeEmployerName(candidate.employerName);
  const matchingWork = workRecords.some(
    (w) =>
      normalizeEmployerName(w.employerName) === key &&
      w.wageAmount === candidate.amount &&
      (!candidate.isoDate || w.isoDate === candidate.isoDate || w.id === candidate.linkedWorkRecordId)
  );
  if (matchingWork) return true;

  return wageRecords.some(
    (wg) =>
      wg.id !== excludeWageId &&
      normalizeEmployerName(wg.employerName) === key &&
      wg.amount === candidate.amount &&
      (!candidate.isoDate || wg.isoDate === candidate.isoDate)
  );
}

export function computeLedgerSummary(
  workRecords: WorkRecord[],
  wageRecords: WageRecord[],
  paymentRecords: PaymentRecord[]
): LedgerSummary {
  const seenWorkIds = new Set<string>();
  const seenWageIds = new Set<string>();
  const seenPaymentIds = new Set<string>();

  const employerMap = new Map<string, EmployerBalance>();

  const getOrCreateEmployer = (rawName: string): EmployerBalance => {
    const cleanName = cleanEmployerDisplayName(rawName) || 'పేరు లేని యజమాని';
    const key = normalizeEmployerName(cleanName) || cleanName;
    const existing = employerMap.get(key);
    if (existing) return existing;
    const entry: EmployerBalance = {
      employerKey: key,
      employerName: cleanName,
      totalWages: 0,
      totalPaid: 0,
      advancePaid: 0,
      remainingBalance: 0,
      overpaidCredit: 0,
    };
    employerMap.set(key, entry);
    return entry;
  };

  let totalEarned = 0;
  let totalReceived = 0;

  for (const work of workRecords) {
    if (!work?.id || seenWorkIds.has(work.id)) continue;
    seenWorkIds.add(work.id);
    const wage = Number.isFinite(work.wageAmount) && work.wageAmount > 0 ? work.wageAmount : 0;
    const emp = getOrCreateEmployer(work.employerName);
    emp.totalWages += wage;
    totalEarned += wage;
  }

  for (const wageEntry of wageRecords) {
    if (!wageEntry?.id || seenWageIds.has(wageEntry.id)) continue;
    seenWageIds.add(wageEntry.id);
    const amt = Number.isFinite(wageEntry.amount) && wageEntry.amount > 0 ? wageEntry.amount : 0;
    const emp = getOrCreateEmployer(wageEntry.employerName);
    emp.totalWages += amt;
    totalEarned += amt;
  }

  for (const payment of paymentRecords) {
    if (!payment?.id || seenPaymentIds.has(payment.id)) continue;
    seenPaymentIds.add(payment.id);
    const amt = Number.isFinite(payment.amount) && payment.amount > 0 ? payment.amount : 0;
    const emp = getOrCreateEmployer(payment.employerName);
    emp.totalPaid += amt;
    if (payment.paymentType === 'advance') {
      emp.advancePaid += amt;
    }
    totalReceived += amt;
  }

  const employerBalances = Array.from(employerMap.values()).map((entry) => ({
    ...entry,
    remainingBalance: Math.max(0, entry.totalWages - entry.totalPaid),
    overpaidCredit: Math.max(0, entry.totalPaid - entry.totalWages),
  }));

  const totalPending = Math.max(0, totalEarned - totalReceived);

  return {
    totalEarned,
    totalReceived,
    totalPending,
    employerBalances,
  };
}

export function answerFinancialVoiceQuestion(params: {
  questionKind: WageQuestionKind;
  targetEmployerName?: string;
  todayIso: string;
  workRecords: WorkRecord[];
  wageRecords: WageRecord[];
  paymentRecords: PaymentRecord[];
}): string {
  const {
    questionKind,
    targetEmployerName,
    todayIso,
    workRecords,
    wageRecords,
    paymentRecords,
  } = params;

  const ledger = computeLedgerSummary(workRecords, wageRecords, paymentRecords);
  const hasAnyFinancialRecords =
    workRecords.length > 0 || wageRecords.length > 0 || paymentRecords.length > 0;

  if (questionKind === 'employer_balance') {
    const cleanTarget = cleanEmployerDisplayName(targetEmployerName || '');
    if (!cleanTarget) {
      return 'ఏ యజమాని గురించి అడుగుతున్నారో పేరు స్పష్టంగా చెప్పండి.';
    }

    const key = normalizeEmployerName(cleanTarget);
    const match = ledger.employerBalances.find(
      (emp) =>
        emp.employerKey === key ||
        emp.employerKey.includes(key) ||
        key.includes(emp.employerKey)
    );

    if (!match) {
      return `${cleanTarget} గారి దగ్గర ఇంకా పని లేదా కూలి వివరాలు నమోదు కాలేదు.`;
    }

    if (match.remainingBalance > 0) {
      return `${match.employerName} గారి దగ్గర మొత్తం కూలి ${formatRupeesSpoken(match.totalWages)}. అందులో మీరు ${formatRupeesSpoken(match.totalPaid)} అందుకున్నారు. ఇంకా ${formatRupeesSpoken(match.remainingBalance)} ఇవ్వాలి.`;
    }

    if (match.overpaidCredit > 0) {
      return `${match.employerName} గారి దగ్గర మీరు ముందుగా ${formatRupeesSpoken(match.overpaidCredit)} అడ్వాన్స్‌గా అందుకున్నారు. ఇంకా రావాల్సిన బాకీ ఏమీ లేదు.`;
    }

    return `${match.employerName} గారి దగ్గర మొత్తం కూలి ${formatRupeesSpoken(match.totalWages)} పూర్తిగా అందింది. ఇంకా బాకీ ఏమీ లేదు.`;
  }

  if (questionKind === 'monthly_earned') {
    const currentMonthPrefix = todayIso.slice(0, 7);
    const monthWorkSum = workRecords
      .filter((w) => w.isoDate?.startsWith(currentMonthPrefix))
      .reduce((sum, w) => sum + (w.wageAmount > 0 ? w.wageAmount : 0), 0);
    const monthWageSum = wageRecords
      .filter((wg) => wg.isoDate?.startsWith(currentMonthPrefix))
      .reduce((sum, wg) => sum + (wg.amount > 0 ? wg.amount : 0), 0);
    const monthTotal = monthWorkSum + monthWageSum;

    if (!hasAnyFinancialRecords || (monthTotal === 0 && ledger.totalEarned === 0)) {
      return 'ఈ నెల ఇంకా పని లేదా కూలి వివరాలు నమోదు కాలేదు.';
    }

    if (monthTotal === 0 && ledger.totalEarned > 0) {
      return `ఈ నెలలో ఇంకా సంపాదన నమోదు కాలేదు. మీ మొత్తం నమోదైన సంపాదన ${formatRupeesSpoken(ledger.totalEarned)}.`;
    }

    return `ఈ నెల మీరు ఇప్పటివరకు మొత్తం ${formatRupeesSpoken(monthTotal)} సంపాదించారు.`;
  }

  if (questionKind === 'today_received') {
    const todayPayments = paymentRecords.filter((p) => p.isoDate === todayIso);
    const todaySum = todayPayments.reduce(
      (sum, p) => sum + (p.amount > 0 ? p.amount : 0),
      0
    );

    if (todaySum === 0) {
      return 'ఈరోజు ఇంకా డబ్బు అందుకున్న వివరాలు నమోదు కాలేదు.';
    }

    const uniqueEmployers = Array.from(
      new Set(todayPayments.map((p) => cleanEmployerDisplayName(p.employerName)))
    ).filter(Boolean);

    if (uniqueEmployers.length === 1) {
      return `ఈరోజు ${uniqueEmployers[0]} గారి నుండి మీకు ${formatRupeesSpoken(todaySum)} వచ్చింది.`;
    }

    return `ఈరోజు మీకు మొత్తం ${formatRupeesSpoken(todaySum)} వచ్చింది.`;
  }

  if (questionKind === 'all_pending_employers') {
    if (!hasAnyFinancialRecords) {
      return 'ఇంకా పని లేదా కూలి వివరాలు నమోదు కాలేదు.';
    }

    const pendingList = ledger.employerBalances.filter(
      (emp) => emp.remainingBalance > 0
    );

    if (pendingList.length === 0) {
      return 'ప్రస్తుతానికి ఎవరి దగ్గరా డబ్బులు రావాల్సినవి లేవు. అన్ని లెక్కలు పూర్తయ్యాయి.';
    }

    const parts = pendingList.map(
      (emp) =>
        `${emp.employerName} దగ్గర ${formatRupeesSpoken(emp.remainingBalance)}`
    );

    return `${parts.join(', ')} రావాలి. మొత్తం ఇంకా ${formatRupeesSpoken(ledger.totalPending)} రావాల్సి ఉంది.`;
  }

  // 'pending_balance'
  if (!hasAnyFinancialRecords) {
    return 'ఇంకా పని లేదా చెల్లింపుల వివరాలు నమోదు కాలేదు.';
  }

  return `మీరు ఇప్పటివరకు ${formatRupeesSpoken(ledger.totalReceived)} అందుకున్నారు. మీకు ఇంకా ${formatRupeesSpoken(ledger.totalPending)} రావాలి.`;
}
