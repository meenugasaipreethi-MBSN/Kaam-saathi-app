import { Volume2 } from 'lucide-react';

interface VoiceGuidanceBarProps {
  message: string;
  onSpeak: () => void;
}

export function VoiceGuidanceBar({ message, onSpeak }: VoiceGuidanceBarProps) {
  return (
    <div className="bg-green-50 border border-green-800/15 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-green-700 text-white flex items-center justify-center shrink-0">
          <Volume2 className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-green-800">మాటల సహాయం</p>
          <p className="text-base font-medium text-[#0F2417] leading-relaxed mt-0.5">
            {message}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onSpeak}
        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white hover:bg-green-100 text-green-900 border border-green-800/20 font-semibold text-sm flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-green-700"
      >
        <Volume2 className="w-4 h-4 text-green-700" aria-hidden="true" />
        <span>మళ్ళీ వినండి</span>
      </button>
    </div>
  );
}
