import { Calendar, MapPin, Mic, UserCheck, Wrench } from 'lucide-react';
import { VoiceGuidanceBar } from '../components/VoiceGuidanceBar';
import { WorkRecord } from '../types/kaamSaathi';
import { formatRupees, formatRupeesSpoken } from '../utils/speechGuidance';

interface MyWorkScreenProps {
  records: WorkRecord[];
  onAddWorkByVoice: () => void;
  onCorrectWorkByVoice: (record: WorkRecord) => void;
  onSpeak: (text: string) => void;
}

export function MyWorkScreen({
  records,
  onAddWorkByVoice,
  onCorrectWorkByVoice,
  onSpeak,
}: MyWorkScreenProps) {
  const guidanceText =
    records.length === 0
      ? 'ఇంకా పని వివరాలు నమోదు కాలేదు. కొత్త పని చెప్పడానికి పచ్చ మైక్ బటన్ నొక్కండి.'
      : `మీరు మొత్తం ${records.length} రోజుల పని వివరాలు రాసుకున్నారు. కొత్త పని చెప్పడానికి పచ్చ మైక్ బటన్ నొక్కండి.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0F2417]">
            నా పని వివరాలు
          </h1>
          <p className="text-sm md:text-base text-[#4B6153] mt-1 tabular-nums">
            తేదీల వారీగా చేసిన పనులు ({records.length})
          </p>
        </div>

        <button
          type="button"
          onClick={onAddWorkByVoice}
          className="min-h-[52px] px-6 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition-transform whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-green-800"
        >
          <Mic className="w-5 h-5" aria-hidden="true" />
          <span>కొత్త పని చెప్పండి</span>
        </button>
      </div>

      <VoiceGuidanceBar
        message={guidanceText}
        onSpeak={() => onSpeak(guidanceText)}
      />

      <section
        aria-label="మాటలతో కొత్త పని నమోదు"
        className="bg-white border border-green-900/12 rounded-3xl p-6 flex flex-col sm:flex-row items-center justify-between gap-5"
      >
        <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
          <button
            type="button"
            onClick={onAddWorkByVoice}
            aria-label="పెద్ద మైక్ నొక్కి కొత్త పని వివరాలు చెప్పండి"
            className="w-28 h-28 rounded-full bg-green-700 hover:bg-green-800 text-white shadow-xl shadow-green-900/20 flex flex-col items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-green-800 focus-visible:outline-offset-4"
          >
            <Mic className="w-11 h-11" aria-hidden="true" />
            <span className="text-xs font-bold">నొక్కండి</span>
          </button>

          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-[#0F2417]">
              మాటలతో కొత్త పని చెప్పండి
            </h2>
            <p className="text-sm md:text-base text-[#3D5245] leading-relaxed">
              తేదీ, యజమాని పేరు, గ్రామం, పని రకం మరియు కూలి వివరాలు తెలుగులో మాట్లాడి నమోదు చేయండి.
            </p>
          </div>
        </div>
      </section>

      {records.length === 0 ? (
        <div className="bg-white border border-green-900/12 rounded-3xl p-8 text-center space-y-3">
          <p className="text-xl font-bold text-[#0F2417]">
            ఇంకా పని వివరాలు నమోదు కాలేదు.
          </p>
          <p className="text-sm md:text-base text-[#4B6153]">
            పై మైక్ బటన్ నొక్కి మీ మొదటి పని వివరాలు చెప్పండి.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {records.map((record) => {
            const spokenParts = [
              `${record.dateLabel} నాడు`,
              `${record.employerName} దగ్గర`,
              record.village ? `${record.village}లో` : '',
              record.mandal ? `${record.mandal} మండలంలో` : '',
              record.district ? `${record.district} జిల్లాలో` : '',
              record.workingDays && record.workingDays > 1
                ? `${record.workingDays} రోజులు`
                : '',
              `${record.workType || 'పని'} చేశారు.`,
              `కూలి ${formatRupeesSpoken(record.wageAmount)}.`,
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <article
                key={record.id}
                className="bg-white border border-green-900/12 rounded-3xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-green-900/10">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-green-50 text-green-800 flex items-center justify-center shrink-0">
                      <Calendar className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#4B6153]">
                        పని చేసిన తేదీ
                      </p>
                      <p className="text-base font-bold text-[#0F2417]">
                        {record.dateLabel}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-xs font-semibold text-[#4B6153]">
                      కూలి మొత్తం
                    </p>
                    <p className="text-2xl font-bold text-green-800 tabular-nums">
                      {formatRupees(record.wageAmount)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="flex items-start gap-2.5">
                    <UserCheck
                      className="w-4 h-4 text-green-700 mt-1 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold text-[#4B6153]">
                        యజమాని పేరు
                      </p>
                      <p className="text-base font-bold text-[#0F2417]">
                        {record.employerName}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <Wrench
                      className="w-4 h-4 text-green-700 mt-1 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold text-[#4B6153]">
                        పని రకం
                      </p>
                      <p className="text-base font-bold text-[#0F2417]">
                        {record.workType || 'కూలి పని'}
                      </p>
                    </div>
                  </div>

                  {record.village && (
                    <div className="flex items-start gap-2.5">
                      <MapPin
                        className="w-4 h-4 text-green-700 mt-1 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#4B6153]">
                          గ్రామం
                        </p>
                        <p className="text-base font-semibold text-[#0F2417]">
                          {record.village}
                        </p>
                      </div>
                    </div>
                  )}

                  {record.mandal && (
                    <div className="flex items-start gap-2.5">
                      <MapPin
                        className="w-4 h-4 text-green-700 mt-1 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#4B6153]">
                          మండలం
                        </p>
                        <p className="text-base font-semibold text-[#0F2417]">
                          {record.mandal}
                        </p>
                      </div>
                    </div>
                  )}

                  {record.district && (
                    <div className="flex items-start gap-2.5">
                      <MapPin
                        className="w-4 h-4 text-green-700 mt-1 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#4B6153]">
                          జిల్లా
                        </p>
                        <p className="text-base font-semibold text-[#0F2417]">
                          {record.district}
                        </p>
                      </div>
                    </div>
                  )}

                  {record.workingDays && record.workingDays > 0 && (
                    <div className="flex items-start gap-2.5">
                      <Calendar
                        className="w-4 h-4 text-green-700 mt-1 shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#4B6153]">
                          పని రోజులు
                        </p>
                        <p className="text-base font-semibold text-[#0F2417] tabular-nums">
                          {record.workingDays} రోజులు
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-green-900/10 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSpeak(spokenParts)}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-semibold text-green-800 hover:bg-green-50 transition-colors"
                  >
                    వినండి
                  </button>

                  <button
                    type="button"
                    onClick={() => onCorrectWorkByVoice(record)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 text-sm font-bold flex items-center gap-2 transition-colors"
                  >
                    <Mic className="w-4 h-4 text-green-700" aria-hidden="true" />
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
