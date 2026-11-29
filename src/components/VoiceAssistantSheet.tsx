import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mic,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { SIMULATED_VOICE_SCENARIOS } from '../data/mockData';
import {
  PaymentRecord,
  ScreenId,
  SimulatedVoiceScenario,
  VoiceDraftPayment,
  VoiceDraftProfile,
  VoiceDraftWage,
  VoiceDraftWork,
  VoiceWorkParseResult,
  WageRecord,
  WorkRecord,
} from '../types/kaamSaathi';
import {
  formatRupees,
  formatRupeesSpoken,
  stopSpeaking,
  unlockMobileAudio,
} from '../utils/speechGuidance';
import {
  answerFinancialVoiceQuestion,
  cleanEmployerDisplayName,
  findRelatedWorkRecord,
  formatWorkSummaryTelugu,
  getPaymentTypeLabelTelugu,
  hasDuplicatePayment,
  hasDuplicateWage,
} from '../utils/wageLedger';

export type VoiceSheetMode =
  | 'general'
  | 'add_work'
  | 'correct_work'
  | 'add_wage'
  | 'correct_wage'
  | 'add_payment'
  | 'correct_payment'
  | 'update_profile';

interface VoiceAssistantSheetProps {
  isOpen: boolean;
  mode: VoiceSheetMode;
  targetWorkRecord: WorkRecord | null;
  targetWageRecord: WageRecord | null;
  targetPaymentRecord: PaymentRecord | null;
  workRecords: WorkRecord[];
  wageRecords: WageRecord[];
  paymentRecords: PaymentRecord[];
  onClose: () => void;
  onSpeak: (text: string) => void;
  onConfirmWork: (draft: VoiceDraftWork, replaceId?: string) => void;
  onConfirmWage: (draft: VoiceDraftWage, replaceId?: string) => void;
  onConfirmPayment: (draft: VoiceDraftPayment, replaceId?: string) => void;
  onConfirmProfile: (draft: VoiceDraftProfile) => void;
  onNavigateScreen: (screen: ScreenId) => void;
}

type SheetStep =
  | 'ready'
  | 'recording'
  | 'processing'
  | 'confirm'
  | 'answer'
  | 'saved';

type SavedKind = 'work' | 'wage' | 'payment';

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal?: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex?: number;
  results: {
    length: number;
    [index: number]: BrowserSpeechRecognitionResult;
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous?: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const UNCLEAR_TELUGU_PROMPTS = [
  'మీ మాట నాకు పూర్తిగా అందలేదు. మీ సహజమైన గొంతుతో మళ్ళీ ఒక్కసారి చెప్పండి.',
  'పని చేసిన రోజు, యజమాని పేరు, లేదా డబ్బు మొత్తం — ఏ వివరం నమోదు చేయాలో మైక్ నొక్కి చెప్పండి.',
  'చుట్టుపక్కల శబ్దం ఉంటే కొంచెం తగ్గించి స్పష్టంగా చెప్పండి, నేను వింటున్నాను.',
];

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildWorkConfirmationSpeech(
  draft: VoiceDraftWork,
  isCorrection: boolean
): string {
  const datePhrase =
    draft.dateLabel === 'ఈరోజు తేదీ'
      ? 'ఈరోజు'
      : `${draft.dateLabel} నాడు`;

  const locationParts = [
    draft.village,
    draft.mandal ? `${draft.mandal} మండలం` : '',
    draft.district ? `${draft.district} జిల్లా` : '',
  ].filter(Boolean);

  const locationPhrase =
    locationParts.length > 0 ? `${locationParts.join(', ')}లో ` : '';

  const daysPhrase =
    draft.workingDays && draft.workingDays > 1
      ? `${draft.workingDays} రోజులు `
      : '';

  const workPhrase = draft.workType || 'పని';
  const actionVerb = isCorrection
    ? 'ఈ మార్చిన వివరాలు నమోదు చేయనా?'
    : 'ఈ వివరాలు నమోదు చేయనా?';

  return `మీరు ${datePhrase} ${draft.employerName} గారి దగ్గర ${locationPhrase}${daysPhrase}${workPhrase} చేశారు. మీ కూలి ${formatRupeesSpoken(draft.wageAmount)}. ${actionVerb}`;
}

function buildWageConfirmationSpeech(
  draft: VoiceDraftWage,
  isCorrection: boolean,
  hasDuplicate: boolean
): string {
  const datePhrase = draft.dateLabel
    ? draft.dateLabel === 'ఈరోజు తేదీ'
      ? 'ఈరోజు '
      : `${draft.dateLabel} నాడు `
    : '';
  const workPhrase = draft.workType ? `${draft.workType} ` : '';
  const linkedNote = draft.linkedWorkSummary
    ? ' సంబంధిత పని వివరాలతో జత చేశాము.'
    : '';
  const dupNote = hasDuplicate
    ? ' గమనించండి, ఇదే విధమైన కూలి వివరాలు ఇప్పటికే ఉన్నాయి.'
    : '';
  const actionVerb = isCorrection
    ? 'ఈ మార్చిన కూలి వివరాలు నమోదు చేయనా?'
    : 'ఈ కూలి వివరాలు నమోదు చేయనా?';

  return `${datePhrase}${draft.employerName} గారి దగ్గర చేసిన ${workPhrase}పనికి ${formatRupeesSpoken(draft.amount)} కూలి రావాలి అని గుర్తించాము.${linkedNote}${dupNote} ${actionVerb}`;
}

function buildPaymentConfirmationSpeech(
  draft: VoiceDraftPayment,
  isCorrection: boolean,
  hasDuplicate: boolean
): string {
  const datePhrase = draft.dateLabel
    ? draft.dateLabel === 'ఈరోజు తేదీ'
      ? 'ఈరోజు '
      : `${draft.dateLabel} నాడు `
    : '';
  const typePhrase =
    draft.paymentType === 'advance'
      ? 'అడ్వాన్స్‌గా'
      : draft.paymentType === 'full'
        ? 'పూర్తి చెల్లింపుగా'
        : 'పాక్షిక చెల్లింపుగా';
  const dupNote = hasDuplicate
    ? ' గమనించండి, ఇదే చెల్లింపు వివరాలు ఇప్పటికే నమోదై ఉన్నాయి.'
    : '';
  const actionVerb = isCorrection
    ? 'ఈ మార్చిన చెల్లింపు వివరాలు నమోదు చేయనా?'
    : 'ఈ చెల్లింపు వివరాలు నమోదు చేయనా?';

  return `${datePhrase}${draft.employerName} గారి నుండి ${formatRupeesSpoken(draft.amount)} ${typePhrase} అందుకున్నట్లు గుర్తించాము.${dupNote} ${actionVerb}`;
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Audio read error'));
    reader.readAsDataURL(blob);
  });
}

export function VoiceAssistantSheet({
  isOpen,
  mode,
  targetWorkRecord,
  targetWageRecord,
  targetPaymentRecord,
  workRecords,
  wageRecords,
  paymentRecords,
  onClose,
  onSpeak,
  onConfirmWork,
  onConfirmWage,
  onConfirmPayment,
  onNavigateScreen,
}: VoiceAssistantSheetProps) {
  const [step, setStep] = useState<SheetStep>('ready');
  const [recordingPurpose, setRecordingPurpose] = useState<'record' | 'confirm'>(
    'record'
  );
  const [assistantReplyText, setAssistantReplyText] = useState<string>('');
  const [heardTranscript, setHeardTranscript] = useState<string>('');
  const [pendingWorkDraft, setPendingWorkDraft] =
    useState<VoiceDraftWork | null>(null);
  const [pendingWageDraft, setPendingWageDraft] =
    useState<VoiceDraftWage | null>(null);
  const [pendingPaymentDraft, setPendingPaymentDraft] =
    useState<VoiceDraftPayment | null>(null);
  const [duplicateWarningText, setDuplicateWarningText] = useState<string>('');
  const [savedKind, setSavedKind] = useState<SavedKind>('work');
  const [selectedQuestionScenario, setSelectedQuestionScenario] =
    useState<SimulatedVoiceScenario | null>(null);
  const [lastQuestionText, setLastQuestionText] = useState<string>('');
  const [isWarningNotice, setIsWarningNotice] = useState<boolean>(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [liveTranscriptPreview, setLiveTranscriptPreview] = useState<string>('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStartTimeRef = useRef<number>(0);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const speechTranscriptAccRef = useRef<string>('');
  const speechFinalizedRef = useRef<boolean>(false);
  const trailingStopTimerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const recordingPurposeRef = useRef<'record' | 'confirm'>('record');
  const isStartingCaptureRef = useRef<boolean>(false);
  const partialIncompleteRecordRef = useRef<Record<string, unknown> | null>(
    null
  );
  const unclearAttemptCountRef = useRef<number>(0);
  const lastDisplayedReplyRef = useRef<string>('');

  const cleanupRecordingResources = useCallback(() => {
    if (trailingStopTimerRef.current !== null) {
      window.clearTimeout(trailingStopTimerRef.current);
      trailingStopTimerRef.current = null;
    }
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        void audioContextRef.current.close();
      } catch {
        // Ignore AudioContext close errors
      }
      audioContextRef.current = null;
    }
    setAudioLevel(0);
    setLiveTranscriptPreview('');
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.ondataavailable = null;
          mediaRecorderRef.current.onstop = null;
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore recorder cleanup errors
      }
      mediaRecorderRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onresult = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.onend = null;
        speechRecRef.current.abort();
      } catch {
        // Ignore speech recognition cleanup errors
      }
      speechRecRef.current = null;
    }
    speechTranscriptAccRef.current = '';
    speechFinalizedRef.current = false;
    audioChunksRef.current = [];
  }, []);

  const releaseMicTracks = useCallback(async () => {
    let hadActiveHardware = false;
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (audioContextRef.current) {
      hadActiveHardware = true;
      try {
        await audioContextRef.current.close();
      } catch {
        // Ignore AudioContext close errors
      }
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      hadActiveHardware = true;
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      mediaStreamRef.current = null;
    }
    if (hadActiveHardware) {
      await new Promise((resolve) => window.setTimeout(resolve, 120));
    }
  }, []);

  const clearPendingDrafts = useCallback(() => {
    setPendingWorkDraft(null);
    setPendingWageDraft(null);
    setPendingPaymentDraft(null);
    setDuplicateWarningText('');
    partialIncompleteRecordRef.current = null;
  }, []);

  const speakAndDisplay = useCallback(
    (message: string, warning: boolean = false) => {
      setIsWarningNotice(warning);
      lastDisplayedReplyRef.current = message;
      setAssistantReplyText(message);
      onSpeak(message);
    },
    [onSpeak]
  );

  const showGentleRetryPrompt = useCallback(
    (message: string, targetStep: 'ready' | 'confirm' = 'ready') => {
      setIsWarningNotice(false);
      lastDisplayedReplyRef.current = message;
      setAssistantReplyText(message);
      setStep(targetStep);
    },
    []
  );

  useEffect(() => {
    if (!isOpen) {
      cleanupRecordingResources();
      partialIncompleteRecordRef.current = null;
      unclearAttemptCountRef.current = 0;
      return;
    }

    setStep('ready');
    setRecordingPurpose('record');
    recordingPurposeRef.current = 'record';
    setHeardTranscript('');
    clearPendingDrafts();
    unclearAttemptCountRef.current = 0;
    setSelectedQuestionScenario(null);
    setLastQuestionText('');
    setIsWarningNotice(false);

    if (mode === 'correct_work' && targetWorkRecord) {
      speakAndDisplay(
        `${targetWorkRecord.dateLabel} నాడు ${targetWorkRecord.employerName} దగ్గర చేసిన ${targetWorkRecord.workType || 'పని'}లో ఏమి మార్చాలో మైక్ నొక్కి స్పష్టంగా చెప్పండి.`
      );
      return;
    }

    if (mode === 'correct_wage' && targetWageRecord) {
      speakAndDisplay(
        `${targetWageRecord.employerName} గారి దగ్గర ${formatRupeesSpoken(targetWageRecord.amount)} కూలి వివరాలలో ఏమి మార్చాలో మైక్ నొక్కి చెప్పండి.`
      );
      return;
    }

    if (mode === 'correct_payment' && targetPaymentRecord) {
      speakAndDisplay(
        `${targetPaymentRecord.employerName} గారి నుండి అందుకున్న ${formatRupeesSpoken(targetPaymentRecord.amount)} చెల్లింపు వివరాలలో ఏమి మార్చాలో మైక్ నొక్కి చెప్పండి.`
      );
      return;
    }

    const promptText =
      mode === 'add_wage'
        ? 'నమస్కారం! ఏ యజమాని దగ్గర ఎంత కూలి రావాలో మైక్ నొక్కి చెప్పండి.'
        : mode === 'add_payment'
          ? 'నమస్కారం! ఏ యజమాని ఎంత డబ్బు ఇచ్చారో, అది అడ్వాన్స్ లేదా పూర్తి చెల్లింపో చెప్పండి.'
          : mode === 'update_profile'
            ? 'నమస్కారం! మీ పేరు, ఊరు వివరాలను నా వివరాలు పేజీలో రాసి ఉంచవచ్చు.'
            : mode === 'add_work'
              ? 'నమస్కారం! మీరు ఏ రోజు, ఎవరి దగ్గర, ఏ ఊరిలో, ఏ పని చేశారో, కూలి ఎంతో మైక్ నొక్కి చెప్పండి.'
              : 'నమస్కారం! మైక్ నొక్కి మీ పని, కూలి, చెల్లింపు వివరాలు చెప్పండి లేదా మీ బాకీ గురించి అడగండి.';
    speakAndDisplay(promptText);

    return () => {
      cleanupRecordingResources();
    };
  }, [
    isOpen,
    mode,
    targetWorkRecord,
    targetWageRecord,
    targetPaymentRecord,
    speakAndDisplay,
    cleanupRecordingResources,
    clearPendingDrafts,
  ]);

  const getExistingRecordForRequest = useCallback(() => {
    if (partialIncompleteRecordRef.current) {
      return partialIncompleteRecordRef.current;
    }
    if (mode === 'correct_work' && targetWorkRecord) return targetWorkRecord;
    if (mode === 'correct_wage' && targetWageRecord) return targetWageRecord;
    if (mode === 'correct_payment' && targetPaymentRecord) {
      return targetPaymentRecord;
    }
    return null;
  }, [mode, targetWorkRecord, targetWageRecord, targetPaymentRecord]);

  const pickNonRepeatingUnclearPrompt = useCallback(
    (serverPrompt?: string): string => {
      unclearAttemptCountRef.current += 1;
      const attempt = unclearAttemptCountRef.current;
      const candidate = (serverPrompt || '').trim();
      if (
        attempt === 1 &&
        candidate &&
        candidate !== lastDisplayedReplyRef.current
      ) {
        return candidate;
      }
      const nextFallback =
        UNCLEAR_TELUGU_PROMPTS[(attempt - 1) % UNCLEAR_TELUGU_PROMPTS.length];
      if (nextFallback === lastDisplayedReplyRef.current) {
        return UNCLEAR_TELUGU_PROMPTS[attempt % UNCLEAR_TELUGU_PROMPTS.length];
      }
      return nextFallback;
    },
    []
  );

  const handleParseResult = useCallback(
    (result: VoiceWorkParseResult, purpose: 'record' | 'confirm') => {
      if (result.transcript) {
        setHeardTranscript(result.transcript);
      }

      if (purpose === 'confirm') {
        const intent = result.confirmationIntent;
        if (intent === 'confirm') {
          if (pendingWorkDraft) {
            onConfirmWork(
              pendingWorkDraft,
              mode === 'correct_work' ? targetWorkRecord?.id : undefined
            );
            clearPendingDrafts();
            setSavedKind('work');
            setStep('saved');
            speakAndDisplay('సరేనండి, మీ పని వివరాలు నమోదు చేశాము.');
            return;
          }
          if (pendingWageDraft) {
            onConfirmWage(
              pendingWageDraft,
              mode === 'correct_wage' ? targetWageRecord?.id : undefined
            );
            clearPendingDrafts();
            setSavedKind('wage');
            setStep('saved');
            speakAndDisplay('సరేనండి, మీ కూలి వివరాలు నమోదు చేశాము.');
            return;
          }
          if (pendingPaymentDraft) {
            onConfirmPayment(
              pendingPaymentDraft,
              mode === 'correct_payment' ? targetPaymentRecord?.id : undefined
            );
            clearPendingDrafts();
            setSavedKind('payment');
            setStep('saved');
            speakAndDisplay('సరేనండి, మీ చెల్లింపు వివరాలు నమోదు చేశాము.');
            return;
          }
        }
        if (intent === 'reject') {
          clearPendingDrafts();
          setStep('ready');
          speakAndDisplay(
            'సరేనండి, నమోదు చేయలేదు. దయచేసి వివరాలను మళ్ళీ స్పష్టంగా చెప్పండి.'
          );
          return;
        }
        if (intent === 'cancel') {
          clearPendingDrafts();
          cleanupRecordingResources();
          onSpeak('సరేనండి, నమోదు రద్దు చేశాము.');
          onClose();
          return;
        }

        setStep('confirm');
        speakAndDisplay(
          "మీ మాట స్పష్టంగా తెలియలేదు. దయచేసి 'అవును', 'కాదు', లేదా 'రద్దు చేయి' అని చెప్పండి.",
          true
        );
        return;
      }

      if (result.status === 'unclear') {
        const hasCapturedSpeech = Boolean(result.transcript?.trim());
        if (!hasCapturedSpeech) {
          showGentleRetryPrompt(
            'మీ మాట ఇంకా వినిపించలేదు. మైక్ నొక్కి మీ సహజమైన గొంతుతో మళ్ళీ చెప్పండి.',
            'ready'
          );
          return;
        }
        setStep('ready');
        speakAndDisplay(
          pickNonRepeatingUnclearPrompt(result.clarificationPromptTelugu),
          true
        );
        return;
      }

      if (result.status === 'question') {
        partialIncompleteRecordRef.current = null;
        unclearAttemptCountRef.current = 0;
        const exactAnswer = answerFinancialVoiceQuestion({
          questionKind: result.questionKind || 'pending_balance',
          targetEmployerName: result.targetEmployerName,
          todayIso: getLocalTodayIso(),
          workRecords,
          wageRecords,
          paymentRecords,
        });

        setSelectedQuestionScenario(null);
        setLastQuestionText(result.transcript || '');
        setStep('answer');
        speakAndDisplay(exactAnswer);
        return;
      }

      if (result.intent === 'wage_record') {
        const wDraft = result.wageDraft;
        const cleanEmp = cleanEmployerDisplayName(wDraft?.employerName || '');
        const amt =
          typeof wDraft?.amount === 'number' && wDraft.amount > 0
            ? Math.round(wDraft.amount)
            : 0;

        if (result.status === 'incomplete' || !cleanEmp || !(amt > 0)) {
          partialIncompleteRecordRef.current = {
            intent: 'wage_record',
            employerName: cleanEmp,
            amount: amt,
            dateLabel: (wDraft?.dateLabel || '').trim(),
            isoDate: (wDraft?.isoDate || '').trim(),
            workType: (wDraft?.workType || '').trim(),
          };
          unclearAttemptCountRef.current = 0;
          setStep('ready');
          const missingWagePrompt =
            result.clarificationPromptTelugu ||
            (!cleanEmp && !(amt > 0)
              ? 'ఏ యజమాని దగ్గర ఎంత కూలి రావాలో చెప్పండి.'
              : !cleanEmp
                ? `${formatRupeesSpoken(amt)} కూలి ఏ యజమాని దగ్గర రావాలో చెప్పండి.`
                : `${cleanEmp} గారి దగ్గర ఎంత కూలి రావాలో చెప్పండి.`);
          speakAndDisplay(missingWagePrompt, true);
          return;
        }

        const isoDate = (wDraft?.isoDate || '').trim();
        const dateLabel = (wDraft?.dateLabel || '').trim();
        const relatedWork = findRelatedWorkRecord(workRecords, cleanEmp, isoDate);

        const completeWageDraft: VoiceDraftWage = {
          dateLabel,
          isoDate,
          employerName: cleanEmp,
          workType: (wDraft?.workType || relatedWork?.workType || '').trim(),
          amount: amt,
          linkedWorkRecordId: relatedWork?.id,
          linkedWorkSummary: relatedWork
            ? formatWorkSummaryTelugu(relatedWork)
            : undefined,
        };

        const isDup = hasDuplicateWage(
          workRecords,
          wageRecords,
          {
            employerName: completeWageDraft.employerName,
            isoDate: completeWageDraft.isoDate,
            amount: completeWageDraft.amount,
            linkedWorkRecordId: completeWageDraft.linkedWorkRecordId,
          },
          mode === 'correct_wage' ? targetWageRecord?.id : undefined
        );

        clearPendingDrafts();
        unclearAttemptCountRef.current = 0;
        setPendingWageDraft(completeWageDraft);
        setDuplicateWarningText(
          isDup
            ? 'గమనించండి: ఈ యజమానికి ఇదే కూలి మొత్తం ఇప్పటికే నమోదై ఉండవచ్చు. రెండుసార్లు లెక్కించకుండా ఉండటానికి నిర్ధారించే ముందు సరిచూసుకోండి.'
            : ''
        );
        setStep('confirm');
        speakAndDisplay(
          buildWageConfirmationSpeech(
            completeWageDraft,
            mode === 'correct_wage',
            isDup
          )
        );
        return;
      }

      if (result.intent === 'payment_record') {
        const pDraft = result.paymentDraft;
        const cleanEmp = cleanEmployerDisplayName(pDraft?.employerName || '');
        const amt =
          typeof pDraft?.amount === 'number' && pDraft.amount > 0
            ? Math.round(pDraft.amount)
            : 0;

        if (result.status === 'incomplete' || !cleanEmp || !(amt > 0)) {
          partialIncompleteRecordRef.current = {
            intent: 'payment_record',
            employerName: cleanEmp,
            amount: amt,
            dateLabel: (pDraft?.dateLabel || '').trim(),
            isoDate: (pDraft?.isoDate || '').trim(),
            paymentType: pDraft?.paymentType || 'partial',
          };
          unclearAttemptCountRef.current = 0;
          setStep('ready');
          const missingPaymentPrompt =
            result.clarificationPromptTelugu ||
            (!cleanEmp && !(amt > 0)
              ? 'ఏ యజమాని ఎంత డబ్బు ఇచ్చారో చెప్పండి.'
              : !cleanEmp
                ? `${formatRupeesSpoken(amt)} ఏ యజమాని ఇచ్చారో పేరు చెప్పండి.`
                : `${cleanEmp} గారు ఎంత డబ్బు ఇచ్చారో చెప్పండి.`);
          speakAndDisplay(missingPaymentPrompt, true);
          return;
        }

        const isoDate = (pDraft?.isoDate || '').trim();
        const dateLabel = (pDraft?.dateLabel || '').trim();
        const paymentType = pDraft?.paymentType || 'partial';
        const relatedWork = findRelatedWorkRecord(workRecords, cleanEmp, isoDate);

        const completePaymentDraft: VoiceDraftPayment = {
          dateLabel,
          isoDate,
          employerName: cleanEmp,
          amount: amt,
          paymentType,
          linkedWorkRecordId: relatedWork?.id,
          linkedWorkSummary: relatedWork
            ? formatWorkSummaryTelugu(relatedWork)
            : undefined,
        };

        const isDup = hasDuplicatePayment(
          paymentRecords,
          {
            employerName: completePaymentDraft.employerName,
            isoDate: completePaymentDraft.isoDate,
            amount: completePaymentDraft.amount,
            paymentType: completePaymentDraft.paymentType,
          },
          mode === 'correct_payment' ? targetPaymentRecord?.id : undefined
        );

        clearPendingDrafts();
        unclearAttemptCountRef.current = 0;
        setPendingPaymentDraft(completePaymentDraft);
        setDuplicateWarningText(
          isDup
            ? 'గమనించండి: ఇదే తేదీ, యజమాని మరియు మొత్తం చెల్లింపు ఇప్పటికే నమోదై ఉంది. రెండుసార్లు నమోదు కాకుండా ఒకసారి చూసుకోండి.'
            : ''
        );
        setStep('confirm');
        speakAndDisplay(
          buildPaymentConfirmationSpeech(
            completePaymentDraft,
            mode === 'correct_payment',
            isDup
          )
        );
        return;
      }

      if (result.status === 'incomplete' || !result.draft) {
        const d = result.draft;
        const partialEmp = cleanEmployerDisplayName(d?.employerName || '');
        const partialWage =
          typeof d?.wageAmount === 'number' && d.wageAmount > 0
            ? Math.round(d.wageAmount)
            : 0;
        if (d) {
          partialIncompleteRecordRef.current = {
            intent: 'work_record',
            dateLabel: (d.dateLabel || '').trim(),
            isoDate: (d.isoDate || '').trim(),
            employerName: partialEmp,
            village: (d.village || '').trim(),
            mandal: (d.mandal || '').trim(),
            district: (d.district || '').trim(),
            workType: (d.workType || '').trim(),
            wageAmount: partialWage,
            workingDays:
              typeof d.workingDays === 'number' && d.workingDays > 0
                ? d.workingDays
                : 0,
          };
        }
        unclearAttemptCountRef.current = 0;
        setStep('ready');
        speakAndDisplay(
          result.clarificationPromptTelugu ||
            'పని చేసిన తేదీ, యజమాని పేరు, లేదా కూలిలో ఇంకా ఏ వివరం మిగిలిందో చెప్పండి.',
          true
        );
        return;
      }

      const d = result.draft;
      const cleanWorkEmp = cleanEmployerDisplayName(d.employerName || '');
      if (
        !d.isoDate ||
        !d.dateLabel ||
        !cleanWorkEmp ||
        !(d.wageAmount && d.wageAmount > 0)
      ) {
        partialIncompleteRecordRef.current = {
          intent: 'work_record',
          dateLabel: (d.dateLabel || '').trim(),
          isoDate: (d.isoDate || '').trim(),
          employerName: cleanWorkEmp,
          village: (d.village || '').trim(),
          mandal: (d.mandal || '').trim(),
          district: (d.district || '').trim(),
          workType: (d.workType || '').trim(),
          wageAmount:
            typeof d.wageAmount === 'number' && d.wageAmount > 0
              ? Math.round(d.wageAmount)
              : 0,
          workingDays:
            typeof d.workingDays === 'number' && d.workingDays > 0
              ? d.workingDays
              : 0,
        };
        unclearAttemptCountRef.current = 0;
        const missingParts: string[] = [];
        if (!d.isoDate || !d.dateLabel) missingParts.push('ఏ రోజు పని చేశారు');
        if (!cleanWorkEmp) missingParts.push('యజమాని పేరు');
        if (!(d.wageAmount && d.wageAmount > 0)) missingParts.push('కూలి మొత్తం');
        setStep('ready');
        speakAndDisplay(
          `దయచేసి ${missingParts.join(' మరియు ')} చెప్పండి. మిగతా వివరాలు గుర్తుంచుకున్నాము.`,
          true
        );
        return;
      }

      const completeDraft: VoiceDraftWork = {
        dateLabel: d.dateLabel,
        isoDate: d.isoDate,
        employerName: cleanWorkEmp,
        village: d.village || '',
        mandal: d.mandal || '',
        district: d.district || '',
        workType: d.workType || 'కూలి పని',
        wageAmount: d.wageAmount,
        workingDays:
          typeof d.workingDays === 'number' && d.workingDays > 0
            ? d.workingDays
            : undefined,
      };

      clearPendingDrafts();
      unclearAttemptCountRef.current = 0;
      setPendingWorkDraft(completeDraft);
      setStep('confirm');
      const confirmationSpeech = buildWorkConfirmationSpeech(
        completeDraft,
        mode === 'correct_work'
      );
      speakAndDisplay(confirmationSpeech);
    },
    [
      pendingWorkDraft,
      pendingWageDraft,
      pendingPaymentDraft,
      onConfirmWork,
      onConfirmWage,
      onConfirmPayment,
      mode,
      targetWorkRecord,
      targetWageRecord,
      targetPaymentRecord,
      clearPendingDrafts,
      cleanupRecordingResources,
      onSpeak,
      onClose,
      speakAndDisplay,
      showGentleRetryPrompt,
      pickNonRepeatingUnclearPrompt,
      workRecords,
      wageRecords,
      paymentRecords,
    ]
  );

  const submitRecordedAudio = useCallback(
    async (audioBlob: Blob, mimeType: string, purpose: 'record' | 'confirm') => {
      setStep('processing');
      const controller = new AbortController();
      const reqTimer = window.setTimeout(() => controller.abort(), 25000);
      try {
        const audioBase64 = await blobToBase64(audioBlob);
        const response = await fetch('/api/voice/work-from-audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            audioBase64,
            mimeType,
            todayIso: getLocalTodayIso(),
            step: purpose,
            mode,
            existingRecord: getExistingRecordForRequest(),
          }),
        });

        const payload = (await response.json().catch(() => null)) as
          | (VoiceWorkParseResult & { error?: string })
          | null;

        if (!response.ok || !payload) {
          setStep(purpose === 'confirm' ? 'confirm' : 'ready');
          speakAndDisplay(
            payload?.error ||
              'మీ మాట అర్థం చేసుకోవడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ చెప్పండి.',
            true
          );
          return;
        }

        handleParseResult(payload, purpose);
      } catch {
        setStep(purpose === 'confirm' ? 'confirm' : 'ready');
        speakAndDisplay(
          'మాటలు పంపడంలో చిన్న ఆలస్యం జరిగింది. దయచేసి మైక్ నొక్కి మళ్ళీ చెప్పండి.',
          true
        );
      } finally {
        window.clearTimeout(reqTimer);
      }
    },
    [handleParseResult, mode, getExistingRecordForRequest, speakAndDisplay]
  );

  const submitTranscriptText = useCallback(
    async (transcript: string, purpose: 'record' | 'confirm') => {
      setStep('processing');
      const controller = new AbortController();
      const reqTimer = window.setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch('/api/voice/parse-work', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            transcript,
            todayIso: getLocalTodayIso(),
            step: purpose,
            mode,
            existingRecord: getExistingRecordForRequest(),
          }),
        });

        const payload = (await response.json().catch(() => null)) as
          | (VoiceWorkParseResult & { error?: string })
          | null;

        if (!response.ok || !payload) {
          setStep(purpose === 'confirm' ? 'confirm' : 'ready');
          speakAndDisplay(
            payload?.error ||
              'మీ మాట అర్థం చేసుకోవడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ చెప్పండి.',
            true
          );
          return;
        }

        handleParseResult(payload, purpose);
      } catch {
        setStep(purpose === 'confirm' ? 'confirm' : 'ready');
        speakAndDisplay(
          'మాటలు పంపడంలో చిన్న ఆలస్యం జరిగింది. దయచేసి మళ్ళీ ప్రయత్నించండి.',
          true
        );
      } finally {
        window.clearTimeout(reqTimer);
      }
    },
    [handleParseResult, mode, getExistingRecordForRequest, speakAndDisplay]
  );

  const stopRecordingAndProcess = useCallback(() => {
    unlockMobileAudio();

    if (trailingStopTimerRef.current !== null) {
      return;
    }

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      setStep('processing');
      trailingStopTimerRef.current = window.setTimeout(() => {
        trailingStopTimerRef.current = null;
        if (
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state !== 'inactive'
        ) {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            cleanupRecordingResources();
            showGentleRetryPrompt(
              'మాట రికార్డ్ ఆపడంలో చిన్న సమస్య వచ్చింది. మళ్ళీ మైక్ నొక్కి ప్రయత్నించండి.',
              recordingPurposeRef.current === 'confirm' ? 'confirm' : 'ready'
            );
          }
        }
      }, 240);
      return;
    }

    if (speechRecRef.current) {
      setStep('processing');
      trailingStopTimerRef.current = window.setTimeout(() => {
        trailingStopTimerRef.current = null;
        try {
          speechRecRef.current?.stop();
        } catch {
          // Ignore stop errors
        }
      }, 220);
    }
  }, [cleanupRecordingResources, showGentleRetryPrompt]);

  const startVoiceCapture = useCallback(
    async (purpose: 'record' | 'confirm') => {
      if (isStartingCaptureRef.current) {
        return;
      }
      isStartingCaptureRef.current = true;

      try {
        stopSpeaking();
        cleanupRecordingResources();
        setRecordingPurpose(purpose);
        recordingPurposeRef.current = purpose;
        setIsWarningNotice(false);

        const retryStep: 'ready' | 'confirm' =
          purpose === 'confirm' ? 'confirm' : 'ready';

        const canUseMediaRecorder =
          typeof navigator !== 'undefined' &&
          Boolean(navigator.mediaDevices?.getUserMedia) &&
          typeof MediaRecorder !== 'undefined';

        if (canUseMediaRecorder) {
          let stream: MediaStream | null = null;
          let mediaRecorderSupported = true;

          try {
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                  channelCount: 1,
                },
              });
            } catch (constraintErr: unknown) {
              const errName =
                (constraintErr as { name?: string })?.name || '';
              if (
                errName === 'NotAllowedError' ||
                errName === 'PermissionDeniedError'
              ) {
                throw constraintErr;
              }
              stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
              });
            }

            mediaStreamRef.current = stream;

            const mimeType = pickSupportedAudioMimeType();
            let recorder: MediaRecorder;
            try {
              recorder = mimeType
                ? new MediaRecorder(stream, { mimeType })
                : new MediaRecorder(stream);
            } catch {
              recorder = new MediaRecorder(stream);
            }

            audioChunksRef.current = [];
            recordingStartTimeRef.current = Date.now();

            recorder.ondataavailable = (event: BlobEvent) => {
              if (event.data && event.data.size > 0) {
                audioChunksRef.current.push(event.data);
              }
            };

            recorder.onerror = () => {
              cleanupRecordingResources();
              showGentleRetryPrompt(
                'మైక్రోఫోన్ రికార్డింగ్ నిలిచిపోయింది. మైక్ నొక్కి మళ్ళీ మాట్లాడండి.',
                retryStep
              );
            };

            recorder.onstop = () => {
              const elapsedMs = Date.now() - recordingStartTimeRef.current;
              const rawMime =
                recorder.mimeType ||
                mimeType ||
                audioChunksRef.current[0]?.type ||
                '';
              const normalizedMime = rawMime
                .toLowerCase()
                .startsWith('video/webm')
                ? rawMime.replace(/^video\/webm/i, 'audio/webm')
                : rawMime;
              const recordedMime = normalizedMime || 'audio/webm';
              const blob = new Blob(
                audioChunksRef.current,
                normalizedMime ? { type: normalizedMime } : undefined
              );
              cleanupRecordingResources();

              // Empty or accidental instant tap: stay open cleanly with gentle retry prompt (no error TTS)
              if (elapsedMs < 200 || blob.size < 200) {
                showGentleRetryPrompt(
                  'మాట ఇంకా రికార్డ్ కాలేదు. మైక్ నొక్కి మాట్లాడిన తర్వాత "మాట్లాడటం అయింది" బటన్ నొక్కండి.',
                  retryStep
                );
                return;
              }

              void submitRecordedAudio(blob, recordedMime, purpose);
            };

            mediaRecorderRef.current = recorder;
            recorder.start();
            setStep('recording');

            // Attach optional live volume meter after recorder starts cleanly
            try {
              const AudioCtx =
                window.AudioContext ||
                (
                  window as unknown as {
                    webkitAudioContext?: typeof AudioContext;
                  }
                ).webkitAudioContext;
              if (AudioCtx) {
                const ctx = new AudioCtx();
                audioContextRef.current = ctx;
                const source = ctx.createMediaStreamSource(stream);
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 256;
                source.connect(analyser);
                const dataArr = new Uint8Array(analyser.frequencyBinCount);
                let lastMeterTs = 0;
                const updateMeter = (ts: number) => {
                  if (ts - lastMeterTs > 75) {
                    lastMeterTs = ts;
                    analyser.getByteTimeDomainData(dataArr);
                    let peak = 0;
                    for (let i = 0; i < dataArr.length; i += 1) {
                      const diff = Math.abs(dataArr[i] - 128) / 128;
                      if (diff > peak) peak = diff;
                    }
                    setAudioLevel(Math.min(1, peak * 2.4));
                  }
                  levelRafRef.current = window.requestAnimationFrame(updateMeter);
                };
                levelRafRef.current = window.requestAnimationFrame(updateMeter);
              }
            } catch {
              // Optional visual meter; ignore if unsupported
            }

            return;
          } catch (captureErr: unknown) {
            await releaseMicTracks();
            cleanupRecordingResources();

            const errName = (captureErr as { name?: string })?.name || '';
            if (
              errName === 'NotAllowedError' ||
              errName === 'PermissionDeniedError'
            ) {
              showGentleRetryPrompt(
                'ఫోన్ సెట్టింగ్స్‌లో మైక్రోఫోన్ అనుమతి ఆన్ చేసి మళ్ళీ మైక్ నొక్కండి.',
                retryStep
              );
              return;
            }
            mediaRecorderSupported = false;
          }

          if (mediaRecorderSupported) {
            return;
          }
        }

        // Only run SpeechRecognition when MediaRecorder is unavailable, after releasing all mic tracks
        await releaseMicTracks();

        const speechWindow = window as unknown as {
          SpeechRecognition?: SpeechRecognitionCtor;
          webkitSpeechRecognition?: SpeechRecognitionCtor;
        };
        const RecognitionCtor =
          speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

        if (RecognitionCtor) {
          try {
            const isMobileDevice =
              typeof navigator !== 'undefined' &&
              /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
            const rec = new RecognitionCtor();
            rec.lang = 'te-IN';
            rec.continuous = !isMobileDevice;
            rec.interimResults = true;
            rec.maxAlternatives = 1;
            speechTranscriptAccRef.current = '';
            speechFinalizedRef.current = false;
            const finalizedChunks: string[] = [];

            rec.onresult = (event) => {
              let interim = '';
              const startIdx =
                typeof event.resultIndex === 'number' ? event.resultIndex : 0;

              if (isMobileDevice) {
                const latestSegs: string[] = [];
                for (let i = 0; i < event.results.length; i += 1) {
                  const seg = event.results[i]?.[0]?.transcript?.trim();
                  if (seg) latestSegs.push(seg);
                }
                const combined = latestSegs[latestSegs.length - 1] || '';
                if (combined) {
                  speechTranscriptAccRef.current = combined;
                  setLiveTranscriptPreview(combined);
                }
                return;
              }

              for (let i = startIdx; i < event.results.length; i += 1) {
                const res = event.results[i];
                const seg = res?.[0]?.transcript?.trim();
                if (!seg) continue;
                if (res.isFinal) {
                  if (finalizedChunks[finalizedChunks.length - 1] !== seg) {
                    finalizedChunks.push(seg);
                  }
                } else {
                  interim = seg;
                }
              }
              const combined = [...finalizedChunks, interim]
                .filter(Boolean)
                .join(' ')
                .trim();
              if (combined) {
                speechTranscriptAccRef.current = combined;
                setLiveTranscriptPreview(combined);
              }
            };

            rec.onerror = (ev) => {
              const acc = speechTranscriptAccRef.current.trim();
              if (ev?.error === 'no-speech' && acc) {
                return;
              }
              if (speechFinalizedRef.current) return;
              speechFinalizedRef.current = true;
              cleanupRecordingResources();
              if (acc) {
                void submitTranscriptText(acc, purpose);
                return;
              }
              if (
                ev?.error === 'not-allowed' ||
                ev?.error === 'service-not-allowed'
              ) {
                showGentleRetryPrompt(
                  'ఫోన్ సెట్టింగ్స్‌లో మైక్రోఫోన్ అనుమతి ఆన్ చేసి మళ్ళీ ప్రయత్నించండి.',
                  retryStep
                );
                return;
              }
              showGentleRetryPrompt(
                'మీ మాట వినిపించలేదు. మైక్ నొక్కి మళ్ళీ మాట్లాడండి.',
                retryStep
              );
            };

            rec.onend = () => {
              if (speechFinalizedRef.current) return;
              speechFinalizedRef.current = true;
              const acc = speechTranscriptAccRef.current.trim();
              cleanupRecordingResources();
              if (acc) {
                void submitTranscriptText(acc, purpose);
              } else {
                showGentleRetryPrompt(
                  'మీ మాట వినిపించలేదు. మైక్ నొక్కి మళ్ళీ మాట్లాడండి.',
                  retryStep
                );
              }
            };

            speechRecRef.current = rec;
            rec.start();
            setStep('recording');
            return;
          } catch {
            cleanupRecordingResources();
          }
        }

        showGentleRetryPrompt(
          'మీ ఫోన్ లేదా బ్రౌజర్‌లో మైక్రోఫోన్ అందుబాటులో లేదు. దయచేసి మైక్ అనుమతి ఇవ్వండి.',
          retryStep
        );
      } finally {
        isStartingCaptureRef.current = false;
      }
    },
    [
      cleanupRecordingResources,
      releaseMicTracks,
      showGentleRetryPrompt,
      submitRecordedAudio,
      submitTranscriptText,
    ]
  );

  const handleConfirmYes = () => {
    if (pendingWorkDraft) {
      onConfirmWork(
        pendingWorkDraft,
        mode === 'correct_work' ? targetWorkRecord?.id : undefined
      );
      clearPendingDrafts();
      setSavedKind('work');
      setStep('saved');
      speakAndDisplay('సరేనండి, మీ పని వివరాలు నమోదు చేశాము.');
      return;
    }
    if (pendingWageDraft) {
      onConfirmWage(
        pendingWageDraft,
        mode === 'correct_wage' ? targetWageRecord?.id : undefined
      );
      clearPendingDrafts();
      setSavedKind('wage');
      setStep('saved');
      speakAndDisplay('సరేనండి, మీ కూలి వివరాలు నమోదు చేశాము.');
      return;
    }
    if (pendingPaymentDraft) {
      onConfirmPayment(
        pendingPaymentDraft,
        mode === 'correct_payment' ? targetPaymentRecord?.id : undefined
      );
      clearPendingDrafts();
      setSavedKind('payment');
      setStep('saved');
      speakAndDisplay('సరేనండి, మీ చెల్లింపు వివరాలు నమోదు చేశాము.');
    }
  };

  const handleConfirmNo = () => {
    clearPendingDrafts();
    setStep('ready');
    speakAndDisplay(
      'సరేనండి, నమోదు చేయలేదు. దయచేసి వివరాలను మళ్ళీ స్పష్టంగా చెప్పండి.'
    );
  };

  const handleConfirmCancel = () => {
    clearPendingDrafts();
    cleanupRecordingResources();
    onSpeak('సరేనండి, నమోదు రద్దు చేశాము.');
    onClose();
  };

  const handleQuickQuestion = (scenario: SimulatedVoiceScenario) => {
    partialIncompleteRecordRef.current = null;
    unclearAttemptCountRef.current = 0;
    setSelectedQuestionScenario(scenario);
    setLastQuestionText(scenario.spokenTranscript);
    setHeardTranscript(scenario.spokenTranscript);

    if (scenario.type === 'unclear') {
      setStep('ready');
      speakAndDisplay(pickNonRepeatingUnclearPrompt(), true);
      return;
    }

    if (scenario.type === 'question') {
      const exactAnswer = answerFinancialVoiceQuestion({
        questionKind: scenario.questionKind || 'pending_balance',
        targetEmployerName: scenario.targetEmployerName,
        todayIso: getLocalTodayIso(),
        workRecords,
        wageRecords,
        paymentRecords,
      });
      setStep('answer');
      speakAndDisplay(exactAnswer);
    }
  };

  if (!isOpen) return null;

  const sheetTitle =
    mode === 'add_work' || mode === 'correct_work'
      ? 'మాటలతో పని వివరాలు నమోదు'
      : mode === 'add_wage' || mode === 'correct_wage'
        ? 'మాటలతో కూలి వివరాలు నమోదు'
        : mode === 'add_payment' || mode === 'correct_payment'
          ? 'మాటలతో చెల్లింపుల వివరాలు నమోదు'
          : 'కామ్ సాథి మాటల సహాయం';

  const examplePrompt =
    mode === 'add_wage' || mode === 'correct_wage'
      ? 'ఉదాహరణ: "రమేష్ దగ్గర చేసిన పనికి 600 రూపాయలు కూలి రావాలి."'
      : mode === 'add_payment' || mode === 'correct_payment'
        ? 'ఉదాహరణ: "రమేష్ ఈరోజు నాకు 300 రూపాయలు ఇచ్చాడు." లేదా "రమేష్ దగ్గర 500 అడ్వాన్స్ తీసుకున్నాను."'
        : 'ఉదాహరణ: "ఈరోజు రమేష్ దగ్గర బుక్కరాయసముద్రంలో వ్యవసాయ పని చేశాను. కూలి 600 రూపాయలు."';

  const hasPendingDraft = Boolean(
    pendingWorkDraft || pendingWageDraft || pendingPaymentDraft
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-sheet-title"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-sm p-0 md:p-6"
    >
      <div className="w-full md:max-w-xl bg-white rounded-t-3xl md:rounded-3xl border border-green-900/15 shadow-2xl max-h-[92dvh] overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
        <div className="md:hidden w-12 h-1.5 bg-green-900/20 rounded-full mx-auto mt-3" />

        <div className="px-5 pt-4 pb-3 border-b border-green-900/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-green-700 text-white flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="voice-sheet-title"
                className="text-lg font-bold text-[#0F2417]"
              >
                {sheetTitle}
              </h2>
              <p className="text-xs font-medium text-[#4B6153]">
                రాయాల్సిన అవసరం లేదు — తెలుగులో మాట్లాడండి
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              cleanupRecordingResources();
              onClose();
            }}
            aria-label="మూసివేయండి"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-green-50 hover:bg-green-100 text-green-900 flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-green-700"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {assistantReplyText && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-2xl p-4 border space-y-2 ${
                isWarningNotice
                  ? 'bg-amber-50 border-amber-700/25'
                  : 'bg-green-50 border-green-800/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-green-900">
                  కామ్ సాథి మాట:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    unlockMobileAudio();
                    onSpeak(assistantReplyText);
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-white text-green-900 border border-green-800/20 text-xs font-bold flex items-center gap-1.5"
                >
                  <Volume2
                    className="w-3.5 h-3.5 text-green-700"
                    aria-hidden="true"
                  />
                  <span>మళ్ళీ వినండి</span>
                </button>
              </div>
              <p className="text-base md:text-lg font-bold text-[#0F2417] leading-relaxed">
                {assistantReplyText}
              </p>
            </div>
          )}

          {heardTranscript && step !== 'recording' && step !== 'processing' && (
            <div className="bg-[#F7FAF7] border border-green-900/12 rounded-2xl p-3.5">
              <p className="text-xs font-bold text-[#4B6153]">
                మీరు చెప్పిన మాట:
              </p>
              <p className="text-sm md:text-base font-bold text-[#0F2417] mt-1">
                "{heardTranscript}"
              </p>
            </div>
          )}

          {step === 'ready' && (
            <div className="space-y-5">
              <div className="bg-[#F2F8F3] border border-green-800/15 rounded-3xl p-6 text-center space-y-4">
                <button
                  type="button"
                  onClick={() => void startVoiceCapture('record')}
                  aria-label="మాట్లాడటానికి మైక్ నొక్కండి"
                  className="mx-auto w-32 h-32 rounded-full bg-green-700 hover:bg-green-800 text-white shadow-xl shadow-green-900/20 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-green-800 focus-visible:outline-offset-4"
                >
                  <Mic className="w-12 h-12" aria-hidden="true" />
                  <span className="text-sm font-bold">మాట్లాడండి</span>
                </button>

                <div className="space-y-1.5">
                  <p className="text-lg font-bold text-[#0F2417]">
                    పై మైక్ నొక్కి తెలుగులో చెప్పండి
                  </p>
                  <p className="text-sm text-[#3D5245] leading-relaxed">
                    {examplePrompt}
                  </p>
                </div>

                {mode === 'update_profile' && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateScreen('profile');
                      onClose();
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-green-50 text-green-900 border border-green-800/20 font-bold text-sm"
                  >
                    నా వివరాల పేజీకి వెళ్ళండి
                  </button>
                )}
              </div>

              {(mode === 'general' ||
                mode === 'add_wage' ||
                mode === 'add_payment') && (
                <div className="space-y-2.5">
                  <p className="text-sm font-bold text-[#243B2C]">
                    కూలి వివరాలు త్వరగా అడగడానికి:
                  </p>
                  <div className="space-y-2">
                    {SIMULATED_VOICE_SCENARIOS.filter(
                      (s) => s.type === 'question'
                    ).map((scenario) => (
                      <button
                        key={scenario.id}
                        type="button"
                        onClick={() => handleQuickQuestion(scenario)}
                        className="w-full min-h-[50px] text-left p-3.5 rounded-2xl bg-white hover:bg-green-50 border border-green-900/15 flex items-center gap-3 transition-colors active:scale-[0.99]"
                      >
                        <div className="w-9 h-9 rounded-xl bg-green-100 text-green-800 flex items-center justify-center shrink-0">
                          <Mic className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <p className="text-sm font-semibold text-[#0F2417]">
                          "{scenario.spokenTranscript}"
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 'recording' && (
            <div className="bg-green-50 border-2 border-green-700/35 rounded-3xl p-7 text-center space-y-5">
              <div
                className="flex items-end justify-center gap-1.5 h-12"
                aria-hidden="true"
              >
                {[0.55, 0.95, 0.7, 1, 0.6].map((scale, idx) => {
                  const pct = Math.max(22, Math.round((0.25 + audioLevel * scale) * 100));
                  return (
                    <span
                      key={idx}
                      className="w-2.5 bg-green-700 rounded-full transition-[height] duration-75"
                      style={{ height: `${Math.min(100, pct)}%` }}
                    />
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <p className="text-xl font-bold text-green-900">
                  {recordingPurpose === 'confirm'
                    ? "'అవును', 'కాదు', లేదా 'రద్దు చేయి' అని చెప్పండి..."
                    : 'వింటున్నాను... మీ సహజమైన మాటల్లో చెప్పండి'}
                </p>
                {liveTranscriptPreview ? (
                  <p className="text-sm font-bold text-green-950 bg-white/80 border border-green-700/20 rounded-xl px-3 py-2">
                    "{liveTranscriptPreview}"
                  </p>
                ) : (
                  <p className="text-sm font-medium text-[#3D5245]">
                    చెప్పడం అయిపోగానే కింద ఉన్న ఆపండి బటన్ నొక్కండి
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={stopRecordingAndProcess}
                className="mx-auto min-h-[58px] px-7 py-3.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-lg flex items-center justify-center gap-2.5 shadow-lg active:scale-95 transition-transform"
              >
                <Square className="w-5 h-5 fill-current" aria-hidden="true" />
                <span>మాట్లాడటం అయింది</span>
              </button>
            </div>
          )}

          {step === 'processing' && (
            <div className="bg-[#F2F8F3] border border-green-800/15 rounded-3xl p-8 text-center space-y-3">
              <Loader2
                className="w-12 h-12 text-green-700 animate-spin mx-auto"
                aria-hidden="true"
              />
              <p className="text-lg font-bold text-[#0F2417]">
                మీ మాటలు వింటున్నాము... కొద్దిసేపు ఆగండి
              </p>
            </div>
          )}

          {step === 'confirm' && hasPendingDraft && (
            <div className="space-y-5">
              {duplicateWarningText && (
                <div className="bg-amber-50 border border-amber-700/30 rounded-2xl p-3.5 flex items-start gap-2.5">
                  <AlertTriangle
                    className="w-5 h-5 text-amber-800 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-bold text-amber-950 leading-relaxed">
                    {duplicateWarningText}
                  </p>
                </div>
              )}

              {pendingWorkDraft && (
                <div className="bg-white border-2 border-green-700/25 rounded-3xl p-5 space-y-3">
                  <p className="text-sm font-bold text-green-800">
                    గుర్తించిన పని వివరాలు:
                  </p>

                  <dl className="divide-y divide-green-900/10 text-base">
                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">పని తేదీ:</dt>
                      <dd className="font-bold text-[#0F2417] text-right">
                        {pendingWorkDraft.dateLabel}
                      </dd>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">
                        యజమాని పేరు:
                      </dt>
                      <dd className="font-bold text-[#0F2417] text-right">
                        {pendingWorkDraft.employerName}
                      </dd>
                    </div>

                    {pendingWorkDraft.village && (
                      <div className="py-2 flex items-center justify-between gap-3">
                        <dt className="text-[#4B6153] font-semibold">గ్రామం:</dt>
                        <dd className="font-bold text-[#0F2417] text-right">
                          {pendingWorkDraft.village}
                        </dd>
                      </div>
                    )}

                    {pendingWorkDraft.mandal && (
                      <div className="py-2 flex items-center justify-between gap-3">
                        <dt className="text-[#4B6153] font-semibold">మండలం:</dt>
                        <dd className="font-bold text-[#0F2417] text-right">
                          {pendingWorkDraft.mandal}
                        </dd>
                      </div>
                    )}

                    {pendingWorkDraft.district && (
                      <div className="py-2 flex items-center justify-between gap-3">
                        <dt className="text-[#4B6153] font-semibold">జిల్లా:</dt>
                        <dd className="font-bold text-[#0F2417] text-right">
                          {pendingWorkDraft.district}
                        </dd>
                      </div>
                    )}

                    {pendingWorkDraft.workType && (
                      <div className="py-2 flex items-center justify-between gap-3">
                        <dt className="text-[#4B6153] font-semibold">
                          పని రకం:
                        </dt>
                        <dd className="font-bold text-[#0F2417] text-right">
                          {pendingWorkDraft.workType}
                        </dd>
                      </div>
                    )}

                    {pendingWorkDraft.workingDays && (
                      <div className="py-2 flex items-center justify-between gap-3">
                        <dt className="text-[#4B6153] font-semibold">
                          పని రోజులు:
                        </dt>
                        <dd className="font-bold text-[#0F2417] text-right tabular-nums">
                          {pendingWorkDraft.workingDays} రోజులు
                        </dd>
                      </div>
                    )}

                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">కూలి:</dt>
                      <dd className="text-xl font-bold text-green-800 text-right tabular-nums">
                        {formatRupeesSpoken(pendingWorkDraft.wageAmount)} (
                        {formatRupees(pendingWorkDraft.wageAmount)})
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {pendingWageDraft && (
                <div className="bg-white border-2 border-green-700/25 rounded-3xl p-5 space-y-3">
                  <p className="text-sm font-bold text-green-800">
                    గుర్తించిన కూలి వివరాలు:
                  </p>

                  <dl className="divide-y divide-green-900/10 text-base">
                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">
                        యజమాని పేరు:
                      </dt>
                      <dd className="font-bold text-[#0F2417] text-right">
                        {pendingWageDraft.employerName}
                      </dd>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">తేదీ:</dt>
                      <dd className="font-bold text-[#0F2417] text-right">
                        {pendingWageDraft.dateLabel || 'తేదీ చెప్పలేదు'}
                      </dd>
                    </div>

                    {pendingWageDraft.workType && (
                      <div className="py-2 flex items-center justify-between gap-3">
                        <dt className="text-[#4B6153] font-semibold">
                          పని రకం:
                        </dt>
                        <dd className="font-bold text-[#0F2417] text-right">
                          {pendingWageDraft.workType}
                        </dd>
                      </div>
                    )}

                    {pendingWageDraft.linkedWorkSummary && (
                      <div className="py-2 flex items-start justify-between gap-3">
                        <dt className="text-[#4B6153] font-semibold shrink-0">
                          సంబంధిత పని:
                        </dt>
                        <dd className="text-sm font-bold text-green-900 text-right">
                          {pendingWageDraft.linkedWorkSummary}
                        </dd>
                      </div>
                    )}

                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">
                        రావాల్సిన కూలి:
                      </dt>
                      <dd className="text-xl font-bold text-green-800 text-right tabular-nums">
                        {formatRupeesSpoken(pendingWageDraft.amount)} (
                        {formatRupees(pendingWageDraft.amount)})
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {pendingPaymentDraft && (
                <div className="bg-white border-2 border-green-700/25 rounded-3xl p-5 space-y-3">
                  <p className="text-sm font-bold text-green-800">
                    గుర్తించిన చెల్లింపు వివరాలు:
                  </p>

                  <dl className="divide-y divide-green-900/10 text-base">
                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">
                        యజమాని పేరు:
                      </dt>
                      <dd className="font-bold text-[#0F2417] text-right">
                        {pendingPaymentDraft.employerName}
                      </dd>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">
                        చెల్లింపు తేదీ:
                      </dt>
                      <dd className="font-bold text-[#0F2417] text-right">
                        {pendingPaymentDraft.dateLabel || 'తేదీ చెప్పలేదు'}
                      </dd>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">
                        చెల్లింపు రకం:
                      </dt>
                      <dd className="font-bold text-green-800 text-right">
                        {getPaymentTypeLabelTelugu(
                          pendingPaymentDraft.paymentType
                        )}
                      </dd>
                    </div>

                    {pendingPaymentDraft.linkedWorkSummary && (
                      <div className="py-2 flex items-start justify-between gap-3">
                        <dt className="text-[#4B6153] font-semibold shrink-0">
                          సంబంధిత పని:
                        </dt>
                        <dd className="text-sm font-bold text-green-900 text-right">
                          {pendingPaymentDraft.linkedWorkSummary}
                        </dd>
                      </div>
                    )}

                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-[#4B6153] font-semibold">
                        అందుకున్న డబ్బు:
                      </dt>
                      <dd className="text-xl font-bold text-green-800 text-right tabular-nums">
                        {formatRupeesSpoken(pendingPaymentDraft.amount)} (
                        {formatRupees(pendingPaymentDraft.amount)})
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              <button
                type="button"
                onClick={() => void startVoiceCapture('confirm')}
                className="w-full min-h-[58px] px-5 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-md active:scale-[0.99] transition-transform"
              >
                <Mic className="w-5 h-5" aria-hidden="true" />
                <span>మాట్లాడి చెప్పండి ("అవును" / "కాదు" / "రద్దు చేయి")</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={handleConfirmYes}
                  className="min-h-[52px] px-4 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base"
                >
                  అవును
                </button>

                <button
                  type="button"
                  onClick={handleConfirmNo}
                  className="min-h-[52px] px-4 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-700/25 font-bold text-base"
                >
                  కాదు
                </button>

                <button
                  type="button"
                  onClick={handleConfirmCancel}
                  className="min-h-[52px] px-4 py-3 rounded-2xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 font-bold text-base"
                >
                  రద్దు చేయి
                </button>
              </div>
            </div>
          )}

          {step === 'answer' && (
            <div className="space-y-5">
              {(selectedQuestionScenario?.spokenTranscript ||
                lastQuestionText) && (
                <div className="bg-[#F7FAF7] border border-green-900/12 rounded-2xl p-4">
                  <p className="text-xs font-bold text-[#4B6153]">
                    మీరు అడిగిన ప్రశ్న:
                  </p>
                  <p className="text-base font-bold text-[#0F2417] mt-1">
                    "
                    {selectedQuestionScenario?.spokenTranscript ||
                      lastQuestionText}
                    "
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    partialIncompleteRecordRef.current = null;
                    unclearAttemptCountRef.current = 0;
                    setStep('ready');
                    speakAndDisplay(
                      'మళ్ళీ ఏమైనా చెప్పాలనుకుంటున్నారా? మైక్ నొక్కి మాట్లాడండి.'
                    );
                  }}
                  className="min-h-[52px] px-5 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base flex items-center justify-center gap-2"
                >
                  <Mic className="w-5 h-5" aria-hidden="true" />
                  <span>మళ్ళీ మాట్లాడండి</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onNavigateScreen('wages');
                    onClose();
                  }}
                  className="min-h-[52px] px-5 py-3 rounded-2xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 font-bold text-base"
                >
                  కూలి లెక్కలు చూడండి
                </button>
              </div>
            </div>
          )}

          {step === 'saved' && (
            <div className="py-4 text-center space-y-4">
              <div className="w-20 h-20 rounded-full bg-green-100 text-green-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-11 h-11" aria-hidden="true" />
              </div>
              <p className="text-lg font-bold text-[#0F2417]">
                {savedKind === 'wage'
                  ? 'కూలి వివరాలు నా కూలి లెక్కల్లో చేర్చాము!'
                  : savedKind === 'payment'
                    ? 'చెల్లింపు వివరాలు వచ్చిన డబ్బుల జాబితాలో చేర్చాము!'
                    : 'పని వివరాలు నా పని జాబితాలో చేర్చాము!'}
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    onNavigateScreen(
                      savedKind === 'wage'
                        ? 'wages'
                        : savedKind === 'payment'
                          ? 'payments'
                          : 'work'
                    );
                    onClose();
                  }}
                  className="min-h-[50px] px-6 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base"
                >
                  {savedKind === 'wage'
                    ? 'కూలి లెక్కలు చూడండి'
                    : savedKind === 'payment'
                      ? 'చెల్లింపులు చూడండి'
                      : 'నా పని చూడండి'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    partialIncompleteRecordRef.current = null;
                    unclearAttemptCountRef.current = 0;
                    setStep('ready');
                    setHeardTranscript('');
                    speakAndDisplay(
                      'మరొక వివరాలు చెప్పడానికి మైక్ నొక్కండి.'
                    );
                  }}
                  className="min-h-[50px] px-6 py-3 rounded-2xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 font-bold text-base"
                >
                  ఇంకో వివరాలు చెప్పండి
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
