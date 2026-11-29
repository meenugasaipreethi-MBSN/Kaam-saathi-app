export type ParsedPaymentType = 'advance' | 'partial' | 'full';

export type ParsedQuestionKind =
  | 'employer_balance'
  | 'monthly_earned'
  | 'today_received'
  | 'all_pending_employers'
  | 'pending_balance';

export type FallbackExtractedVoiceJson = {
  intent?:
    | 'work_record'
    | 'wage_record'
    | 'payment_record'
    | 'question'
    | 'unclear';
  questionKind?: ParsedQuestionKind;
  targetEmployerName?: string;
  dateLabel?: string;
  isoDate?: string;
  employerName?: string;
  village?: string;
  mandal?: string;
  district?: string;
  workType?: string;
  wageAmount?: number;
  workingDays?: number;
  paymentType?: ParsedPaymentType;
};

const TELUGU_DIGITS_MAP: Record<string, string> = {
  '౦': '0',
  '౧': '1',
  '౨': '2',
  '౩': '3',
  '౪': '4',
  '౫': '5',
  '౬': '6',
  '౭': '7',
  '౮': '8',
  '౯': '9',
};

export function normalizeTeluguDigits(input: string): string {
  return input.replace(/[౦-౯]/g, (ch) => TELUGU_DIGITS_MAP[ch] ?? ch);
}

const COLLOQUIAL_HUNDREDS: [RegExp, number][] = [
  [/తొమ్మిదొందల[ు]?/gu, 900],
  [/ఎనిమిదొందల[ు]?/gu, 800],
  [/ఏడొందల[ు]?/gu, 700],
  [/ఆరొందల[ు]?/gu, 600],
  [/ఐదొందల[ు]?|అయిదొందల[ు]?/gu, 500],
  [/నాలుగొందల[ు]?/gu, 400],
  [/మూడొందల[ు]?/gu, 300],
  [/రెండొందల[ు]?/gu, 200],
];

const BASIC_UNITS: Record<string, number> = {
  ఒక: 1,
  ఒక్క: 1,
  ఒకటి: 1,
  రెండు: 2,
  మూడు: 3,
  నాలుగు: 4,
  ఐదు: 5,
  అయిదు: 5,
  ఆరు: 6,
  ఏడు: 7,
  ఎనిమిది: 8,
  తొమ్మిది: 9,
  పది: 10,
  పదకొండు: 11,
  పన్నెండు: 12,
  పదమూడు: 13,
  పద్నాలుగు: 14,
  పదిహేను: 15,
  పదహారు: 16,
  పదిహేడు: 17,
  పద్దెనిమిది: 18,
  పందొమ్మిది: 19,
  ఇరవై: 20,
  ముప్పై: 30,
  నలభై: 40,
  యాభై: 50,
  అరవై: 60,
  డెబ్బై: 70,
  ఎనభై: 80,
  తొంభై: 90,
};

/**
 * Parses explicit Telugu numeric amounts (Arabic digits, Telugu digits,
 * or spoken Telugu number words like "ఆరు వందలు", "ఆరొందలు", "వెయ్యి ఐదు వందలు", "రెండు వేలు").
 * Returns 0 if no explicit money number is present.
 */
export function parseTeluguSpokenMoney(rawText: string): number {
  const text = normalizeTeluguDigits(rawText);

  // Strip working-day phrases first so "2 రోజులు" or "రెండు రోజులు" isn't mistaken for rupees
  const withoutDays = text.replace(
    /(?:\d+|ఒక|ఒక్క|రెండు|మూడు|నాలుగు|ఐదు|అయిదు|ఆరు|ఏడు|ఎనిమిది|తొమ్మిది|పది)\s*(?:రోజులు|రోజు|దినాలు|దినం)/gu,
    ' '
  );

  // Check digit + scale (e.g. "2 వేలు", "15 వందలు", or plain digits like "600", "1,500")
  const digitThousandMatch = withoutDays.match(/(\d+(?:,\d+)*)\s*(?:వేలు|వేల|వెయ్యి)/u);
  if (digitThousandMatch) {
    const base = Number(digitThousandMatch[1].replace(/,/g, ''));
    if (Number.isFinite(base) && base > 0) {
      return Math.round(base * 1000);
    }
  }

  const digitHundredMatch = withoutDays.match(/(\d+(?:,\d+)*)\s*(?:వందలు|వందల|వంద)/u);
  if (digitHundredMatch) {
    const base = Number(digitHundredMatch[1].replace(/,/g, ''));
    if (Number.isFinite(base) && base > 0) {
      return Math.round(base * 100);
    }
  }

  const arabicMatch = withoutDays.match(/(\d[\d,]*)/);
  if (arabicMatch) {
    const val = Number(arabicMatch[1].replace(/,/g, ''));
    if (Number.isFinite(val) && val > 0) {
      return Math.round(val);
    }
  }

  // Spoken Telugu number words parsing
  let normalized = withoutDays;
  for (const [pattern, value] of COLLOQUIAL_HUNDREDS) {
    normalized = normalized.replace(pattern, ` ${value} `);
  }

  const tokens = normalized
    .replace(/[.,!?।]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let sawAnyNumberToken = false;

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      current += Number(token);
      sawAnyNumberToken = true;
      continue;
    }

    if (token in BASIC_UNITS) {
      current += BASIC_UNITS[token];
      sawAnyNumberToken = true;
      continue;
    }

    if (token === 'వంద' || token === 'వందలు' || token === 'వందల' || token === 'నూరు') {
      current = (current > 0 ? current : 1) * 100;
      sawAnyNumberToken = true;
      continue;
    }

    if (token === 'నూట') {
      current += 100;
      sawAnyNumberToken = true;
      continue;
    }

    if (token === 'వెయ్యి' || token === 'వేలు' || token === 'వేల') {
      total += (current > 0 ? current : 1) * 1000;
      current = 0;
      sawAnyNumberToken = true;
      continue;
    }

    if (token === 'లక్ష' || token === 'లక్షలు' || token === 'లక్షల') {
      total += (current > 0 ? current : 1) * 100000;
      current = 0;
      sawAnyNumberToken = true;
      continue;
    }

    // If we hit money units or unrelated words after accumulating a number, finalize the number group
    if (sawAnyNumberToken && (token.startsWith('రూపా') || token.startsWith('పైస') || token.startsWith('డబ్బు') || token.startsWith('కూలి'))) {
      break;
    }
  }

  const result = total + current;
  return Number.isFinite(result) && result > 0 ? Math.round(result) : 0;
}

export function parseWorkingDaysFromTelugu(rawText: string): number {
  const text = normalizeTeluguDigits(rawText);
  const digitMatch = text.match(/(\d+)\s*(?:రోజులు|రోజు|దినాలు|దినం)/u);
  if (digitMatch) {
    const n = Number(digitMatch[1]);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }

  const wordMatch = text.match(
    /(ఒక|ఒక్క|రెండు|మూడు|నాలుగు|ఐదు|అయిదు|ఆరు|ఏడు|ఎనిమిది|తొమ్మిది|పది)\s*(?:రోజులు|రోజు|దినాలు|దినం)/u
  );
  if (wordMatch?.[1] && wordMatch[1] in BASIC_UNITS) {
    return BASIC_UNITS[wordMatch[1]];
  }
  return 0;
}

const IGNORED_EMPLOYER_TOKENS = new Set([
  'ఈరోజు',
  'ఇయ్యాల',
  'ఇవాళ',
  'ఈనాడు',
  'నేడు',
  'నిన్న',
  'నిన్నటి',
  'మొన్న',
  'మొన్నటి',
  'నేను',
  'నాకు',
  'ఈ',
  'ఆ',
  'ఎవరి',
  'ఎవరు',
  'ఎవరెవరి',
  'ఇంకా',
  'మొత్తం',
  'చేసిన',
  'పూర్తి',
  'బాకీ',
  'కూలి',
  'డబ్బు',
  'పైసలు',
]);

export function fallbackExtractTeluguTranscript(params: {
  transcript: string;
  todayIso: string;
  yesterdayIso: string;
  dayBeforeIso: string;
  mode?: string;
  existingRecord?: Record<string, unknown> | null;
}): FallbackExtractedVoiceJson {
  const {
    transcript,
    todayIso,
    yesterdayIso,
    dayBeforeIso,
    mode = 'general',
    existingRecord = null,
  } = params;

  const cleaned = normalizeTeluguDigits(transcript.trim());
  if (!cleaned || cleaned.length < 2) {
    return { intent: 'unclear' };
  }

  const parsedNum = parseTeluguSpokenMoney(cleaned);
  const guessedDays = parseWorkingDaysFromTelugu(cleaned);

  const isQuestionText =
    cleaned.includes('?') ||
    cleaned.includes('ఎంత') ||
    cleaned.includes('ఎవరెవరి') ||
    cleaned.includes('ఎవరు') ||
    cleaned.includes('ఎవరి దగ్గర');

  if (isQuestionText && !mode.startsWith('correct_')) {
    if (
      (cleaned.includes('ఈ నెల') || cleaned.includes('ఈనెల')) &&
      (cleaned.includes('సంపాదిం') || cleaned.includes('వచ్చింది') || cleaned.includes('కూలి'))
    ) {
      return { intent: 'question', questionKind: 'monthly_earned' };
    }
    if (
      (cleaned.includes('ఈరోజు') ||
        cleaned.includes('ఇయ్యాల') ||
        cleaned.includes('ఇవాళ')) &&
      (cleaned.includes('వచ్చింది') ||
        cleaned.includes('వచ్చాయి') ||
        cleaned.includes('అందుకున్న') ||
        cleaned.includes('ఇచ్చా'))
    ) {
      return { intent: 'question', questionKind: 'today_received' };
    }
    if (cleaned.includes('ఎవరెవరి') || cleaned.includes('ఎవరి దగ్గర')) {
      return { intent: 'question', questionKind: 'all_pending_employers' };
    }
    const empQuestionMatch = cleaned.match(
      /(?:^|\s)([^\s]+)\s+(?:గారు|గారి|దగ్గర|ఇంకా)/u
    );
    if (
      empQuestionMatch?.[1] &&
      !IGNORED_EMPLOYER_TOKENS.has(empQuestionMatch[1])
    ) {
      return {
        intent: 'question',
        questionKind: 'employer_balance',
        targetEmployerName: empQuestionMatch[1],
      };
    }
    return { intent: 'question', questionKind: 'pending_balance' };
  }

  const empBeforeMarker = cleaned.match(/([^\s]+)\s+(?:గారు|గారి|దగ్గర|నుండి|కు)/u);
  const empAtStart = cleaned.match(
    /^([^\s]+)\s+(?:ఈరోజు|ఇయ్యాల|ఇవాళ|నిన్న|మొన్న|నాకు|ఇంకా|పూర్తి|\d+|ఆరొంద|ఐదొంద|మూడొంద|నాలుగొంద|రెండొంద|ఏడొంద|వంద|వెయ్యి|వేలు)/u
  );
  const empAfterDate = cleaned.match(
    /(?:ఈరోజు|ఇయ్యాల|ఇవాళ|నిన్న|మొన్న)\s+([^\s]+)\s+(?:\d+|ఆరొంద|ఐదొంద|మూడొంద|నాలుగొంద|రెండొంద|ఏడొంద|వంద|వెయ్యి|వేలు|దగ్గర|ఇచ్చ|పంప|వేశ)/u
  );
  const rawEmpCandidate =
    (empBeforeMarker?.[1] && !IGNORED_EMPLOYER_TOKENS.has(empBeforeMarker[1])
      ? empBeforeMarker[1]
      : '') ||
    (empAfterDate?.[1] && !IGNORED_EMPLOYER_TOKENS.has(empAfterDate[1])
      ? empAfterDate[1]
      : '') ||
    (empAtStart?.[1] && !IGNORED_EMPLOYER_TOKENS.has(empAtStart[1])
      ? empAtStart[1]
      : '');
  const singleWordFollowUpEmp =
    existingRecord &&
    !existingRecord.employerName &&
    !parsedNum &&
    cleaned.split(/\s+/).length <= 2 &&
    !IGNORED_EMPLOYER_TOKENS.has(cleaned.split(/\s+/)[0])
      ? cleaned.split(/\s+/)[0]
      : '';
  const guessedEmp =
    rawEmpCandidate ||
    singleWordFollowUpEmp ||
    (typeof existingRecord?.employerName === 'string'
      ? existingRecord.employerName
      : '');

  const hasToday =
    cleaned.includes('ఈరోజు') ||
    cleaned.includes('ఇయ్యాల') ||
    cleaned.includes('ఇవాళ') ||
    cleaned.includes('ఈనాడు') ||
    cleaned.includes('నేడు');
  const hasYesterday = cleaned.includes('నిన్న');
  const hasDayBefore = cleaned.includes('మొన్న');

  const dateLabel = hasToday
    ? 'ఈరోజు తేదీ'
    : hasYesterday
      ? 'నిన్న'
      : hasDayBefore
        ? 'మొన్న'
        : typeof existingRecord?.dateLabel === 'string'
          ? existingRecord.dateLabel
          : '';
  const isoDate = hasToday
    ? todayIso
    : hasYesterday
      ? yesterdayIso
      : hasDayBefore
        ? dayBeforeIso
        : typeof existingRecord?.isoDate === 'string'
          ? existingRecord.isoDate
          : '';

  const existingIntent =
    typeof existingRecord?.intent === 'string' ? existingRecord.intent : '';

  const isPayment =
    mode === 'add_payment' ||
    mode === 'correct_payment' ||
    existingIntent === 'payment_record' ||
    cleaned.includes('అడ్వాన్స్') ||
    cleaned.includes('అడ్వాన్సు') ||
    cleaned.includes('బయానా') ||
    cleaned.includes('ఇచ్చాడు') ||
    cleaned.includes('ఇచ్చింది') ||
    cleaned.includes('ఇచ్చిండు') ||
    cleaned.includes('ఇచ్చారు') ||
    cleaned.includes('ఇచ్చినారు') ||
    cleaned.includes('ఇచ్చేశాడు') ||
    cleaned.includes('ఇచ్చేసింది') ||
    cleaned.includes('ఇచ్చా') ||
    cleaned.includes('పంపారు') ||
    cleaned.includes('పంపిండు') ||
    cleaned.includes('పంపించింది') ||
    cleaned.includes('వేసాడు') ||
    cleaned.includes('వేశాడు') ||
    cleaned.includes('వేశారు') ||
    cleaned.includes('ఫోన్ పే') ||
    cleaned.includes('గూగుల్ పే') ||
    cleaned.includes('తీసుకున్నాను') ||
    cleaned.includes('తీసుకున్నా') ||
    cleaned.includes('చెల్లింపు');

  if (isPayment) {
    const paymentType: ParsedPaymentType =
      cleaned.includes('అడ్వాన్స్') ||
      cleaned.includes('అడ్వాన్సు') ||
      cleaned.includes('బయానా') ||
      cleaned.includes('ముందుగా')
        ? 'advance'
        : cleaned.includes('పూర్తి') ||
            cleaned.includes('మొత్తం డబ్బు') ||
            cleaned.includes('సెటిల్') ||
            cleaned.includes('బాకీ లేకుండా')
          ? 'full'
          : 'partial';
    const existingAmt =
      typeof existingRecord?.amount === 'number' ? existingRecord.amount : 0;
    return {
      intent: 'payment_record',
      employerName: guessedEmp,
      wageAmount: parsedNum > 0 ? parsedNum : existingAmt,
      dateLabel,
      isoDate,
      paymentType,
    };
  }

  if (
    mode === 'add_wage' ||
    mode === 'correct_wage' ||
    existingIntent === 'wage_record' ||
    (cleaned.includes('కూలి') &&
      (cleaned.includes('రావాలి') || cleaned.includes('ఇవ్వాలి')))
  ) {
    const existingAmt =
      typeof existingRecord?.amount === 'number' ? existingRecord.amount : 0;
    return {
      intent: 'wage_record',
      employerName: guessedEmp,
      wageAmount: parsedNum > 0 ? parsedNum : existingAmt,
      dateLabel,
      isoDate,
    };
  }

  const hasWorkCue =
    cleaned.includes('పని') ||
    cleaned.includes('చేసా') ||
    cleaned.includes('చేసిన') ||
    cleaned.includes('చేశా') ||
    cleaned.includes('వెళ్ళ') ||
    cleaned.includes('కూలి') ||
    cleaned.includes('కోత') ||
    cleaned.includes('కలుపు') ||
    cleaned.includes('నాటు') ||
    cleaned.includes('తాపీ') ||
    cleaned.includes('మట్టి');

  if (
    mode === 'add_work' ||
    mode === 'correct_work' ||
    existingIntent === 'work_record' ||
    hasWorkCue ||
    hasToday ||
    hasYesterday ||
    hasDayBefore ||
    Boolean(rawEmpCandidate) ||
    parsedNum > 0
  ) {
    const locMatch = cleaned.match(/([^\s]+)లో\s/u);
    const guessedVillage =
      locMatch?.[1] &&
      !['రోజు', 'అందు', 'ఇందు', 'పని', 'గంట'].includes(locMatch[1])
        ? locMatch[1]
        : typeof existingRecord?.village === 'string'
          ? existingRecord.village
          : '';
    const workMatch = cleaned.match(/([^\s]+\s+పని)/u);
    const guessedWorkType =
      workMatch?.[1] ||
      (typeof existingRecord?.workType === 'string'
        ? existingRecord.workType
        : '');
    const existingDays =
      typeof existingRecord?.workingDays === 'number'
        ? existingRecord.workingDays
        : 0;
    const existingWorkWage =
      typeof existingRecord?.wageAmount === 'number'
        ? existingRecord.wageAmount
        : 0;
    return {
      intent: 'work_record',
      employerName: guessedEmp,
      village: guessedVillage,
      mandal:
        typeof existingRecord?.mandal === 'string'
          ? existingRecord.mandal
          : '',
      district:
        typeof existingRecord?.district === 'string'
          ? existingRecord.district
          : '',
      workType: guessedWorkType,
      workingDays: guessedDays > 0 ? guessedDays : existingDays,
      wageAmount: parsedNum > 0 ? parsedNum : existingWorkWage,
      dateLabel,
      isoDate,
    };
  }

  return { intent: 'unclear' };
}
