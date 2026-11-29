import { Clock3, RefreshCw, WifiOff } from 'lucide-react';
import { formatTeluguDateTime } from '../utils/recordSync';

interface SyncStatusBarProps {
  lastUpdatedIso: string;
  isOffline: boolean;
  pendingSync: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function SyncStatusBar({
  lastUpdatedIso,
  isOffline,
  pendingSync,
  isRefreshing,
  onRefresh,
}: SyncStatusBarProps) {
  const formattedTime = formatTeluguDateTime(lastUpdatedIso);

  return (
    <section
      aria-label="తాజా సమాచారం మరియు సింక్ స్థితి"
      className={`rounded-2xl border p-3.5 md:px-5 md:py-3.5 flex flex-col gap-3 ${
        isOffline
          ? 'bg-amber-50/90 border-amber-700/25'
          : 'bg-white border-green-900/12'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isOffline
                ? 'bg-amber-100 text-amber-900'
                : 'bg-green-50 text-green-800'
            }`}
          >
            {isOffline ? (
              <WifiOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Clock3 className="w-4 h-4" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#4B6153]">
              చివరిగా తాజా చేసిన సమయం
            </p>
            <p className="text-sm font-bold text-[#0F2417] tabular-nums">
              {formattedTime}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-green-700 hover:bg-green-800 disabled:opacity-70 text-white font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-800"
        >
          <RefreshCw
            className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? 'తాజా చేస్తున్నాము...' : 'తాజా వివరాలు'}</span>
        </button>
      </div>

      {isOffline && (
        <p
          role="status"
          className="text-xs md:text-sm font-bold text-amber-950 leading-relaxed border-t border-amber-700/15 pt-2.5"
        >
          ప్రస్తుతం ఇంటర్నెట్ లేదు. ఫోన్‌లో రాసి ఉంచిన తాజా వివరాలు చూపుతున్నాము — ఇంటర్నెట్ రాగానే వివరాలు కలుస్తాయి.
        </p>
      )}

      {!isOffline && pendingSync && !isRefreshing && (
        <p
          role="status"
          className="text-xs font-semibold text-[#3D5245] border-t border-green-900/10 pt-2"
        >
          తాజా వివరాలు సేవ్ అయ్యాయి — కలపడానికి పైనున్న "తాజా వివరాలు" బటన్ నొక్కండి.
        </p>
      )}
    </section>
  );
}
