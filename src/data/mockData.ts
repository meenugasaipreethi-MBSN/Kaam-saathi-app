import {
  PaymentRecord,
  SimulatedVoiceScenario,
  WageRecord,
  WorkerProfile,
  WorkRecord,
} from '../types/kaamSaathi';

export const DEMO_WORK_IDS = new Set([
  'work-1',
  'work-2',
  'work-3',
  'work-4',
  'work-5',
]);

export const DEMO_PAYMENT_IDS = new Set(['pay-1', 'pay-2', 'pay-3']);

export function createCleanWorkerProfile(
  workerId: string = `worker-${Date.now()}`
): WorkerProfile {
  return {
    workerId,
    name: '',
    phoneDisplay: '',
    village: '',
    mandal: '',
    district: '',
    primaryWork: '',
    languageLabel: 'తెలుగు (మాత్రమే)',
    voiceGuidanceEnabled: true,
  };
}

export const INITIAL_WORKER_PROFILE: WorkerProfile =
  createCleanWorkerProfile('worker-default');

export const INITIAL_WORK_RECORDS: WorkRecord[] = [];

export const INITIAL_WAGE_RECORDS: WageRecord[] = [];

export const INITIAL_PAYMENT_RECORDS: PaymentRecord[] = [];

export const SIMULATED_VOICE_SCENARIOS: SimulatedVoiceScenario[] = [
  {
    id: 'voice-ask-monthly-earned',
    type: 'question',
    questionKind: 'monthly_earned',
    styleNote: 'ఈ నెల సంపాదన',
    spokenTranscript: 'ఈ నెల నేను ఎంత సంపాదించాను?',
    assistantReply: '',
  },
  {
    id: 'voice-ask-today-received',
    type: 'question',
    questionKind: 'today_received',
    styleNote: 'ఈరోజు వచ్చిన డబ్బు',
    spokenTranscript: 'ఈరోజు నాకు ఎంత డబ్బు వచ్చింది?',
    assistantReply: '',
  },
  {
    id: 'voice-ask-all-pending',
    type: 'question',
    questionKind: 'all_pending_employers',
    styleNote: 'బాకీ ఉన్న యజమానులు',
    spokenTranscript: 'ఎవరెవరి దగ్గర నాకు డబ్బులు రావాలి?',
    assistantReply: '',
  },
  {
    id: 'voice-ask-pending-balance',
    type: 'question',
    questionKind: 'pending_balance',
    styleNote: 'మొత్తం రావాల్సిన డబ్బు',
    spokenTranscript: 'నాకు ఇంకా ఎంత డబ్బు రావాలి?',
    assistantReply: '',
  },
];
