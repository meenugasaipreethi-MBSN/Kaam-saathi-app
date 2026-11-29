import {
  Briefcase,
  ChevronRight,
  IndianRupee,
  Mic,
  ReceiptText,
  User,
  Volume2,
} from 'lucide-react';
import { ScreenId } from '../types/kaamSaathi';
import { formatRupees, formatRupeesSpoken } from '../utils/speechGuidance';

interface HomeScreenProps {
  workerName: string;
  workerVillage: string;
  workCount: number;
  pendingAmount: number;
  receivedAmount: number;
  onOpenVoice: () => void;
  onNavigate: (screen: ScreenId) => void;
  onSpeak: (text: string) => void;
}

export function HomeScreen({
  workerName,
  workerVillage,
  workCount,
  pendingAmount,
  receivedAmount,
  onOpenVoice,
  onNavigate,
  onSpeak,
}: HomeScreenProps) {
  const isProfileEmpty = !workerName.trim();
  const welcomeSpeech = isProfileEmpty
    ? 'కామ్ సాథీకి స్వాగతం! మీ వివరాలను నమోదు చేసుకుని ప్రారంభించండి.'
    : 'నమస్కారం! కామ్ సాథికి స్వాగతం. మీ పని వివరాలు చెప్పండి. కింద ఉన్న పెద్ద మైక్ బటన్ నొక్కి మాట్లాడండి.';

  return (
    <div className="space-y-6">
      {isProfileEmpty && (
        <section
          aria-label="కొత్త కార్మికుల స్వాగత సందేశం"
          className="bg-green-50 border-2 border-green-700/25 rounded-3xl p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-lg md:text-xl font-bold text-green-950 leading-snug">
              కామ్ సాథీకి స్వాగతం! మీ వివరాలను నమోదు చేసుకుని ప్రారంభించండి.
            </p>
            <p className="text-sm font-medium text-[#3D5245]">
              మీ పేరు, మొబైల్ నంబర్, గ్రామం, మండలం మరియు జిల్లా వివరాలు నమోదు చేయండి.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              onSpeak('మీ వివరాలను నమోదు చేయడానికి నా వివరాల పేజీని తెరుస్తున్నాను.');
              onNavigate('profile');
            }}
            className="min-h-[50px] px-5 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-800"
          >
            వివరాలు నమోదు చేయండి
          </button>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section
          aria-labelledby="home-welcome-heading"
          className="lg:col-span-7 bg-white border border-green-900/10 rounded-3xl p-6 md:p-8 flex flex-col justify-between gap-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-green-800">
                మీ పని. మీ కూలి. మీ సాథి.
              </p>
              <h1
                id="home-welcome-heading"
                className="text-3xl md:text-4xl font-bold text-[#0F2417] leading-tight text-balance"
              >
                నమస్కారం{workerName ? `, ${workerName}` : ''}!
              </h1>
              <p className="text-xl md:text-2xl font-semibold text-green-800 leading-snug">
                కామ్ సాథికి స్వాగతం
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSpeak(welcomeSpeech)}
              aria-label="స్వాగత సూచన వినండి"
              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 font-semibold text-sm flex items-center gap-2 shrink-0 whitespace-nowrap active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-700"
            >
              <Volume2 className="w-5 h-5 text-green-700" aria-hidden="true" />
              <span>వినండి</span>
            </button>
          </div>

          <div className="bg-[#F2F8F3] border border-green-900/10 rounded-3xl py-8 px-5 flex flex-col items-center text-center gap-5">
            <button
              type="button"
              onClick={onOpenVoice}
              aria-label="మైక్ నొక్కి మీ పని వివరాలు చెప్పండి"
              className="group relative w-36 h-36 md:w-40 md:h-40 rounded-full bg-green-700 hover:bg-green-800 text-white shadow-xl shadow-green-900/20 flex flex-col items-center justify-center gap-2 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-green-800 focus-visible:outline-offset-4"
            >
              <Mic className="w-14 h-14 md:w-16 md:h-16" aria-hidden="true" />
              <span className="text-sm font-bold tracking-wide">నొక్కండి</span>
            </button>

            <div className="space-y-1.5 max-w-sm">
              <p className="text-xl md:text-2xl font-bold text-[#0F2417]">
                మీ పని వివరాలు చెప్పండి.
              </p>
              <p className="text-sm md:text-base text-[#3D5245] leading-relaxed">
                రాయాల్సిన అవసరం లేదు. పచ్చ మైక్ బటన్ నొక్కి తెలుగులో మాట్లాడండి.
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="voice-nav-heading"
          className="lg:col-span-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-3 px-1">
            <h2
              id="voice-nav-heading"
              className="text-lg font-bold text-[#0F2417]"
            >
              సులభంగా చూసే విభాగాలు
            </h2>
            <button
              type="button"
              onClick={() =>
                onSpeak(
                  'మీరు నా పని, నా కూలి, చెల్లింపులు, లేదా నా వివరాలు బటన్లను నొక్కి చూడవచ్చు.'
                )
              }
              className="min-h-[40px] px-3 rounded-xl text-sm font-semibold text-green-800 hover:bg-green-50 flex items-center gap-1.5"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>సహాయం</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5 flex-1">
            <button
              type="button"
              onClick={() => {
                onSpeak(`మీరు చేసిన ${workCount} రోజుల పనుల వివరాలు చూపుతున్నాను.`);
                onNavigate('work');
              }}
              className="min-h-[76px] w-full bg-white hover:bg-green-50 border border-green-900/12 rounded-2xl p-4 flex items-center justify-between gap-4 text-left transition-colors active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-green-700"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-green-100 text-green-800 flex items-center justify-center shrink-0">
                  <Briefcase className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg font-bold text-[#0F2417]">నా పని</p>
                  <p className="text-sm text-[#4B6153] tabular-nums">
                    మొత్తం {workCount} రోజుల పనులు
                  </p>
                </div>
              </div>
              <ChevronRight
                className="w-6 h-6 text-green-700 shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => {
                onSpeak(
                  `మీకు ఇంకా రావాల్సిన డబ్బు ${formatRupeesSpoken(pendingAmount)}.`
                );
                onNavigate('wages');
              }}
              className="min-h-[76px] w-full bg-white hover:bg-green-50 border border-green-900/12 rounded-2xl p-4 flex items-center justify-between gap-4 text-left transition-colors active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-green-700"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-green-100 text-green-800 flex items-center justify-center shrink-0">
                  <IndianRupee className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg font-bold text-[#0F2417]">నా కూలి</p>
                  <p className="text-sm font-semibold text-amber-800 tabular-nums">
                    రావాల్సింది: {formatRupees(pendingAmount)}
                  </p>
                </div>
              </div>
              <ChevronRight
                className="w-6 h-6 text-green-700 shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => {
                onSpeak(
                  `మీరు ఇప్పటివరకు అందుకున్న మొత్తం ${formatRupeesSpoken(receivedAmount)}.`
                );
                onNavigate('payments');
              }}
              className="min-h-[76px] w-full bg-white hover:bg-green-50 border border-green-900/12 rounded-2xl p-4 flex items-center justify-between gap-4 text-left transition-colors active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-green-700"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-green-100 text-green-800 flex items-center justify-center shrink-0">
                  <ReceiptText className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg font-bold text-[#0F2417]">చెల్లింపులు</p>
                  <p className="text-sm font-semibold text-green-800 tabular-nums">
                    అందుకున్న డబ్బు: {formatRupees(receivedAmount)}
                  </p>
                </div>
              </div>
              <ChevronRight
                className="w-6 h-6 text-green-700 shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => {
                onSpeak(
                  workerName
                    ? `${workerName}, ${workerVillage} గ్రామం వివరాలు చూపుతున్నాను.`
                    : 'మీ వివరాలను నమోదు చేసుకోవడానికి నా వివరాల పేజీ చూపుతున్నాను.'
                );
                onNavigate('profile');
              }}
              className="min-h-[76px] w-full bg-white hover:bg-green-50 border border-green-900/12 rounded-2xl p-4 flex items-center justify-between gap-4 text-left transition-colors active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-green-700"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-green-100 text-green-800 flex items-center justify-center shrink-0">
                  <User className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-lg font-bold text-[#0F2417]">నా వివరాలు</p>
                  <p className="text-sm text-[#4B6153] truncate">
                    {workerName
                      ? `${workerName}${workerVillage ? ` · ${workerVillage}` : ''}`
                      : 'వివరాలు నమోదు చేయండి'}
                  </p>
                </div>
              </div>
              <ChevronRight
                className="w-6 h-6 text-green-700 shrink-0"
                aria-hidden="true"
              />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
