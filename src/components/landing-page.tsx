"use client";

import React, { useState, useEffect } from "react";
import {
  Sparkles,
  Calendar,
  Utensils,
  Moon,
  Image as ImageIcon,
  Globe2,
  ArrowRight,
  Eye,
  Star,
  Info,
} from "lucide-react";
import { signIn } from "next-auth/react";
import { ChangelogModal } from "./changelog-modal";
import { buildJoinCallbackUrl } from "@/lib/invite";
import { useTranslation, LOCALE_OPTIONS } from "@/lib/i18n";

interface LandingPageProps {
  onExploreDemo: () => void;
  onJoinCodeSubmit?: (code: string) => void;
  pendingJoinCode?: string;
  onLaunchComet?: (options: {
    name: string;
    creatorName: string;
    ttlDays: number;
  }) => Promise<void> | void;
}

export function LandingPage({
  onExploreDemo,
  onJoinCodeSubmit,
  pendingJoinCode = "",
  onLaunchComet,
}: LandingPageProps) {
  const { locale, setLocale, t } = useTranslation();
  const [quickJoinCode, setQuickJoinCode] = useState(pendingJoinCode);
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [cometName, setCometName] = useState("");
  const [cometCreator, setCometCreator] = useState("");
  const [cometTtlDays, setCometTtlDays] = useState<number>(150);
  const [isLaunchingComet, setIsLaunchingComet] = useState(false);

  useEffect(() => {
    if (pendingJoinCode) {
      setQuickJoinCode(pendingJoinCode);
    }
  }, [pendingJoinCode]);

  const googleSignInCallbackUrl = buildJoinCallbackUrl(pendingJoinCode);

  const handleGoogleSignIn = () => {
    signIn("google", { callbackUrl: googleSignInCallbackUrl });
  };

  const handleQuickJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickJoinCode.trim()) {
      if (onJoinCodeSubmit) {
        onJoinCodeSubmit(quickJoinCode.trim());
      } else {
        signIn("google");
      }
    }
  };

  const handleCreateCometSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cometName.trim() || !onLaunchComet) return;
    setIsLaunchingComet(true);
    try {
      await onLaunchComet({
        name: cometName.trim(),
        creatorName: cometCreator.trim() || t("landing.cometHostDefault"),
        ttlDays: cometTtlDays,
      });
    } finally {
      setIsLaunchingComet(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-cosmos-void text-slate-100 flex flex-col overflow-y-auto selection:bg-purple-600 selection:text-white">
      {/* Changelog Modal */}
      <ChangelogModal isOpen={isChangelogOpen} onClose={() => setIsChangelogOpen(false)} />

      {/* Ambient Celestial Glows */}
      <div className="fixed top-[-10%] left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-purple-600/15 rounded-full blur-[130px] pointer-events-none" />
      <div className="fixed top-[40%] left-[-10%] w-[500px] h-[400px] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="fixed bottom-[-10%] right-[-10%] w-[600px] h-[500px] bg-cyan-600/10 rounded-full blur-[140px] pointer-events-none" />

      {/* Top Navbar */}
      <header className="w-full max-w-7xl mx-auto px-3 sm:px-6 h-20 flex items-center justify-between gap-2 relative z-20">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="p-2 sm:p-2.5 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/30 shrink-0">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-base sm:text-xl font-black tracking-tight text-white block leading-tight truncate">
              Jlight<span className="text-starlight">Calendar</span>
            </span>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 hidden sm:block truncate">
              {t("landing.tagline")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Mobile Compact 1-Tap Language Toggle (<640px) */}
          <button
            type="button"
            data-testid="locale-switcher-mobile"
            onClick={() => setLocale(locale === "en" ? "es" : "en")}
            aria-label={t("common.switchLanguage")}
            title={t("common.switchLanguage")}
            className="sm:hidden min-w-[48px] min-h-[48px] px-2.5 rounded-xl bg-cosmos-surface hover:bg-cosmos-cardHover border border-cosmos-border text-xs font-mono font-extrabold text-cosmos-text flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <span className="text-starlight text-[11px] font-bold">
              {locale === "en" ? "EN" : "ES"}
            </span>
          </button>

          {/* Desktop/Tablet Segmented Language Switcher Pill (>=640px) */}
          <div
            data-testid="locale-switcher"
            role="group"
            aria-label={t("common.switchLanguage")}
            className="hidden sm:flex items-center p-0.5 rounded-xl bg-cosmos-surface border border-cosmos-border"
          >
            {LOCALE_OPTIONS.map((opt) => {
              const isSelected = locale === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`locale-option-${opt.id}`}
                  onClick={() => setLocale(opt.id)}
                  aria-pressed={isSelected}
                  title={opt.nativeName}
                  className={`min-w-[48px] min-h-[44px] px-2.5 rounded-lg text-xs font-extrabold transition flex items-center justify-center cursor-pointer ${
                    isSelected
                      ? "theme-focus-pill"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Changelog Info Button */}
          <button
            onClick={() => setIsChangelogOpen(true)}
            aria-label={t("landing.whatsNewAria")}
            className="flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-cosmos-surface hover:bg-cosmos-cardHover border border-cosmos-border text-xs font-bold text-slate-300 hover:text-white transition min-w-[48px] min-h-[48px]"
            title={t("landing.whatsNewTooltip")}
          >
            <Info className="w-4 h-4 text-starlight shrink-0" />
            <span className="hidden md:inline">{t("landing.whatsNew")}</span>
          </button>

          <button
            onClick={onExploreDemo}
            className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl bg-cosmos-surface hover:bg-cosmos-cardHover border border-cosmos-border text-xs font-bold text-slate-300 hover:text-white transition min-h-[48px]"
          >
            <Eye className="w-4 h-4 text-starlight-cyan" />
            <span>{t("landing.tryLiveDemo")}</span>
          </button>

          <button
            onClick={handleGoogleSignIn}
            className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-xs font-bold text-white shadow-lg shadow-purple-500/25 transition min-h-[48px]"
          >
            <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span className="hidden sm:inline">{t("landing.signInWithGoogle")}</span>
            <span className="sm:hidden">{t("header.loginShort")}</span>
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center text-center px-4 sm:px-6 pt-10 pb-16 relative z-10 max-w-5xl mx-auto">
        {/* Pending Galaxy Invite Banner (when opened via /?join=GLX-...) */}
        {pendingJoinCode && (
          <div className="mb-6 w-full max-w-2xl rounded-2xl bg-gradient-to-r from-purple-950/90 via-indigo-950/90 to-purple-950/90 border border-purple-400/50 p-4 sm:p-5 text-left shadow-xl shadow-purple-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-purple-600/30 text-starlight shrink-0">
                <Globe2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-purple-300">
                  {t("landing.galaxyInviteReady")}
                </p>
                <h2 className="text-base sm:text-lg font-black text-white leading-snug">
                  {t("landing.joinWithCode")}{" "}
                  <span className="font-mono text-starlight">
                    {pendingJoinCode}
                  </span>
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {t("landing.inviteBannerDesc")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-extrabold text-xs shadow-lg shadow-purple-500/30 transition shrink-0 min-h-[48px]"
            >
              <span>{t("landing.signInToJoin")}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-bold mb-6 backdrop-blur-sm">
          <Sparkles className="w-3.5 h-3.5 text-starlight" />
          <span>{t("landing.heroBadge")}</span>
        </div>

        <h1 className="text-4xl sm:text-6xl md:text-7xl font-black tracking-tight leading-[1.1] max-w-4xl text-transparent bg-clip-text bg-gradient-to-r from-white via-purple-100 to-starlight">
          {t("landing.heroTitle")}
        </h1>

        <p className="mt-6 text-base sm:text-xl text-slate-300 max-w-2xl font-medium leading-relaxed">
          {t("landing.heroSubtitle")}
        </p>

        {/* Primary CTA Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto">
          <button
            onClick={handleGoogleSignIn}
            className="w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4 rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-extrabold text-base shadow-xl shadow-purple-500/30 transition transform hover:scale-[1.02] min-h-[52px]"
          >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
            <span>{t("landing.ctaSignIn")}</span>
            <ArrowRight className="w-4 h-4 ml-1" />
          </button>

          <button
            onClick={onExploreDemo}
            className="w-full sm:w-auto flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl bg-cosmos-surface hover:bg-cosmos-cardHover border border-cosmos-border hover:border-purple-500/50 text-slate-200 font-bold text-base transition min-h-[52px]"
          >
            <Eye className="w-5 h-5 text-starlight-cyan" />
            <span>{t("landing.ctaSample")}</span>
          </button>
        </div>

        {/* Join with Galaxy or Comet Code Bar */}
        <form
          onSubmit={handleQuickJoin}
          className="mt-6 flex flex-col sm:flex-row items-center gap-2 p-1.5 rounded-2xl bg-cosmos-card/80 border border-cosmos-border backdrop-blur-md max-w-md w-full"
        >
          <input
            type="text"
            value={quickJoinCode}
            onChange={(e) => setQuickJoinCode(e.target.value.toUpperCase())}
            placeholder={t("landing.joinPlaceholder")}
            className="w-full bg-transparent px-4 py-2 text-xs font-mono font-bold text-white placeholder-slate-500 focus:outline-none uppercase min-h-[44px]"
          />
          <button
            type="submit"
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-cosmos-surface hover:bg-purple-600/40 text-starlight text-xs font-bold border border-purple-500/30 transition flex items-center justify-center gap-1.5 shrink-0 min-h-[44px]"
          >
            <span>{t("landing.openCalendar")}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        {/* Instant Ephemeral Comet Builder Card (No Sign-In Required) */}
        {onLaunchComet && (
          <div className="mt-8 w-full max-w-3xl rounded-3xl bg-gradient-to-br from-cyan-950/60 via-cosmos-card/90 to-indigo-950/60 border border-cyan-500/30 p-5 sm:p-6 text-left shadow-xl shadow-cyan-500/10 backdrop-blur-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">☄️</span>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-white flex items-center flex-wrap gap-2">
                    <span>{t("landing.cometTitle")}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                      {t("landing.noAccountNeeded")}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-300">
                    {t("landing.cometDesc")}
                  </p>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleCreateCometSubmit}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-cyan-300 mb-1">
                  {t("landing.cometNameLabel")}
                </label>
                <input
                  type="text"
                  required
                  value={cometName}
                  onChange={(e) => setCometName(e.target.value)}
                  placeholder={t("landing.cometNamePlaceholder")}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-cosmos-surface/90 border border-cosmos-border text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 min-h-[48px]"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  {t("landing.yourNameLabel")}
                </label>
                <input
                  type="text"
                  value={cometCreator}
                  onChange={(e) => setCometCreator(e.target.value)}
                  placeholder={t("landing.yourNamePlaceholder")}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-cosmos-surface/90 border border-cosmos-border text-xs font-bold text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 min-h-[48px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  {t("landing.keepForLabel")}
                </label>
                <select
                  value={cometTtlDays}
                  onChange={(e) => setCometTtlDays(Number(e.target.value))}
                  className="w-full px-2.5 py-2.5 rounded-xl bg-cosmos-surface/90 border border-cosmos-border text-xs font-bold text-white focus:outline-none focus:border-cyan-400 min-h-[48px]"
                >
                  <option value={7}>{t("landing.ttl7Days")}</option>
                  <option value={30}>{t("landing.ttl30Days")}</option>
                  <option value={90}>{t("landing.ttl90Days")}</option>
                  <option value={150}>{t("landing.ttl5Months")}</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={isLaunchingComet || !cometName.trim()}
                  className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white text-xs font-extrabold shadow-lg shadow-cyan-500/25 transition flex items-center justify-center gap-1.5 min-h-[48px]"
                >
                  <span>
                    {isLaunchingComet ? t("landing.creating") : t("landing.createComet")}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Features Grid */}
        <div className="mt-16 sm:mt-24 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-left w-full">
          {/* Feature 1 */}
          <div className="p-6 rounded-3xl bg-cosmos-card/70 border border-cosmos-border backdrop-blur-md hover:border-purple-500/40 transition">
            <div className="w-12 h-12 rounded-2xl bg-purple-600/20 text-starlight-purple flex items-center justify-center mb-4">
              <Globe2 className="w-6 h-6 text-starlight" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              {t("landing.feature1Title")}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t("landing.feature1Desc")}
            </p>
          </div>

          {/* Feature 2 */}
          <div className="p-6 rounded-3xl bg-cosmos-card/70 border border-cosmos-border backdrop-blur-md hover:border-purple-500/40 transition">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600/20 text-emerald-400 flex items-center justify-center mb-4">
              <ImageIcon className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              {t("landing.feature2Title")}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t("landing.feature2Desc")}
            </p>
          </div>

          {/* Feature 3 */}
          <div className="p-6 rounded-3xl bg-cosmos-card/70 border border-cosmos-border backdrop-blur-md hover:border-purple-500/40 transition">
            <div className="w-12 h-12 rounded-2xl bg-amber-600/20 text-amber-400 flex items-center justify-center mb-4">
              <Star className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              {t("landing.feature3Title")}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t("landing.feature3Desc")}
            </p>
          </div>

          {/* Feature 4 */}
          <div className="p-6 rounded-3xl bg-cosmos-card/70 border border-cosmos-border backdrop-blur-md hover:border-purple-500/40 transition">
            <div className="w-12 h-12 rounded-2xl bg-cyan-600/20 text-cyan-400 flex items-center justify-center mb-4">
              <Calendar className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              {t("landing.feature4Title")}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t("landing.feature4Desc")}
            </p>
          </div>

          {/* Feature 5 */}
          <div className="p-6 rounded-3xl bg-cosmos-card/70 border border-cosmos-border backdrop-blur-md hover:border-purple-500/40 transition">
            <div className="w-12 h-12 rounded-2xl bg-rose-600/20 text-rose-400 flex items-center justify-center mb-4">
              <Utensils className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              {t("landing.feature5Title")}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t("landing.feature5Desc")}
            </p>
          </div>

          {/* Feature 6 */}
          <div className="p-6 rounded-3xl bg-cosmos-card/70 border border-cosmos-border backdrop-blur-md hover:border-purple-500/40 transition">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center mb-4">
              <Moon className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">
              {t("landing.feature6Title")}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t("landing.feature6Desc")}
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-cosmos-border/60 py-6 px-4 text-center text-xs text-slate-500 relative z-10">
        <p>{t("landing.footer")}</p>
      </footer>
    </div>
  );
}
