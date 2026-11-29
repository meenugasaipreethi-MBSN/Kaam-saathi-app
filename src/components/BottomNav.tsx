import {
  Briefcase,
  Home,
  IndianRupee,
  ReceiptText,
  User,
} from 'lucide-react';
import { ScreenId } from '../types/kaamSaathi';

interface BottomNavProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
}

const TABS: {
  id: ScreenId;
  label: string;
  Icon: typeof Home;
}[] = [
  { id: 'home', label: 'హోమ్', Icon: Home },
  { id: 'work', label: 'నా పని', Icon: Briefcase },
  { id: 'wages', label: 'నా కూలి', Icon: IndianRupee },
  { id: 'payments', label: 'చెల్లింపులు', Icon: ReceiptText },
  { id: 'profile', label: 'నా వివరాలు', Icon: User },
];

export function BottomNav({ activeScreen, onNavigate }: BottomNavProps) {
  return (
    <nav
      aria-label="మొబైల్ నావిగేషన్"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-green-900/10 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = activeScreen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-1 transition-colors focus-visible:outline-2 focus-visible:outline-green-700 ${
                isActive
                  ? 'text-green-800 font-bold'
                  : 'text-[#4B6153] font-medium hover:text-green-800'
              }`}
            >
              <div
                className={`w-9 h-7 rounded-xl flex items-center justify-center transition-colors ${
                  isActive ? 'bg-green-100 text-green-800' : 'bg-transparent'
                }`}
              >
                <Icon
                  className="w-5 h-5"
                  strokeWidth={isActive ? 2.4 : 1.9}
                  aria-hidden="true"
                />
              </div>
              <span className="text-[11px] leading-none whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
