/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { HeaderBar } from './components/HeaderBar';
import { SpokenResponseBanner } from './components/SpokenResponseBanner';
import { SyncStatusBar } from './components/SyncStatusBar';
import {
  VoiceAssistantSheet,
  VoiceSheetMode,
} from './components/VoiceAssistantSheet';
import { HomeScreen } from './screens/HomeScreen';
import { MyWagesScreen } from './screens/MyWagesScreen';
import { MyWorkScreen } from './screens/MyWorkScreen';
import { PaymentHistoryScreen } from './screens/PaymentHistoryScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import {
  PaymentRecord,
  ScreenId,
  VoiceDraftPayment,
  VoiceDraftProfile,
  VoiceDraftWage,
  VoiceDraftWork,
  WageRecord,
  WorkerProfile,
  WorkRecord,
} from './types/kaamSaathi';
import {
  clearSavedState,
  loadSavedState,
  mergePaymentRecords,
  mergeWageRecords,
  mergeWorkRecords,
  persistSavedState,
} from './utils/recordSync';
import {
  formatRupeesSpoken,
  speakTelugu,
  stopSpeaking,
  unlockMobileAudio,
} from './utils/speechGuidance';
import { computeLedgerSummary } from './utils/wageLedger';

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

async function checkServerReachable(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      '/api/health',
      { method: 'GET', cache: 'no-store' },
      3500
    );
    return res.ok;
  } catch {
    return false;
  }
}

export default function App() {
  const initialSaved = useRef(loadSavedState()).current;

  const [activeScreen, setActiveScreen] = useState<ScreenId>('home');
  const [workRecords, setWorkRecords] = useState<WorkRecord[]>(
    initialSaved.workRecords
  );
  const [wageRecords, setWageRecords] = useState<WageRecord[]>(
    initialSaved.wageRecords
  );
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>(
    initialSaved.paymentRecords
  );
  const [profile, setProfile] = useState<WorkerProfile>(initialSaved.profile);
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string>(
    initialSaved.lastUpdatedIso
  );
  const [pendingSync, setPendingSync] = useState<boolean>(
    initialSaved.pendingSync
  );
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [voiceSheetOpen, setVoiceSheetOpen] = useState(false);
  const [voiceSheetMode, setVoiceSheetMode] =
    useState<VoiceSheetMode>('general');
  const [targetWorkRecord, setTargetWorkRecord] = useState<WorkRecord | null>(
    null
  );
  const [targetWageRecord, setTargetWageRecord] = useState<WageRecord | null>(
    null
  );
  const [targetPaymentRecord, setTargetPaymentRecord] =
    useState<PaymentRecord | null>(null);
  const [lastSpokenText, setLastSpokenText] = useState<string>('');
  const [voiceUnavailable, setVoiceUnavailable] = useState<boolean>(false);

  const stateRef = useRef({
    workRecords,
    wageRecords,
    paymentRecords,
    profile,
    lastUpdatedIso,
    pendingSync,
  });

  useEffect(() => {
    stateRef.current = {
      workRecords,
      wageRecords,
      paymentRecords,
      profile,
      lastUpdatedIso,
      pendingSync,
    };
    persistSavedState({
      workRecords,
      wageRecords,
      paymentRecords,
      profile,
      lastUpdatedIso,
      pendingSync,
    });
  }, [
    workRecords,
    wageRecords,
    paymentRecords,
    profile,
    lastUpdatedIso,
    pendingSync,
  ]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const { totalEarned, totalReceived, totalPending } = computeLedgerSummary(
    workRecords,
    wageRecords,
    paymentRecords
  );

  const handleSpeak = useCallback(
    (text: string) => {
      setLastSpokenText(text);
      setVoiceUnavailable(false);
      void speakTelugu(text, profile.voiceGuidanceEnabled).then((result) => {
        if (
          profile.voiceGuidanceEnabled &&
          result.quotaExhausted &&
          !result.playedAudio
        ) {
          setVoiceUnavailable(true);
        }
      });
    },
    [profile.voiceGuidanceEnabled]
  );

  const syncWithServer = useCallback(
    async (
      nextWork: WorkRecord[],
      nextWages: WageRecord[],
      nextPayments: PaymentRecord[],
      nextProfile: WorkerProfile,
      options: { announce?: boolean } = {}
    ) => {
      const announce = Boolean(options.announce);
      setIsRefreshing(true);

      const attemptSync = async () => {
        const response = await fetchWithTimeout(
          '/api/records/sync',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              workRecords: nextWork,
              wageRecords: nextWages,
              paymentRecords: nextPayments,
              profile: nextProfile,
            }),
          },
          7000
        );
        if (!response.ok) {
          throw new Error(`Sync status ${response.status}`);
        }
        return (await response.json()) as {
          workRecords?: WorkRecord[];
          wageRecords?: WageRecord[];
          paymentRecords?: PaymentRecord[];
          profile?: WorkerProfile;
          serverTimestamp?: string;
        };
      };

      try {
        let data;
        try {
          data = await attemptSync();
        } catch {
          await new Promise((r) => window.setTimeout(r, 400));
          data = await attemptSync();
        }

        const mergedWork = mergeWorkRecords(
          nextWork,
          Array.isArray(data.workRecords) ? data.workRecords : [],
          nextProfile.workerId
        );
        const mergedWages = mergeWageRecords(
          nextWages,
          Array.isArray(data.wageRecords) ? data.wageRecords : [],
          nextProfile.workerId
        );
        const mergedPayments = mergePaymentRecords(
          nextPayments,
          Array.isArray(data.paymentRecords) ? data.paymentRecords : [],
          nextProfile.workerId
        );

        setWorkRecords(mergedWork);
        setWageRecords(mergedWages);
        setPaymentRecords(mergedPayments);
        if (data.profile && data.profile.name) {
          setProfile((prev) => ({
            ...data.profile,
            ...prev,
            ...nextProfile,
          }));
        }
        setLastUpdatedIso(data.serverTimestamp || new Date().toISOString());
        setPendingSync(false);
        setIsOffline(false);

        if (announce) {
          handleSpeak('తాజా వివరాలు చూపుతున్నాము. అన్ని లెక్కలు సరిగ్గా ఉన్నాయి.');
        }
      } catch {
        const serverAlive = await checkServerReachable();
        if (serverAlive) {
          setIsOffline(false);
          setPendingSync(true);
          if (announce) {
            handleSpeak(
              'వివరాలు తాజా చేయడంలో చిన్న ఆలస్యం జరిగింది. దయచేసి మళ్ళీ ప్రయత్నించండి.'
            );
          }
        } else {
          setIsOffline(true);
          setPendingSync(true);
          const savedLocal = loadSavedState();
          setWorkRecords((prev) =>
            mergeWorkRecords(prev, savedLocal.workRecords, nextProfile.workerId)
          );
          setWageRecords((prev) =>
            mergeWageRecords(prev, savedLocal.wageRecords, nextProfile.workerId)
          );
          setPaymentRecords((prev) =>
            mergePaymentRecords(
              prev,
              savedLocal.paymentRecords,
              nextProfile.workerId
            )
          );
          if (announce) {
            handleSpeak(
              'ప్రస్తుతం ఇంటర్నెట్ అందుబాటులో లేదు. ఫోన్‌లో రాసి ఉంచిన తాజా వివరాలు చూపుతున్నాము.'
            );
          }
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [handleSpeak]
  );

  const handleRefresh = useCallback(() => {
    unlockMobileAudio();
    const current = stateRef.current;
    void syncWithServer(
      current.workRecords,
      current.wageRecords,
      current.paymentRecords,
      current.profile,
      { announce: true }
    );
  }, [syncWithServer]);

  useEffect(() => {
    let offlineVerifyTimer: number | null = null;

    const triggerSync = () => {
      const current = stateRef.current;
      void syncWithServer(
        current.workRecords,
        current.wageRecords,
        current.paymentRecords,
        current.profile,
        { announce: false }
      );
    };

    const handleOnline = () => {
      if (offlineVerifyTimer !== null) {
        window.clearTimeout(offlineVerifyTimer);
        offlineVerifyTimer = null;
      }
      setIsOffline(false);
      triggerSync();
    };

    const handleOffline = () => {
      // Verify against /api/health before showing offline (prevents false mobile switches)
      if (offlineVerifyTimer !== null) {
        window.clearTimeout(offlineVerifyTimer);
      }
      offlineVerifyTimer = window.setTimeout(async () => {
        offlineVerifyTimer = null;
        const alive = await checkServerReachable();
        setIsOffline(!alive);
      }, 900);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        triggerSync();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', triggerSync);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    triggerSync();

    return () => {
      if (offlineVerifyTimer !== null) {
        window.clearTimeout(offlineVerifyTimer);
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', triggerSync);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [syncWithServer]);

  const openVoiceSheet = useCallback(
    (
      mode: VoiceSheetMode,
      targets: {
        work?: WorkRecord | null;
        wage?: WageRecord | null;
        payment?: PaymentRecord | null;
      } = {}
    ) => {
      unlockMobileAudio();
      setVoiceSheetMode(mode);
      setTargetWorkRecord(targets.work ?? null);
      setTargetWageRecord(targets.wage ?? null);
      setTargetPaymentRecord(targets.payment ?? null);
      setVoiceSheetOpen(true);
    },
    []
  );

  const handleSpeakCurrentScreenGuidance = useCallback(() => {
    switch (activeScreen) {
      case 'home':
        handleSpeak(
          profile.name.trim()
            ? 'నమస్కారం! కామ్ సాథికి స్వాగతం. మీ పని వివరాలు చెప్పడానికి మధ్యలో ఉన్న పచ్చ మైక్ బటన్ నొక్కండి.'
            : 'కామ్ సాథీకి స్వాగతం! మీ వివరాలను నమోదు చేసుకుని ప్రారంభించండి.'
        );
        break;
      case 'work':
        handleSpeak(
          workRecords.length === 0
            ? 'ఇంకా పని వివరాలు నమోదు కాలేదు. కొత్త పని చెప్పడానికి పచ్చ మైక్ బటన్ నొక్కండి.'
            : `మీరు మొత్తం ${workRecords.length} రోజుల పని వివరాలు రాసుకున్నారు. కొత్త పని చెప్పడానికి పచ్చ మైక్ బటన్ నొక్కండి.`
        );
        break;
      case 'wages':
        handleSpeak(
          totalEarned === 0 && totalReceived === 0
            ? 'ఇంకా కూలి లేదా చెల్లింపుల వివరాలు నమోదు కాలేదు.'
            : `మీ మొత్తం కూలి ${formatRupeesSpoken(totalEarned)}. ఇప్పటివరకు అందుకున్న డబ్బు ${formatRupeesSpoken(totalReceived)}. ఇంకా రావాల్సిన డబ్బు ${formatRupeesSpoken(totalPending)}.`
        );
        break;
      case 'payments':
        handleSpeak(
          paymentRecords.length === 0
            ? 'ఇంకా చెల్లింపుల వివరాలు నమోదు కాలేదు.'
            : `మీరు ఇప్పటివరకు ${paymentRecords.length} సార్లు మొత్తం ${formatRupeesSpoken(totalReceived)} అందుకున్నారు.`
        );
        break;
      case 'profile':
        handleSpeak(
          profile.name.trim()
            ? `మీ పేరు ${profile.name}. గ్రామం ${profile.village}, ${profile.mandal} మండలం, ${profile.district} జిల్లా. ఈ యాప్ పూర్తిగా తెలుగులో పనిచేస్తుంది.`
            : 'కామ్ సాథీకి స్వాగతం! మీ వివరాలను నమోదు చేసుకుని ప్రారంభించండి.'
        );
        break;
    }
  }, [
    activeScreen,
    handleSpeak,
    workRecords.length,
    totalEarned,
    totalReceived,
    totalPending,
    paymentRecords.length,
    profile.name,
    profile.village,
    profile.mandal,
    profile.district,
  ]);

  const handleConfirmWork = useCallback(
    (draft: VoiceDraftWork, replaceId?: string) => {
      const nowIso = new Date().toISOString();
      const workerId = stateRef.current.profile.workerId;
      const updatedList = replaceId
        ? mergeWorkRecords(
            stateRef.current.workRecords.map((item) =>
              item.id === replaceId
                ? { ...item, ...draft, workerId, updatedAt: nowIso }
                : item
            ),
            [],
            workerId
          )
        : mergeWorkRecords(
            stateRef.current.workRecords,
            [
              {
                id: `work-${Date.now()}`,
                workerId,
                ...draft,
                updatedAt: nowIso,
              },
            ],
            workerId
          );

      setWorkRecords(updatedList);
      setLastUpdatedIso(nowIso);
      setPendingSync(true);
      void syncWithServer(
        updatedList,
        stateRef.current.wageRecords,
        stateRef.current.paymentRecords,
        stateRef.current.profile,
        { announce: false }
      );
    },
    [syncWithServer]
  );

  const handleConfirmWage = useCallback(
    (draft: VoiceDraftWage, replaceId?: string) => {
      const nowIso = new Date().toISOString();
      const workerId = stateRef.current.profile.workerId;
      const updatedWages = replaceId
        ? mergeWageRecords(
            stateRef.current.wageRecords.map((item) =>
              item.id === replaceId
                ? {
                    ...item,
                    ...draft,
                    workerId,
                    previousAmount:
                      item.amount !== draft.amount
                        ? item.amount
                        : item.previousAmount,
                    updatedAt: nowIso,
                  }
                : item
            ),
            [],
            workerId
          )
        : mergeWageRecords(
            stateRef.current.wageRecords,
            [
              {
                id: `wage-${Date.now()}`,
                workerId,
                ...draft,
                updatedAt: nowIso,
              },
            ],
            workerId
          );

      setWageRecords(updatedWages);
      setLastUpdatedIso(nowIso);
      setPendingSync(true);
      void syncWithServer(
        stateRef.current.workRecords,
        updatedWages,
        stateRef.current.paymentRecords,
        stateRef.current.profile,
        { announce: false }
      );
    },
    [syncWithServer]
  );

  const handleConfirmPayment = useCallback(
    (draft: VoiceDraftPayment, replaceId?: string) => {
      const nowIso = new Date().toISOString();
      const workerId = stateRef.current.profile.workerId;
      const updatedPayments = replaceId
        ? mergePaymentRecords(
            stateRef.current.paymentRecords.map((item) =>
              item.id === replaceId
                ? {
                    ...item,
                    ...draft,
                    workerId,
                    previousAmount:
                      item.amount !== draft.amount
                        ? item.amount
                        : item.previousAmount,
                    updatedAt: nowIso,
                  }
                : item
            ),
            [],
            workerId
          )
        : mergePaymentRecords(
            stateRef.current.paymentRecords,
            [
              {
                id: `pay-${Date.now()}`,
                workerId,
                ...draft,
                updatedAt: nowIso,
              },
            ],
            workerId
          );

      setPaymentRecords(updatedPayments);
      setLastUpdatedIso(nowIso);
      setPendingSync(true);
      void syncWithServer(
        stateRef.current.workRecords,
        stateRef.current.wageRecords,
        updatedPayments,
        stateRef.current.profile,
        { announce: false }
      );
    },
    [syncWithServer]
  );

  const handleConfirmProfile = useCallback(
    (draft: VoiceDraftProfile) => {
      const nowIso = new Date().toISOString();
      const updatedProfile: WorkerProfile = {
        ...stateRef.current.profile,
        village: draft.village,
        mandal: draft.mandal,
        primaryWork: draft.primaryWork,
      };
      setProfile(updatedProfile);
      setLastUpdatedIso(nowIso);
      setPendingSync(true);
      void syncWithServer(
        stateRef.current.workRecords,
        stateRef.current.wageRecords,
        stateRef.current.paymentRecords,
        updatedProfile,
        { announce: false }
      );
    },
    [syncWithServer]
  );

  const handleSaveProfileManual = useCallback(
    (updated: {
      name: string;
      phoneDisplay: string;
      village: string;
      mandal: string;
      district: string;
    }) => {
      const nowIso = new Date().toISOString();
      const updatedProfile: WorkerProfile = {
        ...stateRef.current.profile,
        ...updated,
      };
      setProfile(updatedProfile);
      setLastUpdatedIso(nowIso);
      setPendingSync(true);
      void syncWithServer(
        stateRef.current.workRecords,
        stateRef.current.wageRecords,
        stateRef.current.paymentRecords,
        updatedProfile,
        { announce: false }
      );
    },
    [syncWithServer]
  );

  const handleToggleVoiceGuidance = useCallback(() => {
    setProfile((prev) => {
      const nextEnabled = !prev.voiceGuidanceEnabled;
      const msg = nextEnabled
        ? 'మాటల సహాయం వినబడేలా ఉంచాము.'
        : 'మాటల సహాయం ఆపి ఉంచాము.';
      setLastSpokenText(msg);
      if (nextEnabled) {
        void speakTelugu(msg, true);
      } else {
        stopSpeaking();
      }
      return {
        ...prev,
        voiceGuidanceEnabled: nextEnabled,
      };
    });
  }, []);

  const handleResetAllData = useCallback(async () => {
    const oldWorkerId = stateRef.current.profile.workerId;
    stopSpeaking();

    const cleanState = clearSavedState();
    stateRef.current = cleanState;

    setWorkRecords(cleanState.workRecords);
    setWageRecords(cleanState.wageRecords);
    setPaymentRecords(cleanState.paymentRecords);
    setProfile(cleanState.profile);
    setLastUpdatedIso(cleanState.lastUpdatedIso);
    setPendingSync(false);
    setTargetWorkRecord(null);
    setTargetWageRecord(null);
    setTargetPaymentRecord(null);
    setVoiceSheetOpen(false);

    if (typeof navigator === 'undefined' || navigator.onLine) {
      try {
        await fetch('/api/records/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workerId: oldWorkerId }),
        });
      } catch {
        // Local data is already cleared with a fresh workerId
      }
    }

    const msg =
      'పాత వివరాలు మరియు రికార్డులు అన్నీ తొలగించాము. కామ్ సాథీకి స్వాగతం! ఇప్పుడు కొత్త వివరాలను నమోదు చేసుకోండి.';
    setLastSpokenText(msg);
    setVoiceUnavailable(false);
    void speakTelugu(msg, cleanState.profile.voiceGuidanceEnabled).then(
      (result) => {
        if (
          cleanState.profile.voiceGuidanceEnabled &&
          result.quotaExhausted &&
          !result.playedAudio
        ) {
          setVoiceUnavailable(true);
        }
      }
    );
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6FAF6] text-[#0F2417]">
      <HeaderBar
        activeScreen={activeScreen}
        onNavigate={setActiveScreen}
        onOpenVoice={() => openVoiceSheet('general')}
        onSpeakGuidance={handleSpeakCurrentScreenGuidance}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 md:px-6 pt-5 md:pt-8 pb-24 md:pb-12 space-y-5">
        <SyncStatusBar
          lastUpdatedIso={lastUpdatedIso}
          isOffline={isOffline}
          pendingSync={pendingSync}
          isRefreshing={isRefreshing}
          onRefresh={handleRefresh}
        />

        {!voiceSheetOpen && lastSpokenText && (
          <SpokenResponseBanner
            message={lastSpokenText}
            voiceUnavailable={voiceUnavailable}
            onReplay={() => {
              setVoiceUnavailable(false);
              void speakTelugu(lastSpokenText, true).then((result) => {
                if (result.quotaExhausted && !result.playedAudio) {
                  setVoiceUnavailable(true);
                }
              });
            }}
            onDismiss={() => {
              stopSpeaking();
              setLastSpokenText('');
              setVoiceUnavailable(false);
            }}
          />
        )}

        {activeScreen === 'home' && (
          <HomeScreen
            workerName={profile.name}
            workerVillage={profile.village}
            workCount={workRecords.length}
            pendingAmount={totalPending}
            receivedAmount={totalReceived}
            onOpenVoice={() => openVoiceSheet('general')}
            onNavigate={setActiveScreen}
            onSpeak={handleSpeak}
          />
        )}

        {activeScreen === 'work' && (
          <MyWorkScreen
            records={workRecords}
            onAddWorkByVoice={() => openVoiceSheet('add_work')}
            onCorrectWorkByVoice={(record) =>
              openVoiceSheet('correct_work', { work: record })
            }
            onSpeak={handleSpeak}
          />
        )}

        {activeScreen === 'wages' && (
          <MyWagesScreen
            workRecords={workRecords}
            wageRecords={wageRecords}
            paymentRecords={paymentRecords}
            onAddWageByVoice={() => openVoiceSheet('add_wage')}
            onCorrectWageByVoice={(wage) =>
              openVoiceSheet('correct_wage', { wage })
            }
            onAddPaymentByVoice={() => openVoiceSheet('add_payment')}
            onAskWageQuestionByVoice={() => openVoiceSheet('general')}
            onSpeak={handleSpeak}
          />
        )}

        {activeScreen === 'payments' && (
          <PaymentHistoryScreen
            payments={paymentRecords}
            onAddPaymentByVoice={() => openVoiceSheet('add_payment')}
            onCorrectPaymentByVoice={(payment) =>
              openVoiceSheet('correct_payment', { payment })
            }
            onSpeak={handleSpeak}
          />
        )}

        {activeScreen === 'profile' && (
          <ProfileScreen
            profile={profile}
            workCount={workRecords.length}
            wageCount={wageRecords.length}
            paymentCount={paymentRecords.length}
            onToggleVoiceGuidance={handleToggleVoiceGuidance}
            onUpdateProfileByVoice={() => openVoiceSheet('update_profile')}
            onSaveProfile={handleSaveProfileManual}
            onResetAllData={handleResetAllData}
            onSpeak={handleSpeak}
          />
        )}
      </main>

      <BottomNav activeScreen={activeScreen} onNavigate={setActiveScreen} />

      <VoiceAssistantSheet
        isOpen={voiceSheetOpen}
        mode={voiceSheetMode}
        targetWorkRecord={targetWorkRecord}
        targetWageRecord={targetWageRecord}
        targetPaymentRecord={targetPaymentRecord}
        workRecords={workRecords}
        wageRecords={wageRecords}
        paymentRecords={paymentRecords}
        onClose={() => setVoiceSheetOpen(false)}
        onSpeak={handleSpeak}
        onConfirmWork={handleConfirmWork}
        onConfirmWage={handleConfirmWage}
        onConfirmPayment={handleConfirmPayment}
        onConfirmProfile={handleConfirmProfile}
        onNavigateScreen={setActiveScreen}
      />
    </div>
  );
}
