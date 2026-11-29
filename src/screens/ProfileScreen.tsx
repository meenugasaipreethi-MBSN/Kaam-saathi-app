import { FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Languages,
  MapPin,
  Mic,
  Pencil,
  Phone,
  Save,
  Trash2,
  User,
  UserPlus,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import { VoiceGuidanceBar } from '../components/VoiceGuidanceBar';
import { WorkerProfile } from '../types/kaamSaathi';

interface ProfileFormValues {
  name: string;
  phoneDisplay: string;
  village: string;
  mandal: string;
  district: string;
}

interface ProfileScreenProps {
  profile: WorkerProfile;
  workCount: number;
  wageCount: number;
  paymentCount: number;
  onToggleVoiceGuidance: () => void;
  onUpdateProfileByVoice: () => void;
  onSaveProfile: (values: ProfileFormValues) => void;
  onResetAllData: () => void | Promise<void>;
  onSpeak: (text: string) => void;
}

export function ProfileScreen({
  profile,
  workCount,
  wageCount,
  paymentCount,
  onToggleVoiceGuidance,
  onUpdateProfileByVoice,
  onSaveProfile,
  onResetAllData,
  onSpeak,
}: ProfileScreenProps) {
  const isProfileEmpty =
    !profile.name.trim() &&
    !profile.phoneDisplay.trim() &&
    !profile.village.trim() &&
    !profile.mandal.trim() &&
    !profile.district.trim();
  const [isEditing, setIsEditing] = useState(isProfileEmpty);
  const [formValues, setFormValues] = useState<ProfileFormValues>({
    name: profile.name,
    phoneDisplay: profile.phoneDisplay,
    village: profile.village,
    mandal: profile.mandal,
    district: profile.district,
  });
  const [errorMessage, setErrorMessage] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetDoneNotice, setResetDoneNotice] = useState(false);

  const hasAnyData =
    !isProfileEmpty ||
    Boolean(profile.primaryWork.trim()) ||
    workCount > 0 ||
    wageCount > 0 ||
    paymentCount > 0;

  useEffect(() => {
    setFormValues({
      name: profile.name,
      phoneDisplay: profile.phoneDisplay,
      village: profile.village,
      mandal: profile.mandal,
      district: profile.district,
    });
    if (
      !profile.name.trim() &&
      !profile.phoneDisplay.trim() &&
      !profile.village.trim() &&
      !profile.mandal.trim() &&
      !profile.district.trim()
    ) {
      setIsEditing(true);
    }
  }, [profile]);

  const guidanceText = isProfileEmpty
    ? 'కామ్ సాథీకి స్వాగతం! మీ వివరాలను నమోదు చేసుకుని ప్రారంభించండి.'
    : isEditing
      ? 'మీ పేరు, మొబైల్ నంబర్, గ్రామం, మండలం మరియు జిల్లా వివరాలను ఇక్కడ రాసి ఉంచండి.'
      : `మీ పేరు ${profile.name}. గ్రామం ${profile.village}, ${profile.mandal} మండలం, ${profile.district} జిల్లా. ఈ యాప్ పూర్తిగా తెలుగులో మాత్రమే పనిచేస్తుంది.`;

  const handleStartEdit = () => {
    setFormValues({
      name: profile.name,
      phoneDisplay: profile.phoneDisplay,
      village: profile.village,
      mandal: profile.mandal,
      district: profile.district,
    });
    setErrorMessage('');
    setSavedNotice(false);
    setIsEditing(true);
    onSpeak('మీ వివరాలను ఇక్కడ రాసి ఉంచవచ్చు.');
  };

  const handleCancelEdit = () => {
    setFormValues({
      name: profile.name,
      phoneDisplay: profile.phoneDisplay,
      village: profile.village,
      mandal: profile.mandal,
      district: profile.district,
    });
    setErrorMessage('');
    setIsEditing(false);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned: ProfileFormValues = {
      name: formValues.name.trim(),
      phoneDisplay: formValues.phoneDisplay.trim(),
      village: formValues.village.trim(),
      mandal: formValues.mandal.trim(),
      district: formValues.district.trim(),
    };

    if (
      !cleaned.name ||
      !cleaned.phoneDisplay ||
      !cleaned.village ||
      !cleaned.mandal ||
      !cleaned.district
    ) {
      const err = 'దయచేసి అన్ని వివరాలను పూరించండి.';
      setErrorMessage(err);
      onSpeak(err);
      return;
    }

    onSaveProfile(cleaned);
    setErrorMessage('');
    setIsEditing(false);
    setResetDoneNotice(false);
    setSavedNotice(true);
    onSpeak('సరేనండి, మీ వివరాలు రాసుకున్నాము.');
  };

  const handleRequestReset = () => {
    setResetDoneNotice(false);
    setSavedNotice(false);
    setConfirmingReset(true);
    onSpeak(
      'మీరు ప్రస్తుత వ్యక్తిగత వివరాలు మరియు అన్ని పని, కూలి, చెల్లింపు రికార్డులను తొలగించాలనుకుంటున్నారా? తొలగించాక పాత వివరాలు తిరిగి రావు.'
    );
  };

  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      await onResetAllData();
      setConfirmingReset(false);
      setErrorMessage('');
      setSavedNotice(false);
      setResetDoneNotice(true);
      setIsEditing(true);
    } finally {
      setIsResetting(false);
    }
  };

  const handleCancelReset = () => {
    setConfirmingReset(false);
    onSpeak('సరేనండి, మీ వివరాలు అలాగే ఉంచాము.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#0F2417]">
            నా వివరాలు
          </h1>
          <p className="text-sm md:text-base text-[#4B6153] mt-1">
            మీ ఖాతా మరియు భాషా వివరాలు
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isEditing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="min-h-[52px] px-5 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-sm active:scale-[0.98] transition-transform whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-green-800"
            >
              <Pencil className="w-5 h-5" aria-hidden="true" />
              <span>వివరాలు మార్చండి</span>
            </button>
          )}

          <button
            type="button"
            onClick={onUpdateProfileByVoice}
            className="min-h-[52px] px-5 py-3 rounded-2xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 font-bold text-base flex items-center justify-center gap-2.5 active:scale-[0.98] transition-transform whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-green-700"
          >
            <Mic className="w-5 h-5 text-green-700" aria-hidden="true" />
            <span>మాట్లాడి మార్చండి</span>
          </button>
        </div>
      </div>

      <VoiceGuidanceBar
        message={guidanceText}
        onSpeak={() => onSpeak(guidanceText)}
      />

      {savedNotice && !isEditing && (
        <div
          role="status"
          className="bg-green-100 border border-green-700/30 text-green-950 rounded-2xl p-4 flex items-center gap-3"
        >
          <CheckCircle2
            className="w-6 h-6 text-green-700 shrink-0"
            aria-hidden="true"
          />
          <p className="text-base font-bold">
            బాగుంది! మీ వివరాలు రాసుకున్నాము.
          </p>
        </div>
      )}

      {resetDoneNotice && (
        <div
          role="status"
          className="bg-green-50 border border-green-700/30 text-green-950 rounded-2xl p-4 flex items-center gap-3"
        >
          <UserPlus
            className="w-6 h-6 text-green-700 shrink-0"
            aria-hidden="true"
          />
          <p className="text-base font-bold">
            పాత వివరాలు మరియు రికార్డులు తొలగించాము. కింద కొత్త వారి వివరాలను నమోదు చేయండి.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-green-900/12 rounded-3xl p-6 space-y-5">
          {isEditing ? (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-green-900/10">
                <h2 className="text-xl font-bold text-[#0F2417]">
                  మీ వివరాలు మార్చండి
                </h2>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  aria-label="రద్దు చేయండి"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-green-50 hover:bg-green-100 text-green-900 flex items-center justify-center"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="bg-amber-50 border border-amber-700/30 text-amber-950 rounded-2xl p-3.5 text-sm font-bold"
                >
                  {errorMessage}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="profile-name"
                    className="block text-base font-bold text-[#0F2417] mb-1.5"
                  >
                    పేరు
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={formValues.name}
                    onChange={(e) => {
                      setSavedNotice(false);
                      setFormValues((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }));
                    }}
                    placeholder="మీ పేరు రాయండి"
                    className="w-full min-h-[54px] px-4 py-3 text-lg font-semibold text-[#0F2417] bg-[#F7FAF7] border-2 border-green-900/20 rounded-2xl focus:outline-none focus:border-green-700 focus:bg-white transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-phone"
                    className="block text-base font-bold text-[#0F2417] mb-1.5"
                  >
                    మొబైల్ నంబర్
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    inputMode="numeric"
                    value={formValues.phoneDisplay}
                    onChange={(e) => {
                      setSavedNotice(false);
                      setFormValues((prev) => ({
                        ...prev,
                        phoneDisplay: e.target.value,
                      }));
                    }}
                    placeholder="10 అంకెల మొబైల్ నంబర్"
                    className="w-full min-h-[54px] px-4 py-3 text-lg font-semibold text-[#0F2417] bg-[#F7FAF7] border-2 border-green-900/20 rounded-2xl tabular-nums focus:outline-none focus:border-green-700 focus:bg-white transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="profile-village"
                      className="block text-base font-bold text-[#0F2417] mb-1.5"
                    >
                      గ్రామం
                    </label>
                    <input
                      id="profile-village"
                      type="text"
                      value={formValues.village}
                      onChange={(e) => {
                        setSavedNotice(false);
                        setFormValues((prev) => ({
                          ...prev,
                          village: e.target.value,
                        }));
                      }}
                      placeholder="గ్రామం పేరు"
                      className="w-full min-h-[54px] px-4 py-3 text-lg font-semibold text-[#0F2417] bg-[#F7FAF7] border-2 border-green-900/20 rounded-2xl focus:outline-none focus:border-green-700 focus:bg-white transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="profile-mandal"
                      className="block text-base font-bold text-[#0F2417] mb-1.5"
                    >
                      మండలం
                    </label>
                    <input
                      id="profile-mandal"
                      type="text"
                      value={formValues.mandal}
                      onChange={(e) => {
                        setSavedNotice(false);
                        setFormValues((prev) => ({
                          ...prev,
                          mandal: e.target.value,
                        }));
                      }}
                      placeholder="మండలం పేరు"
                      className="w-full min-h-[54px] px-4 py-3 text-lg font-semibold text-[#0F2417] bg-[#F7FAF7] border-2 border-green-900/20 rounded-2xl focus:outline-none focus:border-green-700 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-district"
                    className="block text-base font-bold text-[#0F2417] mb-1.5"
                  >
                    జిల్లా
                  </label>
                  <input
                    id="profile-district"
                    type="text"
                    value={formValues.district}
                    onChange={(e) => {
                      setSavedNotice(false);
                      setFormValues((prev) => ({
                        ...prev,
                        district: e.target.value,
                      }));
                    }}
                    placeholder="జిల్లా పేరు"
                    className="w-full min-h-[54px] px-4 py-3 text-lg font-semibold text-[#0F2417] bg-[#F7FAF7] border-2 border-green-900/20 rounded-2xl focus:outline-none focus:border-green-700 focus:bg-white transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="submit"
                  className="min-h-[54px] px-6 py-3 rounded-2xl bg-green-700 hover:bg-green-800 text-white font-bold text-lg flex items-center justify-center gap-2.5 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-800"
                >
                  <Save className="w-5 h-5" aria-hidden="true" />
                  <span>ఉంచండి</span>
                </button>

                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="min-h-[54px] px-6 py-3 rounded-2xl bg-green-50 hover:bg-green-100 text-green-900 border border-green-800/20 font-bold text-lg flex items-center justify-center gap-2 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-700"
                >
                  <span>రద్దు చేయండి</span>
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-green-900/10">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-green-700 text-white flex items-center justify-center shrink-0">
                    <User className="w-8 h-8" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#4B6153]">
                      కార్మికుడి పేరు
                    </p>
                    <h2 className="text-2xl font-bold text-[#0F2417]">
                      {profile.name || 'ఇంకా నమోదు కాలేదు'}
                    </h2>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex items-start gap-3">
                  <Phone
                    className="w-5 h-5 text-green-700 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#4B6153]">
                      మొబైల్ నంబర్
                    </p>
                    <p className="text-base font-bold text-[#0F2417] tabular-nums">
                      {profile.phoneDisplay || 'ఇంకా నమోదు కాలేదు'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Wrench
                    className="w-5 h-5 text-green-700 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#4B6153]">
                      ప్రధాన పని
                    </p>
                    <p className="text-base font-bold text-[#0F2417]">
                      {profile.primaryWork || 'ఇంకా నమోదు కాలేదు'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin
                    className="w-5 h-5 text-green-700 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#4B6153]">గ్రామం</p>
                    <p className="text-base font-bold text-[#0F2417]">
                      {profile.village || 'ఇంకా నమోదు కాలేదు'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin
                    className="w-5 h-5 text-green-700 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#4B6153]">
                      మండలం
                    </p>
                    <p className="text-base font-bold text-[#0F2417]">
                      {profile.mandal || 'ఇంకా నమోదు కాలేదు'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 sm:col-span-2">
                  <MapPin
                    className="w-5 h-5 text-green-700 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#4B6153]">జిల్లా</p>
                    <p className="text-base font-bold text-[#0F2417]">
                      {profile.district || 'ఇంకా నమోదు కాలేదు'}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-green-900/12 rounded-3xl p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-start gap-3 pb-4 border-b border-green-900/10">
              <div className="w-11 h-11 rounded-2xl bg-green-100 text-green-800 flex items-center justify-center shrink-0">
                <Languages className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#4B6153]">
                  ఎంచుకున్న భాష
                </p>
                <p className="text-lg font-bold text-green-800">
                  {profile.languageLabel}
                </p>
                <p className="text-xs text-[#4B6153] mt-1">
                  అన్ని సూచనలు మరియు సమాధానాలు తెలుగులోనే ఉంటాయి.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-green-50 text-green-800 flex items-center justify-center shrink-0">
                  <Volume2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-base font-bold text-[#0F2417]">
                    మాటల సహాయం
                  </p>
                  <p className="text-xs text-[#4B6153]">
                    {profile.voiceGuidanceEnabled
                      ? 'మాటలు వినబడతాయి'
                      : 'మాటలు ఆపి ఉంచాము'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={profile.voiceGuidanceEnabled}
                onClick={onToggleVoiceGuidance}
                className={`min-h-[44px] px-4 py-2 rounded-xl font-bold text-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-green-700 ${
                  profile.voiceGuidanceEnabled
                    ? 'bg-green-700 text-white'
                    : 'bg-green-50 text-green-900 border border-green-800/20'
                }`}
              >
                {profile.voiceGuidanceEnabled ? 'వినబడాలి' : 'వద్దు'}
              </button>
            </div>
          </div>

          <div className="bg-[#F2F8F3] border border-green-900/10 rounded-2xl p-4">
            <p className="text-sm font-semibold text-[#243B2C] leading-relaxed">
              మీ పేరు, ఊరు వివరాలను మాత్రమే ఇక్కడ రాసి మార్చవచ్చు. పని మరియు కూలి వివరాలు మాటలతోనే రాసుకుంటాము.
            </p>
          </div>
        </section>
      </div>

      <section
        aria-label="పాత వివరాలు తొలగించి కొత్త ఖాతా ప్రారంభించండి"
        className="bg-white border border-red-900/15 rounded-3xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg md:text-xl font-bold text-[#0F2417]">
              కొత్త వినియోగదారు / పాత వివరాలు తొలగించండి
            </h2>
            <p className="text-sm text-[#4B6153] leading-relaxed">
              ప్రస్తుత వ్యక్తిగత వివరాలు, పని, కూలి మరియు చెల్లింపుల రికార్డులన్నీ తొలగించి కొత్త వారి వివరాలను నమోదు చేయవచ్చు.
            </p>
          </div>

          {!confirmingReset && (
            <button
              type="button"
              disabled={!hasAnyData || isResetting}
              onClick={handleRequestReset}
              className="min-h-[52px] px-5 py-3 rounded-2xl bg-red-50 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed text-red-900 border border-red-700/25 font-bold text-base flex items-center justify-center gap-2.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-red-700"
            >
              <Trash2 className="w-5 h-5 text-red-700" aria-hidden="true" />
              <span>పాత వివరాలు & డేటా తొలగించండి</span>
            </button>
          )}
        </div>

        {!hasAnyData && !confirmingReset && (
          <p className="text-xs font-semibold text-[#4B6153]">
            ప్రస్తుతం తొలగించడానికి సేవ్ చేసిన వివరాలు లేదా రికార్డులు లేవు.
          </p>
        )}

        {confirmingReset && (
          <div
            role="alertdialog"
            aria-label="వివరాలు తొలగింపు నిర్ధారణ"
            className="bg-amber-50 border-2 border-red-700/30 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="w-6 h-6 text-red-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-2">
                <p className="text-base md:text-lg font-bold text-[#0F2417]">
                  మీరు నిజంగానే ఈ వివరాలు మరియు డేటా మొత్తం తొలగించాలనుకుంటున్నారా?
                </p>
                <p className="text-sm font-medium text-[#3D5245] leading-relaxed">
                  తొలగిస్తే ఈ కింది సమాచారం తిరిగి రాదు — ఆ తర్వాత కొత్త కార్మికుల వివరాలు నమోదు చేయవచ్చు:
                </p>
                <div className="flex flex-wrap gap-3 text-sm font-bold text-red-950 pt-1">
                  <span>పేరు: {profile.name || 'నమోదు లేదు'}</span>
                  <span>· పని రికార్డులు: {workCount}</span>
                  <span>· కూలి వివరాలు: {wageCount}</span>
                  <span>· చెల్లింపులు: {paymentCount}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => void handleConfirmReset()}
                className="min-h-[52px] px-5 py-3 rounded-2xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-red-800"
              >
                <Trash2 className="w-5 h-5" aria-hidden="true" />
                <span>
                  {isResetting ? 'తొలగిస్తున్నాము...' : 'అవును, అన్నీ తొలగించండి'}
                </span>
              </button>

              <button
                type="button"
                disabled={isResetting}
                onClick={handleCancelReset}
                className="min-h-[52px] px-5 py-3 rounded-2xl bg-white hover:bg-green-50 text-green-900 border border-green-800/20 font-bold text-base active:scale-[0.98] transition-transform focus-visible:outline-2 focus-visible:outline-green-700"
              >
                వద్దు, అలాగే ఉంచండి
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
