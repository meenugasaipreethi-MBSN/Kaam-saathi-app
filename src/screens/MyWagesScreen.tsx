import {
  Calendar,
  CheckCircle2,
  Clock3,
  Edit3,
  HelpCircle,
  IndianRupee,
  Mic,
  Volume2,
  Wallet,
} from 'lucide-react';
import { VoiceGuidanceBar } from '../components/VoiceGuidanceBar';
import {
  PaymentRecord,
  WageRecord,
  WorkRecord,
} from '../types/kaamSaathi';
import { formatRupees, formatRupeesSpoken } from '../utils/speechGuidance';
import { computeLedgerSummary } from '../utils/wageLedger';

interface MyWagesScreenProps {
  workRecords: WorkRecord[];
  wageRecords: WageRecord[];
  paymentRecords: PaymentRecord[];
  onAddWageByVoice: () => void;
  onCorrectWageByVoice: (wage: WageRecord) => void;
  onAddPaymentByVoice: () => void;
  onAskWageQuestionByVoice: () => void;
  onSpeak: (text: string) => void;
}

export function MyWagesScreen({
  workRecords,
  wageRecords,
  paymentRecords,
  onAddWageByVoice,
  onCorrectWageByVoice,
  onAddPaymentByVoice,
  onAskWageQuestionByVoice,
  onSpeak,
}: MyWagesScreenProps) {
  const { totalEarned, totalReceived, totalPending, employerBalances } =
    computeLedgerSummary(workRecords, wageRecords, paymentRecords);

  const guidanceText =
    totalEarned === 0 && totalReceived === 0
      ? 'ఇంకా కూలి లేదా చెల్లింపుల వివరాలు నమోదు కాలేదు. మైక్ నొక్కి మీ కూలి లేదా అందుకున్న డబ్బు చెప్పండి.'
      : `మీ మొత్తం కూలి ${formatRupeesSpoken(totalEarned)}. ఇప్పటివరకు అందుకున్న డబ్బు ${formatRupeesSpoken(totalReceived)}. ఇంకా రావాల్సిన డబ్బు ${formatRupeesSpoken(totalPending)}.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0F2417]">
            నా కూలి లెక్కలు
          </h1>
          <p className="text-sm md:text-base text-[#4B6153] mt-1">
            యజమానుల వారీగా మొత్తం కూలి, వచ్చిన డబ్బు మరియు రావాల్సిన బాకీ
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={onAddWageByVoice}
            className="min-h-[54px] px-5 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-800"
          >
            <Mic className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>కూలి నమోదు చెప్పండి</span>
          </button>

          <button
            type="button"
            onClick={onAddPaymentByVoice}
            className="min-h-[54px] px-5 py-3 rounded-2xl bg-white hover:bg-green-50 text-green-900 border-2 border-green-700/30 font-bold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-800"
          >
            <Mic className="w-5 h-5 text-green-700 shrink-0" aria-hidden="true" />
            <span>అందుకున్న డబ్బు చెప్పండి</span>
          </button>

          <button
            type="button"
            onClick={onAskWageQuestionByVoice}
            className="min-h-[54px] px-5 py-3 rounded-2xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 font-bold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-800"
          >
            <HelpCircle className="w-5 h-5 text-green-700 shrink-0" aria-hidden="true" />
            <span>కూలి గురించి అడగండి</span>
          </button>
        </div>
      </div>

      <VoiceGuidanceBar
        message={guidanceText}
        onSpeak={() => onSpeak(guidanceText)}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-green-900/12 rounded-3xl p-6 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-green-100 text-green-800 flex items-center justify-center">
            <Wallet className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#4B6153]">
              మొత్తం కూలి
            </p>
            <p className="text-3xl font-bold text-[#0F2417] tabular-nums mt-1">
              {formatRupees(totalEarned)}
            </p>
          </div>
        </div>

        <div className="bg-white border border-green-900/12 rounded-3xl p-6 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-green-700 text-white flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#4B6153]">
              అందుకున్న డబ్బు
            </p>
            <p className="text-3xl font-bold text-green-800 tabular-nums mt-1">
              {formatRupees(totalReceived)}
            </p>
          </div>
        </div>

        <div className="bg-amber-50/70 border border-amber-700/25 rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Clock3 className="w-6 h-6" aria-hidden="true" />
            </div>
            <span className="text-xs font-bold text-amber-900">
              ఇంకా రావాల్సింది
            </span>
          </div>
          <div>
            <p className="text-sm font-semibold text-amber-950">
              ఇంకా రావాల్సిన డబ్బు
            </p>
            <p className="text-3xl font-bold text-amber-900 tabular-nums mt-1">
              {formatRupees(totalPending)}
            </p>
          </div>
        </div>
      </div>

      <section
        aria-labelledby="employer-balances-heading"
        className="bg-white border border-green-900/12 rounded-3xl p-5 md:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="employer-balances-heading"
            className="text-lg md:text-xl font-bold text-[#0F2417]"
          >
            యజమానుల వారీగా లెక్క
          </h2>
          <IndianRupee className="w-5 h-5 text-green-700" aria-hidden="true" />
        </div>

        {employerBalances.length === 0 ? (
          <div className="py-6 text-center space-y-2">
            <p className="text-lg font-bold text-[#0F2417]">
              ఇంకా పని లేదా చెల్లింపుల వివరాలు నమోదు కాలేదు.
            </p>
            <p className="text-sm text-[#4B6153]">
              మీరు చేసిన పని, కూలి లేదా అందుకున్న డబ్బు చెప్పిన తర్వాత ఇక్కడ యజమాని వారీగా లెక్క కనిపిస్తుంది.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-green-900/10">
            {employerBalances.map((item) => (
              <div
                key={item.employerKey}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-base md:text-lg font-bold text-[#0F2417]">
                    {item.employerName}
                  </p>
                  <p className="text-sm text-[#4B6153] tabular-nums">
                    మొత్తం కూలి: {formatRupees(item.totalWages)} · అందుకున్న డబ్బు:{' '}
                    {formatRupees(item.totalPaid)}
                  </p>
                  {item.advancePaid > 0 && (
                    <p className="text-xs font-semibold text-green-800 tabular-nums">
                      ఇందులో అడ్వాన్స్: {formatRupees(item.advancePaid)}
                    </p>
                  )}
                </div>

                <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-2">
                  {item.remainingBalance > 0 ? (
                    <div>
                      <p className="text-xs font-semibold text-amber-900">
                        మిగిలిన బాకీ
                      </p>
                      <p className="text-xl font-bold text-amber-800 tabular-nums">
                        {formatRupees(item.remainingBalance)}
                      </p>
                    </div>
                  ) : item.overpaidCredit > 0 ? (
                    <div>
                      <p className="text-xs font-semibold text-green-800">
                        ముందుగా అందిన అడ్వాన్స్ నిల్వ
                      </p>
                      <p className="text-lg font-bold text-green-800 tabular-nums">
                        {formatRupees(item.overpaidCredit)}
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-xs font-semibold text-green-800">
                        స్థితి
                      </p>
                      <p className="text-base font-bold text-green-800">
                        పూర్తిగా అందింది
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (item.remainingBalance > 0) {
                        onSpeak(
                          `${item.employerName} గారి దగ్గర మొత్తం కూలి ${formatRupeesSpoken(item.totalWages)}. అందులో ${formatRupeesSpoken(item.totalPaid)} అందుకున్నారు. ఇంకా ${formatRupeesSpoken(item.remainingBalance)} రావాలి.`
                        );
                      } else if (item.overpaidCredit > 0) {
                        onSpeak(
                          `${item.employerName} గారి దగ్గర ముందుగా ${formatRupeesSpoken(item.overpaidCredit)} అడ్వాన్స్ నిల్వ ఉంది.`
                        );
                      } else {
                        onSpeak(
                          `${item.employerName} గారి దగ్గర మొత్తం కూలి ${formatRupeesSpoken(item.totalWages)} పూర్తిగా అందింది.`
                        );
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/15 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-green-700" aria-hidden="true" />
                    <span>వినండి</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {wageRecords.length > 0 && (
        <section
          aria-labelledby="recorded-wages-heading"
          className="bg-white border border-green-900/12 rounded-3xl p-5 md:p-6 space-y-4"
        >
          <h2
            id="recorded-wages-heading"
            className="text-lg md:text-xl font-bold text-[#0F2417]"
          >
            నమోదైన కూలి వివరాలు ({wageRecords.length})
          </h2>

          <div className="divide-y divide-green-900/10">
            {wageRecords.map((wage) => (
              <article
                key={wage.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#4B6153]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-green-700" aria-hidden="true" />
                      {wage.dateLabel || 'తేదీ చెప్పలేదు'}
                    </span>
                    {wage.workType && <span>· {wage.workType}</span>}
                  </div>
                  <p className="text-lg font-bold text-[#0F2417]">
                    {wage.employerName}
                  </p>
                  {wage.linkedWorkSummary && (
                    <p className="text-xs font-medium text-green-800">
                      సంబంధిత పని: {wage.linkedWorkSummary}
                    </p>
                  )}
                  {typeof wage.previousAmount === 'number' &&
                    wage.previousAmount > 0 && (
                      <p className="text-xs font-medium text-[#4B6153]">
                        సవరించిన వివరాలు (పాత మొత్తం:{' '}
                        {formatRupees(wage.previousAmount)})
                      </p>
                    )}
                </div>

                <div className="sm:text-right space-y-2 shrink-0">
                  <p className="text-2xl font-bold text-green-800 tabular-nums">
                    {formatRupees(wage.amount)}
                  </p>
                  <div className="flex items-center sm:justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onSpeak(
                          `${wage.dateLabel ? `${wage.dateLabel} నాడు ` : ''}${wage.employerName} గారి దగ్గర ${formatRupeesSpoken(wage.amount)} కూలి రావాలి.`
                        )
                      }
                      className="min-h-[38px] px-3 rounded-xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/15 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-green-700" aria-hidden="true" />
                      <span>వినండి</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCorrectWageByVoice(wage)}
                      className="min-h-[38px] px-3 rounded-xl bg-white hover:bg-green-50 text-green-900 border border-green-800/20 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-green-700" aria-hidden="true" />
                      <span>మార్పు చెప్పండి</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
