export function formatRupees(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function formatRupeesSpoken(amount: number): string {
  return `${amount.toLocaleString('en-IN')} రూపాయలు`;
}

const ONES = [
  'సున్నా',
  'ఒకటి',
  'రెండు',
  'మూడు',
  'నాలుగు',
  'ఐదు',
  'ఆరు',
  'ఏడు',
  'ఎనిమిది',
  'తొమ్మిది',
  'పది',
  'పదకొండు',
  'పన్నెండు',
  'పదమూడు',
  'పద్నాలుగు',
  'పదిహేను',
  'పదహారు',
  'పదిహేడు',
  'పద్దెనిమిది',
  'పందొమ్మిది',
];

const TENS = [
  '',
  'పది',
  'ఇరవై',
  'ముప్పై',
  'నలభై',
  'యాభై',
  'అరవై',
  'డెబ్బై',
  'ఎనభై',
  'తొంభై',
];

export function numberToTeluguWords(num: number): string {
  if (!Number.isFinite(num) || num < 0) {
    return String(num);
  }
  const n = Math.floor(num);
  if (n < 20) {
    return ONES[n];
  }
  if (n < 100) {
    const ten = Math.floor(n / 10);
    const rem = n % 10;
    return rem === 0 ? TENS[ten] : `${TENS[ten]} ${ONES[rem]}`;
  }
  if (n < 1000) {
    const hundred = Math.floor(n / 100);
    const rem = n % 100;
    if (hundred === 1) {
      return rem === 0 ? 'వంద' : `నూట ${numberToTeluguWords(rem)}`;
    }
    return rem === 0
      ? `${ONES[hundred]} వందలు`
      : `${ONES[hundred]} వందల ${numberToTeluguWords(rem)}`;
  }
  if (n < 100000) {
    const thousand = Math.floor(n / 1000);
    const rem = n % 1000;
    if (thousand === 1) {
      return rem === 0 ? 'వెయ్యి' : `వెయ్యి ${numberToTeluguWords(rem)}`;
    }
    return rem === 0
      ? `${numberToTeluguWords(thousand)} వేలు`
      : `${numberToTeluguWords(thousand)} వేల ${numberToTeluguWords(rem)}`;
  }
  if (n < 10000000) {
    const lakh = Math.floor(n / 100000);
    const rem = n % 100000;
    if (lakh === 1) {
      return rem === 0 ? 'లక్ష' : `లక్ష ${numberToTeluguWords(rem)}`;
    }
    return rem === 0
      ? `${numberToTeluguWords(lakh)} లక్షలు`
      : `${numberToTeluguWords(lakh)} లక్షల ${numberToTeluguWords(rem)}`;
  }
  return String(n);
}

export function convertNumbersInTextToTelugu(text: string): string {
  return text.replace(/₹?\s*(\d[\d,]*)/g, (_match, digits: string) => {
    const cleaned = Number(digits.replace(/,/g, ''));
    if (Number.isNaN(cleaned)) return digits;
    return numberToTeluguWords(cleaned);
  });
}

let activeRequestId = 0;
let currentAudio: HTMLAudioElement | null = null;
const audioCache = new Map<string, string>();
let serverTtsCooldownUntil = 0;

const TTS_IDB_NAME = 'kaam_saathi_tts_db';
const TTS_IDB_STORE = 'audio_clips';
const TTS_COOLDOWN_KEY = 'kaam_saathi_tts_cooldown_until';

function getServerTtsCooldownUntil(): number {
  if (serverTtsCooldownUntil > Date.now()) {
    return serverTtsCooldownUntil;
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = Number(
        window.sessionStorage.getItem(TTS_COOLDOWN_KEY) || '0'
      );
      if (Number.isFinite(stored) && stored > Date.now()) {
        serverTtsCooldownUntil = stored;
        return stored;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return 0;
}

function setServerTtsCooldown(retryAfterSeconds: number): void {
  const safeSeconds = Math.max(60, Math.min(retryAfterSeconds || 600, 3600));
  serverTtsCooldownUntil = Date.now() + safeSeconds * 1000;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(
        TTS_COOLDOWN_KEY,
        String(serverTtsCooldownUntil)
      );
    } catch {
      // Ignore storage access errors
    }
  }
}

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(TTS_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TTS_IDB_STORE)) {
          db.createObjectStore(TTS_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readPersistentAudio(key: string): Promise<string | null> {
  const db = await openAudioDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TTS_IDB_STORE, 'readonly');
      const store = tx.objectStore(TTS_IDB_STORE);
      const getReq = store.get(key);
      getReq.onsuccess = () => {
        resolve(typeof getReq.result === 'string' ? getReq.result : null);
      };
      getReq.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writePersistentAudio(key: string, dataUrl: string): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(TTS_IDB_STORE, 'readwrite');
      tx.objectStore(TTS_IDB_STORE).put(dataUrl, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function pickFemaleTeluguVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const teluguVoices = voices.filter((voice) => {
    const lang = voice.lang.toLowerCase();
    const name = voice.name.toLowerCase();
    return (
      lang.startsWith('te') ||
      name.includes('telugu') ||
      name.includes('తెలుగు')
    );
  });
  if (teluguVoices.length === 0) {
    return null;
  }

  const isMaleName = (name: string) =>
    name.includes('male') ||
    name.includes('mohan') ||
    name.includes('ravi') ||
    name.includes('krishna') ||
    name.includes('te-in-x-teb');

  const explicitFemale = teluguVoices.find((voice) => {
    const name = voice.name.toLowerCase();
    return (
      !isMaleName(name) &&
      (name.includes('female') ||
        name.includes('shruti') ||
        name.includes('kalpana') ||
        name.includes('chitra') ||
        name.includes('lakshmi') ||
        name.includes('te-in-x-tea') ||
        name.includes('google తెలుగు') ||
        name.includes('woman'))
    );
  });

  if (explicitFemale) {
    return explicitFemale;
  }

  const nonMaleVoice = teluguVoices.find(
    (voice) => !isMaleName(voice.name.toLowerCase())
  );
  return nonMaleVoice ?? teluguVoices[0];
}

function speakWithBrowserTeluguOnly(
  text: string,
  requestId: number
): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve(false);
  }

  const runSpeech = (voices: SpeechSynthesisVoice[]): boolean => {
    if (requestId !== activeRequestId) {
      return false;
    }
    const teluguVoice = pickFemaleTeluguVoice(voices);
    // Strict guard: never speak with an English or non-Telugu voice
    if (!teluguVoice) {
      return false;
    }

    const spokenText = convertNumbersInTextToTelugu(text);
    const clauses = spokenText
      .split(/(?<=[.!?।])\s+/)
      .map((part) => part.trim())
      .filter(Boolean);

    const parts = clauses.length > 0 ? clauses : [spokenText];
    parts.forEach((clause) => {
      const utterance = new SpeechSynthesisUtterance(clause);
      utterance.voice = teluguVoice;
      utterance.lang = 'te-IN';
      utterance.rate = 0.85;
      utterance.pitch = 1.12;
      window.speechSynthesis.speak(utterance);
    });
    return true;
  };

  try {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      return Promise.resolve(runSpeech(voices));
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener(
          'voiceschanged',
          handleVoicesChanged
        );
        resolve(ok);
      };

      const handleVoicesChanged = () => {
        finish(runSpeech(window.speechSynthesis.getVoices()));
      };

      window.speechSynthesis.addEventListener(
        'voiceschanged',
        handleVoicesChanged
      );
      window.setTimeout(() => {
        finish(runSpeech(window.speechSynthesis.getVoices()));
      }, 900);
    });
  } catch {
    return Promise.resolve(false);
  }
}

let sharedAudioEl: HTMLAudioElement | null = null;
let mobileAudioUnlocked = false;

export function unlockMobileAudio(): void {
  if (typeof window === 'undefined' || mobileAudioUnlocked) {
    return;
  }
  try {
    if (!sharedAudioEl) {
      sharedAudioEl = new Audio();
      sharedAudioEl.preload = 'auto';
    }
    // Silent 1-frame WAV unlock for iOS Safari / Android Chrome gesture policy
    sharedAudioEl.src =
      'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    sharedAudioEl.muted = true;
    const p = sharedAudioEl.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (sharedAudioEl) {
          sharedAudioEl.pause();
          sharedAudioEl.currentTime = 0;
          sharedAudioEl.muted = false;
        }
        mobileAudioUnlocked = true;
      }).catch(() => {
        if (sharedAudioEl) {
          sharedAudioEl.muted = false;
        }
      });
    }
  } catch {
    // Ignore audio unlock errors
  }
}

async function playAudioDataUrl(
  dataUrl: string,
  requestId: number
): Promise<boolean> {
  if (requestId !== activeRequestId) {
    return false;
  }
  try {
    const audio = sharedAudioEl ?? new Audio();
    sharedAudioEl = audio;
    audio.muted = false;
    audio.pause();
    audio.src = dataUrl;
    audio.currentTime = 0;
    currentAudio = audio;
    await audio.play();
    return true;
  } catch {
    return false;
  }
}

export interface SpeakTeluguResult {
  playedAudio: boolean;
  quotaExhausted?: boolean;
}

export async function speakTelugu(
  text: string,
  enabled: boolean = true
): Promise<SpeakTeluguResult> {
  stopSpeaking();

  const trimmed = text.trim();
  if (!enabled || !trimmed || typeof window === 'undefined') {
    return { playedAudio: false };
  }

  const requestId = ++activeRequestId;
  const spokenPayload = convertNumbersInTextToTelugu(trimmed);

  const cached =
    audioCache.get(spokenPayload) ?? (await readPersistentAudio(spokenPayload));
  if (requestId !== activeRequestId) {
    return { playedAudio: false };
  }
  if (cached) {
    audioCache.set(spokenPayload, cached);
    const played = await playAudioDataUrl(cached, requestId);
    if (played) {
      return { playedAudio: true };
    }
    if (requestId === activeRequestId) {
      const browserSpoken = await speakWithBrowserTeluguOnly(trimmed, requestId);
      return { playedAudio: browserSpoken };
    }
    return { playedAudio: false };
  }

  let quotaExhausted = getServerTtsCooldownUntil() > Date.now();

  if (!quotaExhausted) {
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: spokenPayload }),
      });

      if (requestId !== activeRequestId) {
        return { playedAudio: false };
      }

      if (response.ok) {
        const data = (await response.json()) as {
          audioBase64?: string;
          mimeType?: string;
        };
        if (data.audioBase64) {
          const mime = data.mimeType || 'audio/wav';
          const dataUrl = `data:${mime};base64,${data.audioBase64}`;
          if (audioCache.size > 40) {
            const oldestKey = audioCache.keys().next().value;
            if (oldestKey) audioCache.delete(oldestKey);
          }
          audioCache.set(spokenPayload, dataUrl);
          void writePersistentAudio(spokenPayload, dataUrl);

          const played = await playAudioDataUrl(dataUrl, requestId);
          if (played) {
            return { playedAudio: true };
          }
        }
      } else if (response.status === 429) {
        quotaExhausted = true;
        const errPayload = (await response.json().catch(() => null)) as {
          retryAfterSeconds?: number;
        } | null;
        setServerTtsCooldown(errPayload?.retryAfterSeconds ?? 600);
      }
    } catch {
      // Fallback below if network or server TTS is unavailable
    }
  }

  if (requestId === activeRequestId) {
    const browserSpoken = await speakWithBrowserTeluguOnly(trimmed, requestId);
    return { playedAudio: browserSpoken, quotaExhausted };
  }
  return { playedAudio: false, quotaExhausted };
}

export function stopSpeaking(): void {
  activeRequestId += 1;

  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    currentAudio = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cleanup errors
    }
  }
}
