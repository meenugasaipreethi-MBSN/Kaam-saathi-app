import { Volume2, X } from 'lucide-react';

interface SpokenResponseBannerProps {
  message: string;
  voiceUnavailable?: boolean;
  onReplay: () => void;
  onDismiss: () => void;
}

export function SpokenResponseBanner({
  message,
  voiceUnavailable = false,
  onReplay,
  onDismiss,
}: SpokenResponseBannerProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white border-2 border-green-700/30 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-green-700 text-white flex items-center justify-center shrink-0">
          <Volume2 className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-green-800">కామ్ సాథి మాట:</p>
          <p className="text-base font-bold text-[#0F2417] leading-relaxed mt-0.5">
            {message}
          </p>
          {voiceUnavailable && (
            <p className="text-xs font-semibold text-amber-800 mt-1">
              ప్రస్తుతం మాట వినిపించడం తాత్కాలికంగా ఆగింది — సమాధానం ఇక్కడ తెలుగులో చదవండి.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onReplay}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 font-bold text-sm flex items-center gap-2 whitespace-nowrap"
        >
          <Volume2 className="w-4 h-4 text-green-700" aria-hidden="true" />
          <span>మళ్ళీ వినండి</span>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="సందేశం మూయండి"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-green-50 hover:bg-green-100 text-green-900 flex items-center justify-center"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
