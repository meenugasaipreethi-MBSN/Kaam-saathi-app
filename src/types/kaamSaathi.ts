export type ScreenId = 'home' | 'work' | 'wages' | 'payments' | 'profile';

export type PaymentType = 'advance' | 'partial' | 'full';

export interface WorkRecord {
  id: string;
  workerId?: string;
  dateLabel: string;
  isoDate: string;
  employerName: string;
  village: string;
  mandal: string;
  district?: string;
  workType: string;
  wageAmount: number;
  workingDays?: number;
  updatedAt?: string;
}

export interface WageRecord {
  id: string;
  workerId?: string;
  dateLabel: string;
  isoDate: string;
  employerName: string;
  workType?: string;
  amount: number;
  linkedWorkRecordId?: string;
  linkedWorkSummary?: string;
  previousAmount?: number;
  updatedAt?: string;
}

export interface PaymentRecord {
  id: string;
  workerId?: string;
  dateLabel: string;
  isoDate: string;
  employerName: string;
  amount: number;
  paymentType?: PaymentType;
  linkedWorkRecordId?: string;
  linkedWorkSummary?: string;
  previousAmount?: number;
  updatedAt?: string;
}

export interface WorkerProfile {
  workerId: string;
  name: string;
  phoneDisplay: string;
  village: string;
  mandal: string;
  district: string;
  primaryWork: string;
  languageLabel: string;
  voiceGuidanceEnabled: boolean;
}

export type VoiceActionType =
  | 'work'
  | 'wage'
  | 'payment'
  | 'question'
  | 'unclear'
  | 'profile';

export type WageQuestionKind =
  | 'monthly_earned'
  | 'pending_balance'
  | 'employer_balance'
  | 'today_received'
  | 'all_pending_employers';

export interface VoiceDraftWork {
  dateLabel: string;
  isoDate: string;
  employerName: string;
  village: string;
  mandal: string;
  district?: string;
  workType: string;
  wageAmount: number;
  workingDays?: number;
}

export interface VoiceDraftWage {
  dateLabel: string;
  isoDate: string;
  employerName: string;
  workType?: string;
  amount: number;
  linkedWorkRecordId?: string;
  linkedWorkSummary?: string;
}

export interface VoiceDraftPayment {
  dateLabel: string;
  isoDate: string;
  employerName: string;
  amount: number;
  paymentType: PaymentType;
  linkedWorkRecordId?: string;
  linkedWorkSummary?: string;
}

export interface VoiceDraftProfile {
  village: string;
  mandal: string;
  primaryWork: string;
}

export interface VoiceWorkParseResult {
  status: 'complete' | 'incomplete' | 'unclear' | 'question' | 'confirmation';
  intent?: 'work_record' | 'wage_record' | 'payment_record' | 'question' | 'unclear';
  transcript: string;
  confirmationIntent?: 'confirm' | 'reject' | 'cancel' | 'unknown';
  questionKind?: WageQuestionKind;
  targetEmployerName?: string;
  draft?: Partial<VoiceDraftWork>;
  wageDraft?: Partial<VoiceDraftWage>;
  paymentDraft?: Partial<VoiceDraftPayment>;
  missingFields?: string[];
  clarificationPromptTelugu?: string;
}

export interface SimulatedVoiceScenario {
  id: string;
  type: VoiceActionType;
  styleNote?: string;
  spokenTranscript: string;
  assistantReply: string;
  questionKind?: WageQuestionKind;
  targetEmployerName?: string;
  targetScreen?: ScreenId;
  workDraft?: VoiceDraftWork;
  paymentDraft?: VoiceDraftPayment;
  profileDraft?: VoiceDraftProfile;
}
