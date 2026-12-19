import type { ReactNode } from 'react';
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  CalendarCheck,
  Database,
  Menu,
  X,
  Upload,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import type { PageId } from '../types/programme';

interface LayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  isSampleData: boolean;
  onResetSampleClick: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: PageId; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'beneficiaries', label: 'Beneficiaries', shortLabel: 'People', icon: Users },
  { id: 'activities', label: 'Activity Tracking', shortLabel: 'Activities', icon: ClipboardList },
  { id: 'attendance', label: 'Attendance Monitoring', shortLabel: 'Attendance', icon: CalendarCheck },
  { id: 'insights', label: 'AI Insights', shortLabel: 'Insights', icon: Sparkles },
  { id: 'data', label: 'Data Management', shortLabel: 'Data', icon: Database },
];

const MOBILE_TABS: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'beneficiaries', label: 'People', icon: Users },
  { id: 'activities', label: 'Activities', icon: ClipboardList },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
];

const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Dashboard',
  beneficiaries: 'Beneficiaries',
  activities: 'Activity Tracking',
  attendance: 'Attendance Monitoring',
  insights: 'AI Insights',
  data: 'Data Management',
};

function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span
      className={`inline-flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${
        light
          ? 'bg-gradient-to-br from-teal-400/30 to-sage-600/20 text-teal-200 ring-1 ring-white/15'
          : 'bg-navy-900 text-teal-300'
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        className="w-5 h-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 19h16" />
        <path d="M7 15v-4" />
        <path d="M12 15V8" />
        <path d="M17 15V5" />
        <path d="m7 9 5-3 5-2" strokeOpacity="0.7" />
      </svg>
    </span>
  );
}

export function Layout({
  activePage,
  onNavigate,
  isSampleData,
  onResetSampleClick,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectPage = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isMoreTabActive = activePage === 'insights' || activePage === 'data';

  return (
    <div className="min-h-screen bg-canvas flex flex-col lg:flex-row">
      {/* Compact Mobile & Tablet Top App Bar */}
      <header className="no-print lg:hidden sticky top-0 z-30 pt-safe bg-gradient-to-r from-navy-950 via-navy-900 to-[#114054] text-white shadow-[0_2px_12px_rgba(10,31,51,0.14)]">
        <div className="px-3 sm:px-5 h-[56px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] -ml-1.5 rounded-xl text-slate-200 hover:bg-white/10 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="font-display font-semibold text-base tracking-tight text-white truncate whitespace-nowrap leading-tight">
                {PAGE_TITLES[activePage]}
              </div>
              <p className="text-[11px] text-teal-200/95 leading-tight truncate">
                NGO ImpactTrack AI · {isSampleData ? 'Demo Data' : 'Uploaded'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleSelectPage('data')}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 active:scale-[0.98] rounded-xl transition-all whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-76 max-w-[85vw] bg-gradient-to-b from-navy-950 via-navy-900 to-[#0e3547] text-white flex flex-col z-50 shadow-2xl pt-safe pb-safe">
            <div className="p-5 border-b border-white/10 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <BrandMark light />
                <div>
                  <div className="font-display text-base font-bold tracking-tight text-white leading-tight">
                    NGO ImpactTrack AI
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Programme Monitoring
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3.5 space-y-1.5 overflow-y-auto" aria-label="Drawer navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPage(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full min-h-[46px] flex items-center gap-3 px-4 py-2.5 text-sm font-medium rounded-xl transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-500/25 text-white ring-1 ring-teal-300/25'
                        : 'text-slate-200/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-teal-200' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-5 border-t border-white/10 space-y-2.5">
              <p className={`text-xs font-semibold ${isSampleData ? 'text-teal-200' : 'text-amber-300'}`}>
                {isSampleData ? 'Fictional Demonstration Dataset' : 'Uploaded Data Mode'}
              </p>
              <p className="text-xs text-slate-300/90 leading-relaxed">
                {isSampleData
                  ? 'Study & demo data loaded. Upload your own CSV or Excel file anytime.'
                  : 'Showing your real-world or edited dataset saved in this browser.'}
              </p>
              {!isSampleData && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onResetSampleClick();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-semibold text-teal-200 hover:text-white underline underline-offset-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset to Fictional Sample
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Warm Navy Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col bg-gradient-to-b from-navy-950 via-navy-900 to-[#0e3547] text-white sticky top-0 h-screen overflow-hidden shadow-[2px_0_20px_rgba(10,31,51,0.08)]">
        {/* Soft decorative concentric organic rings */}
        <svg
          className="pointer-events-none absolute -bottom-20 -right-16 w-64 h-64 text-teal-300/[0.08]"
          viewBox="0 0 200 200"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="100" cy="100" r="92" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="100" cy="100" r="66" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="100" cy="100" r="40" stroke="currentColor" strokeWidth="1.2" />
        </svg>

        <div className="relative px-5 py-6 border-b border-white/10">
          <button
            type="button"
            onClick={() => handleSelectPage('dashboard')}
            className="text-left flex items-center gap-3 w-full group focus-visible:outline-teal-400"
          >
            <BrandMark light />
            <div className="min-w-0">
              <div className="font-display text-[16px] font-bold tracking-tight text-white leading-snug group-hover:text-teal-200 transition-colors">
                NGO ImpactTrack AI
              </div>
              <p className="text-xs text-slate-300 leading-snug">
                Programme Monitoring
              </p>
            </div>
          </button>
        </div>

        <nav className="relative flex-1 px-3.5 py-5 space-y-1.5 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPage(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[44px] flex items-center gap-3 px-4 py-2.5 text-sm font-medium rounded-xl transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-teal-500/30 to-sage-600/15 text-white ring-1 ring-teal-300/25 shadow-xs'
                    : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-teal-200' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="relative px-5 py-5 border-t border-white/10 space-y-2">
          <p className={`text-xs font-semibold ${isSampleData ? 'text-teal-200' : 'text-amber-300'}`}>
            {isSampleData ? 'Fictional Demonstration Dataset' : 'Uploaded Data Mode'}
          </p>
          <p className="text-xs text-slate-300/90 leading-relaxed">
            {isSampleData
              ? 'Ready to explore right away. Upload your own CSV or Excel file anytime.'
              : 'Showing your real-world or edited dataset saved locally in this browser.'}
          </p>
          {!isSampleData && (
            <button
              type="button"
              onClick={onResetSampleClick}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-200 hover:text-white underline underline-offset-2 pt-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Fictional Sample
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Context Top Bar (clean 3-zone simplicity) */}
        <header className="no-print hidden lg:flex items-center justify-between gap-8 px-8 h-[68px] bg-white/85 backdrop-blur-md border-b border-navy-900/[0.06] sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 whitespace-nowrap shrink-0">
              Programme Monitoring
            </span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <h1 className="font-display font-semibold text-navy-900 truncate whitespace-nowrap">
              {PAGE_TITLES[activePage]}
            </h1>
          </div>
          <div className="flex items-center gap-6 shrink-0">
            <span className={`text-xs whitespace-nowrap ${isSampleData ? 'text-slate-600' : 'font-semibold text-teal-700'}`}>
              {isSampleData ? 'Fictional Demonstration Dataset' : 'Uploaded Data Mode'}
            </span>
            {activePage !== 'data' && (
              <button
                type="button"
                onClick={() => handleSelectPage('data')}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 active:scale-[0.98] rounded-xl shadow-[0_3px_10px_rgba(13,148,136,0.2)] transition-all whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload CSV / Excel
              </button>
            )}
          </div>
        </header>

        <main
          key={activePage}
          className="animate-page-enter flex-1 px-4 pt-5 pb-28 sm:px-6 sm:pt-7 lg:px-10 lg:py-9 max-w-[1400px] w-full mx-auto"
        >
          {children}
        </main>
      </div>

      {/* Fixed Thumb-Zone Bottom Tab Bar for Mobile & Android Phones */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe bg-white/95 backdrop-blur-md border-t border-navy-900/[0.08] shadow-[0_-6px_22px_rgba(15,46,74,0.07)]"
      >
        <div className="grid grid-cols-5 items-center h-[60px]">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectPage(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center min-h-[44px] h-full gap-1 transition-colors ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-navy-900'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 inset-x-4 h-[3px] rounded-b-full bg-teal-600"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold tracking-tight leading-none">
                  {tab.label}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open more sections including AI Insights and Data Management"
            className={`relative flex flex-col items-center justify-center min-h-[44px] h-full gap-1 transition-colors ${
              isMoreTabActive ? 'text-teal-700' : 'text-slate-500 hover:text-navy-900'
            }`}
          >
            {isMoreTabActive && (
              <span
                className="absolute top-0 inset-x-4 h-[3px] rounded-b-full bg-teal-600"
                aria-hidden="true"
              />
            )}
            <Menu className="w-5 h-5" />
            <span className="text-[11px] font-semibold tracking-tight leading-none">
              More
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
