import { Mic, Volume2 } from 'lucide-react';
import { ScreenId } from '../types/kaamSaathi';

interface HeaderBarProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onOpenVoice: () => void;
  onSpeakGuidance: () => void;
}

const NAV_ITEMS: { id: ScreenId; label: string }[] = [
  { id: 'home', label: 'హోమ్' },
  { id: 'work', label: 'నా పని' },
  { id: 'wages', label: 'నా కూలి' },
  { id: 'payments', label: 'చెల్లింపులు' },
  { id: 'profile', label: 'నా వివరాలు' },
];

export function HeaderBar({
  activeScreen,
  onNavigate,
  onOpenVoice,
  onSpeakGuidance,
}: HeaderBarProps) {
  return (
    <header className="w-full bg-white border-b border-green-900/10">
      <div className="max-w-5xl mx-auto px-4 md:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="text-xl md:text-2xl font-bold tracking-tight text-green-800 whitespace-nowrap shrink-0 min-h-[44px] flex items-center focus-visible:outline-2 focus-visible:outline-green-700 focus-visible:outline-offset-2 rounded-lg"
        >
          కామ్ సాథి
        </button>

        <nav
          aria-label="ప్రధాన మెనూ"
          className="hidden md:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] px-1 text-base font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-green-700 focus-visible:outline-offset-2 ${
                  isActive
                    ? 'text-green-800 border-green-700'
                    : 'text-[#3D5245] border-transparent hover:text-green-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSpeakGuidance}
            className="md:hidden min-h-[44px] px-3.5 py-2 rounded-xl bg-green-50 text-green-900 border border-green-700/20 font-semibold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-700"
          >
            <Volume2 className="w-5 h-5 text-green-700" aria-hidden="true" />
            <span>వినండి</span>
          </button>

          <button
            type="button"
            onClick={onOpenVoice}
            className="hidden md:flex min-h-[44px] px-5 py-2 rounded-xl bg-green-700 hover:bg-green-800 text-white font-semibold text-base items-center gap-2 whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-green-800 focus-visible:outline-offset-2"
          >
            <Mic className="w-5 h-5" aria-hidden="true" />
            <span>మాట్లాడండి</span>
          </button>
        </div>
      </div>
    </header>
  );
}
