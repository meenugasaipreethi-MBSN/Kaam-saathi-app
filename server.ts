import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  fallbackExtractTeluguTranscript,
  normalizeTeluguDigits,
  parseTeluguSpokenMoney,
  type FallbackExtractedVoiceJson,
} from './src/utils/teluguSpeechParser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

type ServerPaymentType = 'advance' | 'partial' | 'full';

interface ServerWorkRecord {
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

interface ServerWageRecord {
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

interface ServerPaymentRecord {
  id: string;
  workerId?: string;
  dateLabel: string;
  isoDate: string;
  employerName: string;
  amount: number;
  paymentType?: ServerPaymentType;
  linkedWorkRecordId?: string;
  linkedWorkSummary?: string;
  previousAmount?: number;
  updatedAt?: string;
}

interface ServerProfile {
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

const DEMO_WORK_IDS = new Set([
  'work-1',
  'work-2',
  'work-3',
  'work-4',
  'work-5',
]);
const DEMO_PAYMENT_IDS = new Set(['pay-1', 'pay-2', 'pay-3']);
const EMPTY_ID_SET = new Set<string>();

let serverWorkRecords: ServerWorkRecord[] = [];
let serverWageRecords: ServerWageRecord[] = [];
let serverPaymentRecords: ServerPaymentRecord[] = [];
const serverProfilesByWorkerId = new Map<string, ServerProfile>();

function createEmptyServerProfile(workerId: string): ServerProfile {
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

function mergeByIdNonDestructive<
  T extends { id: string; workerId?: string; updatedAt?: string },
>(existingList: T[], incomingList: T[], demoIds: Set<string>): T[] {
  const byId = new Map<string, T>();
  for (const item of existingList) {
    if (item?.id && !demoIds.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  for (const item of incomingList) {
    if (!item?.id || demoIds.has(item.id)) continue;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
      continue;
    }
    const prevTime = prev.updatedAt ? Date.parse(prev.updatedAt) : 0;
    const nextTime = item.updatedAt ? Date.parse(item.updatedAt) : 0;
    if (nextTime > prevTime) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values());
}

const TTS_MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-3.8-flash-lite-tts'] as const;
const TTS_CACHE_DIR = '/tmp/kaam-saathi-tts-cache';
const MAX_MEMORY_TTS_CACHE = 80;

interface CachedTtsAudio {
  audioBase64: string;
  mimeType: string;
}

const memoryTtsCache = new Map<string, CachedTtsAudio>();
const inFlightTtsRequests = new Map<string, Promise<CachedTtsAudio>>();
const modelCooldownUntil = new Map<string, number>();

function getTtsCacheKey(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function readTtsCache(cacheKey: string): CachedTtsAudio | null {
  const inMem = memoryTtsCache.get(cacheKey);
  if (inMem) {
    return inMem;
  }
  try {
    const filePath = path.join(TTS_CACHE_DIR, `${cacheKey}.json`);
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(
        fs.readFileSync(filePath, 'utf8')
      ) as CachedTtsAudio;
      if (parsed?.audioBase64) {
        if (memoryTtsCache.size >= MAX_MEMORY_TTS_CACHE) {
          const oldest = memoryTtsCache.keys().next().value;
          if (oldest) memoryTtsCache.delete(oldest);
        }
        memoryTtsCache.set(cacheKey, parsed);
        return parsed;
      }
    }
  } catch {
    // Ignore disk cache read errors
  }
  return null;
}

function writeTtsCache(cacheKey: string, entry: CachedTtsAudio): void {
  if (memoryTtsCache.size >= MAX_MEMORY_TTS_CACHE) {
    const oldest = memoryTtsCache.keys().next().value;
    if (oldest) memoryTtsCache.delete(oldest);
  }
  memoryTtsCache.set(cacheKey, entry);
  try {
    fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(TTS_CACHE_DIR, `${cacheKey}.json`),
      JSON.stringify(entry)
    );
  } catch {
    // Ignore disk cache write errors
  }
}

function isQuotaError(err: unknown): boolean {
  const errObj = err as { status?: number; message?: string };
  if (errObj?.status === 429) return true;
  const msg = typeof errObj?.message === 'string' ? errObj.message : '';
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
}

function extractRetryDelayMs(err: unknown): number {
  const errObj = err as { message?: string };
  const msg = typeof errObj?.message === 'string' ? errObj.message : '';
  const match = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/);
  if (match) {
    const seconds = Number(match[1]);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 60 * 60 * 1000);
    }
  }
  return 10 * 60 * 1000;
}

function wrapPcmAsWavBase64(pcmBase64: string, sampleRate: number = 24000): string {
  const pcmBuffer = Buffer.from(pcmBase64, 'base64');
  // Already has a RIFF/WAVE header
  if (
    pcmBuffer.length >= 12 &&
    pcmBuffer.toString('ascii', 0, 4) === 'RIFF' &&
    pcmBuffer.toString('ascii', 8, 12) === 'WAVE'
  ) {
    return pcmBase64;
  }

  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);

  return Buffer.concat([header, pcmBuffer]).toString('base64');
}

async function generateTeluguSpeechAudio(
  rawText: string
): Promise<CachedTtsAudio> {
  const now = Date.now();
  let lastError: unknown = null;

  const styledPrompt = `Speak warmly, patiently, and clearly in natural everyday rural Telugu (female voice, unhurried pace with gentle pauses; pronounce every number, date, village, and person name in Telugu only):\n${rawText}`;

  for (const model of TTS_MODELS) {
    const blockedUntil = modelCooldownUntil.get(model) ?? 0;
    if (blockedUntil > now) {
      continue;
    }

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [{ text: styledPrompt }],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: 'Kore',
                },
              },
            },
          },
        }),
        20000,
        model
      );

      const inlineData =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;

      if (base64Audio) {
        const rawMime = (inlineData?.mimeType || '').toLowerCase();
        const isPlayableCompressedOrWav =
          rawMime.includes('audio/wav') ||
          rawMime.includes('audio/x-wav') ||
          rawMime.includes('audio/mpeg') ||
          rawMime.includes('audio/mp3') ||
          rawMime.includes('audio/ogg');

        if (isPlayableCompressedOrWav) {
          return {
            audioBase64: base64Audio,
            mimeType: inlineData?.mimeType || 'audio/wav',
          };
        }

        const rateMatch = rawMime.match(/rate=(\d+)/);
        const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
        return {
          audioBase64: wrapPcmAsWavBase64(base64Audio, sampleRate),
          mimeType: 'audio/wav',
        };
      }
      lastError = new Error('Empty audio payload from TTS model');
    } catch (error: unknown) {
      lastError = error;
      if (isQuotaError(error)) {
        const delayMs = extractRetryDelayMs(error);
        modelCooldownUntil.set(model, Date.now() + delayMs);
        console.warn(
          `TTS quota reached for ${model}; cooling down for ${Math.round(delayMs / 1000)}s.`
        );
        continue;
      }
      if (isFallbackableError(error)) {
        modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1000);
        continue;
      }
      throw error;
    }
  }

  if (lastError) {
    throw lastError;
  }

  const quotaErr = new Error('RESOURCE_EXHAUSTED: All TTS models on cooldown') as Error & {
    status?: number;
  };
  quotaErr.status = 429;
  throw quotaErr;
}

function classifyConfirmationKeyword(
  transcript: string
): 'confirm' | 'reject' | 'cancel' | null {
  const cleaned = transcript.trim().replace(/[।.!?,"']/g, ' ');
  if (!cleaned) return null;

  const cancelPatterns = ['రద్దు', 'వద్దు', 'ఆపేయ', 'ఆపు', 'cancel'];
  if (cancelPatterns.some((word) => cleaned.includes(word))) {
    return 'cancel';
  }

  const rejectPatterns = ['కాదు', 'మార్చు', 'మార్చ', 'తప్పు', 'మళ్ళీ చెప్తా'];
  if (rejectPatterns.some((word) => cleaned.includes(word))) {
    return 'reject';
  }

  const confirmPatterns = ['అవును', 'అవునండి', 'సరే', 'ఓకే', 'నమోదు చేయి', 'నమోదు చేయండి'];
  if (confirmPatterns.some((word) => cleaned.includes(word))) {
    return 'confirm';
  }

  return null;
}

function isFallbackableError(err: unknown): boolean {
  const errObj = err as { status?: number; message?: string; name?: string };
  if (
    errObj?.status === 503 ||
    errObj?.status === 502 ||
    errObj?.status === 500 ||
    errObj?.status === 429 ||
    errObj?.status === 404 ||
    errObj?.status === 504
  ) {
    return true;
  }
  const msg = typeof errObj?.message === 'string' ? errObj.message : '';
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('404') ||
    msg.includes('NOT_FOUND') ||
    msg.includes('timed out') ||
    msg.includes('fetch failed') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT')
  );
}

function parseJsonObjectSafe<T extends Record<string, unknown>>(raw: string): T {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!stripped) return {} as T;
  try {
    return JSON.parse(stripped) as T;
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(stripped.slice(start, end + 1)) as T;
      } catch {
        return {} as T;
      }
    }
    return {} as T;
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${ms}ms`) as Error & {
            status?: number;
          };
          err.status = 504;
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithModelFallback(
  models: readonly string[],
  buildRequest: (model: string) => Parameters<typeof ai.models.generateContent>[0],
  timeoutMs: number = 12000
) {
  let lastError: unknown = null;
  const now = Date.now();
  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    const cooldownUntil = modelCooldownUntil.get(model) ?? 0;
    if (cooldownUntil > now && i < models.length - 1) {
      continue;
    }

    try {
      return await withTimeout(
        ai.models.generateContent(buildRequest(model)),
        timeoutMs,
        model
      );
    } catch (error: unknown) {
      lastError = error;
      if (isFallbackableError(error)) {
        const errObj = error as { status?: number; message?: string };
        const isNotFound =
          errObj?.status === 404 || (errObj?.message || '').includes('404');
        modelCooldownUntil.set(
          model,
          Date.now() + (isNotFound ? 60 * 60 * 1000 : 3 * 60 * 1000)
        );
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

function normalizeAudioMimeType(mimeType: string): string {
  const base = mimeType.split(';')[0].trim().toLowerCase();
  if (!base) return 'audio/webm';
  if (base === 'video/webm') return 'audio/webm';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/x-m4a' || base === 'audio/m4a' || base === 'video/mp4') {
    return 'audio/mp4';
  }
  if (base === 'audio/mp3' || base === 'audio/mpeg3') return 'audio/mpeg';
  return base;
}

function cleanTranscribedText(raw: string): string {
  const cleaned = raw.trim().replace(/^["'`]+|["'`]+$/g, '').trim();
  if (
    !cleaned ||
    /^[.\-_,!?\s।]+$/.test(cleaned) ||
    /^\[?(?:silent|silence|inaudible|no\s*speech)\]?$/i.test(cleaned)
  ) {
    return '';
  }
  return cleaned;
}

async function transcribeTeluguAudio(
  audioBase64: string,
  mimeType: string
): Promise<string> {
  const cleanMimeType = normalizeAudioMimeType(mimeType);
  const sttModels = [
    'gemini-2.5-flash',
    'gemini-3.5-transcribe',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ] as const;

  const sttPrompt =
    'Listen carefully to this Telugu voice recording from a worker on a mobile phone (Telangana, Rayalaseema, or Coastal Andhra accents, e.g., ఇయ్యాల, ఇవాళ, ఇచ్చిండు, ఇచ్చింది, పైసలు, దినం, ఆరొందలు, మూడొందలు, అడ్వాన్స్). Transcribe every spoken word faithfully into Telugu script from start to finish, preserving employer names, village names, dates, work types, and rupee numbers. Output ONLY the spoken Telugu words with no explanation. If there is no audible speech at all, output SILENT.';

  let lastError: unknown = null;
  let gotModelResponse = false;
  const now = Date.now();

  for (let i = 0; i < sttModels.length; i += 1) {
    const model = sttModels[i];
    const cooldownUntil = modelCooldownUntil.get(model) ?? 0;
    if (cooldownUntil > now && i < sttModels.length - 1) {
      continue;
    }

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMimeType,
                    data: audioBase64,
                  },
                },
                {
                  text: sttPrompt,
                },
              ],
            },
          ],
        }),
        20000,
        model
      );
      gotModelResponse = true;
      const rawText = response.text ?? '';
      const candidate = cleanTranscribedText(rawText);
      if (candidate) {
        return candidate;
      }
      console.warn(
        `STT returned empty transcript on ${model} for mime=${cleanMimeType}, bytes=${audioBase64.length}, finishReason=${response.candidates?.[0]?.finishReason ?? 'unknown'}`
      );
      continue;
    } catch (error: unknown) {
      lastError = error;
      const errObj = error as { status?: number; message?: string };
      console.warn(`STT error on ${model} (${cleanMimeType}):`, errObj?.status, errObj?.message ?? error);
      if (isFallbackableError(error)) {
        const isNotFound =
          errObj?.status === 404 || (errObj?.message || '').includes('404');
        modelCooldownUntil.set(
          model,
          Date.now() + (isNotFound ? 60 * 60 * 1000 : 3 * 60 * 1000)
        );
        continue;
      }
      throw error;
    }
  }

  if (!gotModelResponse && lastError) {
    throw lastError;
  }

  return '';
}

async function classifyConfirmationWithGemini(
  transcript: string
): Promise<'confirm' | 'reject' | 'cancel' | 'unknown'> {
  const quick = classifyConfirmationKeyword(transcript);
  if (quick) return quick;

  const response = await generateWithModelFallback(
    ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
    (model) => ({
      model,
      contents: `The user was asked in Telugu whether to save their extracted record ("ఈ వివరాలు నమోదు చేయనా?").
They responded: "${transcript}"
Classify their intent strictly:
- "confirm": they said yes / అవును / సరే / నమోదు చేయండి / ఉంచు
- "reject": they said no / కాదు / మార్చు / తప్పు / want to repeat or correct details
- "cancel": they said రద్దు చేయి / వద్దు / ఆపు / cancel recording
- "unknown": unclear or unrelated speech.`,
      config: {
        ...(model === 'gemini-2.5-flash'
          ? { thinkingConfig: { thinkingBudget: 0 } }
          : model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: {
              type: Type.STRING,
              enum: ['confirm', 'reject', 'cancel', 'unknown'],
            },
          },
          required: ['intent'],
        },
      },
    })
  );

  try {
    const parsed = parseJsonObjectSafe<{
      intent?: 'confirm' | 'reject' | 'cancel' | 'unknown';
    }>(response.text ?? '{}');
    return parsed.intent ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function buildMissingFieldPromptTelugu(
  intent: 'work_record' | 'wage_record' | 'payment_record',
  missingFields: string[],
  understood?: {
    employerName?: string;
    dateLabel?: string;
    amount?: number;
  }
): string {
  const labels: Record<string, string> = {
    date: 'ఏ రోజు చేశారో (తేదీ)',
    employerName: 'యజమాని పేరు',
    wageAmount: 'కూలి మొత్తం',
    amount: 'డబ్బు మొత్తం',
  };
  const parts = missingFields.map((f) => labels[f] || f).filter(Boolean);
  if (parts.length === 0) {
    return 'క్షమించండి, మీ మాట నాకు పూర్తిగా వినిపించలేదు. మళ్ళీ చెప్పండి.';
  }

  const knownPieces: string[] = [];
  if (understood?.dateLabel) knownPieces.push(understood.dateLabel);
  if (understood?.employerName) {
    knownPieces.push(`${understood.employerName} గారు`);
  }
  if (understood?.amount && understood.amount > 0) {
    knownPieces.push(`${understood.amount} రూపాయలు`);
  }

  const prefix =
    knownPieces.length > 0
      ? `${knownPieces.join(', ')} గుర్తించాము. `
      : '';

  if (parts.length === 1) {
    return `${prefix}దయచేసి ${parts[0]} మాత్రమే స్పష్టంగా చెప్పండి.`;
  }

  if (intent === 'payment_record') {
    return `${prefix}${parts.join(', ')} వివరాలు మాత్రమే మళ్ళీ స్పష్టంగా చెప్పండి.`;
  }
  if (intent === 'wage_record') {
    return `${prefix}${parts.join(', ')} వివరాలు మాత్రమే మళ్ళీ స్పష్టంగా చెప్పండి.`;
  }
  return `${prefix}${parts.join(', ')} వివరాలు మాత్రమే మళ్ళీ చెప్పండి.`;
}

async function extractVoiceFromTeluguTranscript(
  transcript: string,
  todayIso: string,
  mode: string = 'general',
  existingRecord?: Record<string, unknown> | null
) {
  const cleaned = normalizeTeluguDigits(transcript.trim());
  if (!cleaned || cleaned.length < 2) {
    return {
      status: 'unclear' as const,
      transcript: cleaned,
      clarificationPromptTelugu:
        'మీ మాట సరిగా వినిపించలేదు. మైక్ నొక్కి మళ్ళీ చెప్పండి.',
    };
  }

  const existingContext = existingRecord
    ? `\nThe worker is either correcting or completing a partial record (mode=${mode}): ${JSON.stringify(
        existingRecord
      )}. Preserve unchanged fields from that record when the user only repeats a missing piece (like only an amount or only an employer name) or corrects one field; override any field newly spoken.`
    : `\nCurrent screen/mode hint: ${mode}.`;

  const [yr, mo, dy] = todayIso.split('-').map(Number);
  const baseDateUtc = new Date(Date.UTC(yr, (mo || 1) - 1, dy || 1));
  const yesterdayIso = new Date(baseDateUtc.getTime() - 86400000)
    .toISOString()
    .slice(0, 10);
  const dayBeforeIso = new Date(baseDateUtc.getTime() - 2 * 86400000)
    .toISOString()
    .slice(0, 10);

  const prompt = `You are a Telugu daily-wage assistant understanding fast, natural rural spoken Telugu across Telangana, Rayalaseema, and Coastal Andhra dialects.
Today's local date (ISO YYYY-MM-DD) is: ${todayIso}.
Yesterday's date is: ${yesterdayIso}.
Day-before-yesterday's date is: ${dayBeforeIso}.

Regional & colloquial equivalents to understand naturally:
- Today: ఈరోజు / ఇయ్యాల / ఇవాళ / ఈనాడు / నేడు -> ${todayIso}, label "ఈరోజు తేదీ"
- Yesterday: నిన్న / నిన్నటి -> ${yesterdayIso}, label "నిన్న"
- Day before yesterday: మొన్న / మొన్నటి -> ${dayBeforeIso}, label "మొన్న"
- Colloquial rupee numbers: ఆరొందలు (600), ఐదొందలు (500), మూడొందలు (300), నాలుగొందలు (400), రెండొందలు (200), ఏడొందలు (700), వెయ్యి ఐదు వందలు / పదిహేను వందలు (1500), రెండు వేలు (2000), పైసలు/డబ్బులు = రూపాయలు.
- Verbs: ఇచ్చిండు/ఇచ్చేశాడు = ఇచ్చాడు; చేసిన/చేసినా = చేశాను; దినం = రోజు.

Analyze this spoken Telugu transcript from a worker (handle fast speech, compressed words, or natural pauses gracefully):
"${cleaned}"
${existingContext}

STRICT CLASSIFICATION & EXTRACTION RULES:
1. "unclear": ONLY when speech is gibberish, noise, or completely unintelligible fragments. NEVER mark valid fast Telugu speech as unclear.
2. "question": Worker is asking a question about wages/payments/balances:
   - "employer_balance": Asking how much a specific employer owes (e.g. "రమేష్ ఇంకా నాకు ఎంత డబ్బు ఇవ్వాలి?"). Put employer name in targetEmployerName (strip గారు/గారి/దగ్గర).
   - "monthly_earned": Asking how much earned this month (e.g. "ఈ నెల నేను ఎంత సంపాదించాను?").
   - "today_received": Asking how much money received today (e.g. "ఈరోజు నాకు ఎంత డబ్బు వచ్చింది?").
   - "all_pending_employers": Asking who owes money (e.g. "ఎవరెవరి దగ్గర నాకు డబ్బులు రావాలి?").
   - "pending_balance": General question asking total pending money (e.g. "నాకు ఇంకా ఎంత డబ్బు రావాలి?").
3. "wage_record": Worker states wage owed/earned without full field-work details OR explicitly records wage due (e.g. "రమేష్ దగ్గర చేసిన పనికి 600 రూపాయలు కూలి రావాలి", or mode is add_wage/correct_wage).
   - Extract employerName (strip గారు/దగ్గర/నుండి), wageAmount (number in rupees; 0 if not mentioned), workType (if mentioned, else ""), dateLabel & isoDate (ONLY if a date was spoken, else "").
4. "payment_record": Worker states money received, advance taken, partial payment, or full payment (e.g. "రమేష్ ఈరోజు నాకు 300 రూపాయలు ఇచ్చాడు", "రమేష్ దగ్గర 500 అడ్వాన్స్ తీసుకున్నాను", "రమేష్ మొత్తం డబ్బు పూర్తిగా ఇచ్చాడు", or mode is add_payment/correct_payment).
   - Extract employerName (strip గారు/దగ్గర/నుండి), wageAmount (rupee amount received; 0 if not mentioned), dateLabel & isoDate (if spoken, else ""), paymentType ("advance" | "full" | "partial").
5. "work_record": Worker describes work done (e.g. "ఈరోజు రమేష్ దగ్గర బుక్కరాయసముద్రంలో వ్యవసాయ పని చేశాను. కూలి 600 రూపాయలు." or mode is add_work/correct_work).
   - Extract isoDate, dateLabel, employerName, village (strip లో), mandal, district, workType, wageAmount, workingDays.

NEVER guess or invent missing dates, employer names, or rupee amounts! If not spoken (and not carried from existingRecord), return "" or 0.`;

  const runRuleBasedFallback = (): FallbackExtractedVoiceJson =>
    fallbackExtractTeluguTranscript({
      transcript: cleaned,
      todayIso,
      yesterdayIso,
      dayBeforeIso,
      mode,
      existingRecord,
    });

  let parsed: FallbackExtractedVoiceJson = {};
  try {
    const response = await generateWithModelFallback(
      ['gemini-2.5-flash', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
      (model) => ({
        model,
        contents: prompt,
        config: {
          ...(model === 'gemini-2.5-flash'
            ? { thinkingConfig: { thinkingBudget: 0 } }
            : model === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: {
                type: Type.STRING,
                enum: [
                  'work_record',
                  'wage_record',
                  'payment_record',
                  'question',
                  'unclear',
                ],
                description: 'Primary user intent.',
              },
              questionKind: {
                type: Type.STRING,
                enum: [
                  'employer_balance',
                  'monthly_earned',
                  'today_received',
                  'all_pending_employers',
                  'pending_balance',
                ],
              },
              targetEmployerName: {
                type: Type.STRING,
                description:
                  'Employer name if asking employer_balance question, else empty string.',
              },
              dateLabel: {
                type: Type.STRING,
                description:
                  'Display Telugu date label ("ఈరోజు తేదీ" if today), or empty string if no date was mentioned.',
              },
              isoDate: {
                type: Type.STRING,
                description:
                  'YYYY-MM-DD date resolved from spoken text, or empty string if no date was mentioned.',
              },
              employerName: {
                type: Type.STRING,
                description: 'Employer name if spoken, else empty string.',
              },
              village: {
                type: Type.STRING,
                description:
                  'Village name in nominative Telugu form if spoken, else empty string.',
              },
              mandal: {
                type: Type.STRING,
                description: 'Mandal name if spoken, else empty string.',
              },
              district: {
                type: Type.STRING,
                description: 'District name if spoken, else empty string.',
              },
              workType: {
                type: Type.STRING,
                description: 'Type of work done if spoken, else empty string.',
              },
              wageAmount: {
                type: Type.NUMBER,
                description:
                  'Rupee amount for wage or payment (e.g. "600 రూపాయలు" or "ఆరొందలు" -> 600). Return 0 ONLY if no amount was spoken.',
              },
              workingDays: {
                type: Type.INTEGER,
                description:
                  'Number of working days ONLY if explicitly spoken. Otherwise return 0.',
              },
              paymentType: {
                type: Type.STRING,
                enum: ['advance', 'partial', 'full'],
                description:
                  'Payment classification when intent is payment_record.',
              },
            },
            required: ['intent'],
          },
        },
      }),
      18000
    );
    parsed = parseJsonObjectSafe<FallbackExtractedVoiceJson>(response.text ?? '{}');
  } catch {
    parsed = runRuleBasedFallback();
  }

  if (!parsed.intent) {
    parsed = runRuleBasedFallback();
  }

  if (parsed.intent === 'unclear') {
    const ruleRetry = runRuleBasedFallback();
    if (ruleRetry.intent && ruleRetry.intent !== 'unclear') {
      parsed = ruleRetry;
    }
  }

  if (parsed.intent === 'unclear') {
    return {
      status: 'unclear' as const,
      intent: 'unclear' as const,
      transcript: cleaned,
      clarificationPromptTelugu:
        'మీ మాట పూర్తిగా వినిపించలేదు. మైక్ నొక్కి మళ్ళీ చెప్పండి.',
    };
  }

  if (parsed.intent === 'question') {
    return {
      status: 'question' as const,
      intent: 'question' as const,
      transcript: cleaned,
      questionKind: parsed.questionKind || 'pending_balance',
      targetEmployerName: (parsed.targetEmployerName || '').trim(),
    };
  }

  const ruleSupplements = runRuleBasedFallback();
  if (!parsed.employerName?.trim() && ruleSupplements.employerName) {
    parsed.employerName = ruleSupplements.employerName;
  }
  if (!parsed.dateLabel?.trim() && ruleSupplements.dateLabel) {
    parsed.dateLabel = ruleSupplements.dateLabel;
  }
  if (!parsed.isoDate?.trim() && ruleSupplements.isoDate) {
    parsed.isoDate = ruleSupplements.isoDate;
  }

  const spokenFallbackAmount = parseTeluguSpokenMoney(cleaned);
  const geminiAmount =
    typeof parsed.wageAmount === 'number' &&
    Number.isFinite(parsed.wageAmount) &&
    parsed.wageAmount > 0
      ? Math.round(parsed.wageAmount)
      : 0;
  const parsedAmount =
    geminiAmount > 0 ? geminiAmount : spokenFallbackAmount;

  if (parsed.intent === 'wage_record') {
    const existingWageAmt =
      typeof existingRecord?.amount === 'number' && existingRecord.amount > 0
        ? Math.round(existingRecord.amount)
        : 0;
    const wageDraft = {
      dateLabel: (
        parsed.dateLabel ||
        (typeof existingRecord?.dateLabel === 'string'
          ? existingRecord.dateLabel
          : '')
      ).trim(),
      isoDate: (
        parsed.isoDate ||
        (typeof existingRecord?.isoDate === 'string'
          ? existingRecord.isoDate
          : '')
      ).trim(),
      employerName: (
        parsed.employerName ||
        (typeof existingRecord?.employerName === 'string'
          ? existingRecord.employerName
          : '')
      ).trim(),
      workType: (
        parsed.workType ||
        (typeof existingRecord?.workType === 'string'
          ? existingRecord.workType
          : '')
      ).trim(),
      amount: parsedAmount > 0 ? parsedAmount : existingWageAmt,
    };

    const missingFields: string[] = [];
    if (!wageDraft.employerName) missingFields.push('employerName');
    if (!(wageDraft.amount > 0)) missingFields.push('wageAmount');

    if (missingFields.length > 0) {
      return {
        status: 'incomplete' as const,
        intent: 'wage_record' as const,
        transcript: cleaned,
        wageDraft,
        missingFields,
        clarificationPromptTelugu: buildMissingFieldPromptTelugu(
          'wage_record',
          missingFields,
          {
            employerName: wageDraft.employerName,
            dateLabel: wageDraft.dateLabel,
            amount: wageDraft.amount,
          }
        ),
      };
    }

    return {
      status: 'complete' as const,
      intent: 'wage_record' as const,
      transcript: cleaned,
      wageDraft,
    };
  }

  if (parsed.intent === 'payment_record') {
    const existingPayAmt =
      typeof existingRecord?.amount === 'number' && existingRecord.amount > 0
        ? Math.round(existingRecord.amount)
        : 0;
    const paymentDraft = {
      dateLabel: (
        parsed.dateLabel ||
        (typeof existingRecord?.dateLabel === 'string'
          ? existingRecord.dateLabel
          : '')
      ).trim(),
      isoDate: (
        parsed.isoDate ||
        (typeof existingRecord?.isoDate === 'string'
          ? existingRecord.isoDate
          : '')
      ).trim(),
      employerName: (
        parsed.employerName ||
        (typeof existingRecord?.employerName === 'string'
          ? existingRecord.employerName
          : '')
      ).trim(),
      amount: parsedAmount > 0 ? parsedAmount : existingPayAmt,
      paymentType:
        parsed.paymentType ||
        (existingRecord?.paymentType === 'advance' ||
        existingRecord?.paymentType === 'full' ||
        existingRecord?.paymentType === 'partial'
          ? (existingRecord.paymentType as ServerPaymentType)
          : 'partial'),
    };

    const missingFields: string[] = [];
    if (!paymentDraft.employerName) missingFields.push('employerName');
    if (!(paymentDraft.amount > 0)) missingFields.push('amount');

    if (missingFields.length > 0) {
      return {
        status: 'incomplete' as const,
        intent: 'payment_record' as const,
        transcript: cleaned,
        paymentDraft,
        missingFields,
        clarificationPromptTelugu: buildMissingFieldPromptTelugu(
          'payment_record',
          missingFields,
          {
            employerName: paymentDraft.employerName,
            dateLabel: paymentDraft.dateLabel,
            amount: paymentDraft.amount,
          }
        ),
      };
    }

    return {
      status: 'complete' as const,
      intent: 'payment_record' as const,
      transcript: cleaned,
      paymentDraft,
    };
  }

  const existingWorkWage =
    typeof existingRecord?.wageAmount === 'number' && existingRecord.wageAmount > 0
      ? Math.round(existingRecord.wageAmount)
      : 0;

  const draft = {
    dateLabel: (
      parsed.dateLabel ||
      (typeof existingRecord?.dateLabel === 'string'
        ? existingRecord.dateLabel
        : '')
    ).trim(),
    isoDate: (
      parsed.isoDate ||
      (typeof existingRecord?.isoDate === 'string'
        ? existingRecord.isoDate
        : '')
    ).trim(),
    employerName: (
      parsed.employerName ||
      (typeof existingRecord?.employerName === 'string'
        ? existingRecord.employerName
        : '')
    ).trim(),
    village: (
      parsed.village ||
      (typeof existingRecord?.village === 'string'
        ? existingRecord.village
        : '')
    ).trim(),
    mandal: (
      parsed.mandal ||
      (typeof existingRecord?.mandal === 'string' ? existingRecord.mandal : '')
    ).trim(),
    district: (
      parsed.district ||
      (typeof existingRecord?.district === 'string'
        ? existingRecord.district
        : '')
    ).trim(),
    workType: (
      parsed.workType ||
      (typeof existingRecord?.workType === 'string'
        ? existingRecord.workType
        : '')
    ).trim(),
    wageAmount: parsedAmount > 0 ? parsedAmount : existingWorkWage,
    workingDays:
      typeof parsed.workingDays === 'number' &&
      Number.isFinite(parsed.workingDays) &&
      parsed.workingDays > 0
        ? Math.round(parsed.workingDays)
        : typeof existingRecord?.workingDays === 'number' &&
            existingRecord.workingDays > 0
          ? Math.round(existingRecord.workingDays)
          : undefined,
  };

  const missingFields: string[] = [];
  if (!draft.isoDate || !draft.dateLabel) missingFields.push('date');
  if (!draft.employerName) missingFields.push('employerName');
  if (!(draft.wageAmount > 0)) missingFields.push('wageAmount');

  if (missingFields.length > 0) {
    return {
      status: 'incomplete' as const,
      intent: 'work_record' as const,
      transcript: cleaned,
      draft,
      missingFields,
      clarificationPromptTelugu: buildMissingFieldPromptTelugu(
        'work_record',
        missingFields,
        {
          employerName: draft.employerName,
          dateLabel: draft.dateLabel,
          amount: draft.wageAmount,
        }
      ),
    };
  }

  return {
    status: 'complete' as const,
    intent: 'work_record' as const,
    transcript: cleaned,
    draft,
  };
}

const app = express();
app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      serverTimestamp: new Date().toISOString(),
    });
  });

  app.get('/api/records', (req, res) => {
    const workerId =
      typeof req.query?.workerId === 'string' && req.query.workerId.trim()
        ? req.query.workerId.trim()
        : 'worker-default';
    const profile =
      serverProfilesByWorkerId.get(workerId) ??
      createEmptyServerProfile(workerId);

    res.json({
      workRecords: serverWorkRecords.filter(
        (r) => !r.workerId || r.workerId === workerId
      ),
      wageRecords: serverWageRecords.filter(
        (r) => !r.workerId || r.workerId === workerId
      ),
      paymentRecords: serverPaymentRecords.filter(
        (r) => !r.workerId || r.workerId === workerId
      ),
      profile,
      serverTimestamp: new Date().toISOString(),
    });
  });

  app.post('/api/records/sync', (req, res) => {
    const incomingProfile =
      req.body?.profile && typeof req.body.profile === 'object'
        ? (req.body.profile as Partial<ServerProfile>)
        : null;
    const workerId =
      typeof incomingProfile?.workerId === 'string' &&
      incomingProfile.workerId.trim()
        ? incomingProfile.workerId.trim()
        : 'worker-default';

    const incomingWork = Array.isArray(req.body?.workRecords)
      ? (req.body.workRecords as ServerWorkRecord[]).map((item) => ({
          ...item,
          workerId: item.workerId || workerId,
        }))
      : [];
    const incomingWages = Array.isArray(req.body?.wageRecords)
      ? (req.body.wageRecords as ServerWageRecord[]).map((item) => ({
          ...item,
          workerId: item.workerId || workerId,
        }))
      : [];
    const incomingPayments = Array.isArray(req.body?.paymentRecords)
      ? (req.body.paymentRecords as ServerPaymentRecord[]).map((item) => ({
          ...item,
          workerId: item.workerId || workerId,
        }))
      : [];

    serverWorkRecords = mergeByIdNonDestructive(
      serverWorkRecords,
      incomingWork,
      DEMO_WORK_IDS
    );
    serverWageRecords = mergeByIdNonDestructive(
      serverWageRecords,
      incomingWages,
      EMPTY_ID_SET
    );
    serverPaymentRecords = mergeByIdNonDestructive(
      serverPaymentRecords,
      incomingPayments,
      DEMO_PAYMENT_IDS
    );

    const existingProfile =
      serverProfilesByWorkerId.get(workerId) ??
      createEmptyServerProfile(workerId);
    const mergedProfile: ServerProfile = incomingProfile
      ? { ...existingProfile, ...incomingProfile, workerId }
      : existingProfile;
    serverProfilesByWorkerId.set(workerId, mergedProfile);

    res.json({
      workRecords: serverWorkRecords.filter((r) => r.workerId === workerId),
      wageRecords: serverWageRecords.filter((r) => r.workerId === workerId),
      paymentRecords: serverPaymentRecords.filter(
        (r) => r.workerId === workerId
      ),
      profile: mergedProfile,
      serverTimestamp: new Date().toISOString(),
    });
  });

  app.post('/api/records/reset', (req, res) => {
    const rawWorkerId =
      typeof req.body?.workerId === 'string' && req.body.workerId.trim()
        ? req.body.workerId.trim()
        : 'worker-default';

    const matchesTargetWorker = (recordWorkerId?: string) => {
      if (recordWorkerId === rawWorkerId) return true;
      if (rawWorkerId === 'worker-default' && !recordWorkerId) return true;
      return false;
    };

    serverWorkRecords = serverWorkRecords.filter(
      (r) => !matchesTargetWorker(r.workerId)
    );
    serverWageRecords = serverWageRecords.filter(
      (r) => !matchesTargetWorker(r.workerId)
    );
    serverPaymentRecords = serverPaymentRecords.filter(
      (r) => !matchesTargetWorker(r.workerId)
    );
    serverProfilesByWorkerId.delete(rawWorkerId);

    res.json({
      ok: true,
      clearedWorkerId: rawWorkerId,
      serverTimestamp: new Date().toISOString(),
    });
  });



  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!rawText) {
      res.status(400).json({ error: 'మాట్లాడాల్సిన తెలుగు వాక్యం లేదు.' });
      return;
    }

    if (rawText.length > 1200) {
      res.status(400).json({ error: 'వాక్యం చాలా పెద్దదిగా ఉంది.' });
      return;
    }

    const cacheKey = getTtsCacheKey(rawText);
    const cached = readTtsCache(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'తెలుగు వాయిస్ సేవకు API కీ సిద్ధంగా లేదు.',
      });
      return;
    }

    try {
      let pending = inFlightTtsRequests.get(cacheKey);
      if (!pending) {
        pending = generateTeluguSpeechAudio(rawText).finally(() => {
          inFlightTtsRequests.delete(cacheKey);
        });
        inFlightTtsRequests.set(cacheKey, pending);
      }

      const generated = await pending;
      writeTtsCache(cacheKey, generated);
      res.json(generated);
    } catch (error: unknown) {
      if (isQuotaError(error)) {
        const maxCooldown = Math.max(
          ...TTS_MODELS.map((m) => modelCooldownUntil.get(m) ?? 0),
          Date.now() + 60_000
        );
        const retryAfterSeconds = Math.max(
          60,
          Math.ceil((maxCooldown - Date.now()) / 1000)
        );
        res.status(429).json({
          code: 'QUOTA_EXHAUSTED',
          retryAfterSeconds,
          error:
            'ఈ రోజుకు వాయిస్ సేవ పరిమితి పూర్తయింది. దయచేసి తెరపై ఉన్న తెలుగు సమాచారం చదవండి.',
        });
        return;
      }

      const errObj = error as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' ? errObj.status : 502;
      console.warn('TTS generation failed:', status, errObj?.message ?? error);
      res.status(status).json({
        error: 'తెలుగు మాటలు వినిపించడంలో సమస్య వచ్చింది.',
      });
    }
  });

  app.post('/api/voice/work-from-audio', async (req, res) => {
    const audioBase64 =
      typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const mimeType =
      typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
        ? req.body.mimeType.trim()
        : 'audio/webm';
    const todayIso =
      typeof req.body?.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.todayIso)
        ? req.body.todayIso
        : new Date().toISOString().slice(0, 10);
    const step = req.body?.step === 'confirm' ? 'confirm' : 'record';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'general';
    const existingRecord =
      req.body?.existingRecord && typeof req.body.existingRecord === 'object'
        ? (req.body.existingRecord as Record<string, unknown>)
        : null;

    if (!audioBase64) {
      res.status(400).json({ error: 'ఆడియో రికార్డ్ కాలేదు. దయచేసి మళ్ళీ మాట్లాడండి.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({ error: 'వాయిస్ సేవకు API కీ సిద్ధంగా లేదు.' });
      return;
    }

    try {
      const transcript = await transcribeTeluguAudio(audioBase64, mimeType);
      if (!transcript) {
        res.json({
          status: 'unclear',
          transcript: '',
          clarificationPromptTelugu:
            'క్షమించండి, మీ మాట నాకు స్పష్టంగా వినిపించలేదు. దయచేసి కొంచెం నెమ్మదిగా మళ్ళీ చెప్పండి.',
        });
        return;
      }

      if (step === 'confirm') {
        const intent = await classifyConfirmationWithGemini(transcript);
        res.json({
          status: 'confirmation',
          transcript,
          confirmationIntent: intent,
        });
        return;
      }

      const result = await extractVoiceFromTeluguTranscript(
        transcript,
        todayIso,
        mode,
        existingRecord
      );
      res.json(result);
    } catch (error: unknown) {
      if (isQuotaError(error)) {
        res.status(429).json({
          code: 'QUOTA_EXHAUSTED',
          error: 'వాయిస్ సేవ పరిమితి పూర్తయింది. దయచేసి కొద్దిసేపు తర్వాత మళ్ళీ ప్రయత్నించండి.',
        });
        return;
      }
      const errObj = error as { status?: number; message?: string };
      console.warn('Voice work-from-audio error:', errObj?.status, errObj?.message ?? error);
      res.status(502).json({
        error: 'మీ మాట అర్థం చేసుకోవడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ చెప్పండి.',
      });
    }
  });

  app.post('/api/voice/parse-work', async (req, res) => {
    const transcript =
      typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    const todayIso =
      typeof req.body?.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.todayIso)
        ? req.body.todayIso
        : new Date().toISOString().slice(0, 10);
    const step = req.body?.step === 'confirm' ? 'confirm' : 'record';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'general';
    const existingRecord =
      req.body?.existingRecord && typeof req.body.existingRecord === 'object'
        ? (req.body.existingRecord as Record<string, unknown>)
        : null;

    if (!transcript) {
      res.json({
        status: 'unclear',
        transcript: '',
        clarificationPromptTelugu:
          'క్షమించండి, మీ మాట నాకు స్పష్టంగా వినిపించలేదు. దయచేసి కొంచెం నెమ్మదిగా మళ్ళీ చెప్పండి.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({ error: 'వాయిస్ సేవకు API కీ సిద్ధంగా లేదు.' });
      return;
    }

    try {
      if (step === 'confirm') {
        const intent = await classifyConfirmationWithGemini(transcript);
        res.json({
          status: 'confirmation',
          transcript,
          confirmationIntent: intent,
        });
        return;
      }

      const result = await extractVoiceFromTeluguTranscript(
        transcript,
        todayIso,
        mode,
        existingRecord
      );
      res.json(result);
    } catch (error: unknown) {
      if (isQuotaError(error)) {
        res.status(429).json({
          code: 'QUOTA_EXHAUSTED',
          error: 'వాయిస్ సేవ పరిమితి పూర్తయింది. దయచేసి కొద్దిసేపు తర్వాత మళ్ళీ ప్రయత్నించండి.',
        });
        return;
      }
      const errObj = error as { status?: number; message?: string };
      console.warn('Voice parse-work error:', errObj?.message ?? error);
      res.status(502).json({
        error: 'మీ మాట అర్థం చేసుకోవడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ చెప్పండి.',
      });
    }
  });

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: false,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* WebSocket/HMR disabled */'
        );
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kaam Saathi server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start Kaam Saathi server:', err);
    process.exit(1);
  });
}

export default app;
