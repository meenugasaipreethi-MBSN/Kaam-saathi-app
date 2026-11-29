import {
  Calendar,
  CheckCircle2,
  Edit3,
  Mic,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { VoiceGuidanceBar } from '../components/VoiceGuidanceBar';
import { PaymentRecord } from '../types/kaamSaathi';
import { formatRupees, formatRupeesSpoken } from '../utils/speechGuidance';
import { getPaymentTypeLabelTelugu } from '../utils/wageLedger';

interface PaymentHistoryScreenProps {
  payments: PaymentRecord[];
  onAddPaymentByVoice: () => void;
  onCorrectPaymentByVoice: (payment: PaymentRecord) => void;
  onSpeak: (text: string) => void;
}

export function PaymentHistoryScreen({
  payments,
  onAddPaymentByVoice,
  onCorrectPaymentByVoice,
  onSpeak,
}: PaymentHistoryScreenProps) {
  const totalReceived = payments.reduce((sum, item) => sum + item.amount, 0);
  const guidanceText =
    payments.length === 0
      ? 'ఇంకా చెల్లింపుల వివరాలు నమోదు కాలేదు. డబ్బు అందుకున్నప్పుడు మైక్ నొక్కి చెప్పండి.'
      : `మీరు ఇప్పటివరకు ${payments.length} సార్లు మొత్తం ${formatRupeesSpoken(totalReceived)} అందుకున్నారు.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0F2417]">
            వచ్చిన డబ్బుల వివరాలు
          </h1>
          <p className="text-sm md:text-base text-[#4B6153] mt-1 tabular-nums">
            అందుకున్న మొత్తం: {formatRupees(totalReceived)}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddPaymentByVoice}
          className="min-h-[52px] px-6 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition-transform whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-green-800"
        >
          <Mic className="w-5 h-5" aria-hidden="true" />
          <span>కొత్త చెల్లింపు చెప్పండి</span>
        </button>
      </div>

      <VoiceGuidanceBar
        message={guidanceText}
        onSpeak={() => onSpeak(guidanceText)}
      />

      {payments.length === 0 ? (
        <div className="bg-white border border-green-900/12 rounded-3xl p-8 text-center space-y-3">
          <p className="text-xl font-bold text-[#0F2417]">
            ఇంకా చెల్లింపుల వివరాలు నమోదు కాలేదు.
          </p>
          <p className="text-sm md:text-base text-[#4B6153]">
            డబ్బు అందుకున్నప్పుడు, అడ్వాన్స్ లేదా పూర్తి చెల్లింపు తీసుకున్నప్పుడు మైక్ నొక్కి చెప్పండి.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {payments.map((payment) => {
            const typeLabel = getPaymentTypeLabelTelugu(payment.paymentType);
            return (
              <article
                key={payment.id}
                className="bg-white border border-green-900/12 rounded-3xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#4B6153]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar
                          className="w-4 h-4 text-green-700 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{payment.dateLabel || 'తేదీ చెప్పలేదు'}</span>
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-green-50 text-green-900 border border-green-800/15 text-xs font-bold">
                        {typeLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <UserCheck
                        className="w-5 h-5 text-green-700 shrink-0"
                        aria-hidden="true"
                      />
                      <p className="text-lg font-bold text-[#0F2417] truncate">
                        {payment.employerName}
                      </p>
                    </div>

                    {payment.linkedWorkSummary && (
                      <p className="text-xs font-medium text-green-800">
                        సంబంధిత పని: {payment.linkedWorkSummary}
                      </p>
                    )}

                    {typeof payment.previousAmount === 'number' &&
                      payment.previousAmount > 0 && (
                        <p className="text-xs font-medium text-[#4B6153]">
                          సవరించిన వివరాలు (పాత మొత్తం:{' '}
                          {formatRupees(payment.previousAmount)})
                        </p>
                      )}
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    <div className="inline-flex items-center gap-1 text-xs font-semibold text-green-800">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>అందుకున్నారు</span>
                    </div>
                    <p className="text-2xl font-bold text-green-800 tabular-nums">
                      {formatRupees(payment.amount)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-green-900/10">
                  <button
                    type="button"
                    onClick={() =>
                      onSpeak(
                        `${payment.dateLabel ? `${payment.dateLabel} నాడు ` : ''}${payment.employerName} నుండి ${formatRupeesSpoken(payment.amount)} ${typeLabel}గా అందుకున్నారు.`
                      )
                    }
                    className="min-h-[40px] px-3.5 rounded-xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/15 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Volume2
                      className="w-3.5 h-3.5 text-green-700"
                      aria-hidden="true"
                    />
                    <span>వివరాలు వినండి</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onCorrectPaymentByVoice(payment)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white hover:bg-green-50 text-green-900 border border-green-800/20 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Edit3
                      className="w-3.5 h-3.5 text-green-700"
                      aria-hidden="true"
                    />
                    <span>మార్పు చెప్పండి</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
