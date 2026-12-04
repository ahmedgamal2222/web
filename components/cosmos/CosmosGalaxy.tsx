'use client';

import { useEffect, useRef, useState, memo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { CosmosDataset } from '@/lib/cosmosData';
import MajarraEventBanner from '@/components/MajarraEventBanner';
import { initGalaxy } from './galaxyEngine';
import { initJourney } from './journeyEngine';

interface CosmosGalaxyProps {
  dataset: CosmosDataset;
  user: any;
  siteSettings: any;
  onLogout: () => void;
}

// The galaxy shell must render exactly once: the engines populate and mutate
// real DOM nodes (institution nodes, results, open/close states) that React
// would otherwise clobber on re-render. It is therefore stateless and memoised.
function CosmosGalaxyShell({ dataset, user, siteSettings, onLogout }: CosmosGalaxyProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const router = useRouter();

  const brandName = siteSettings?.site_name || 'المجرة الحضارية';
  const logoUrl = '/cosmos/mark.svg';

  // Load the heavy galaxy stylesheet only while this page is mounted (route-scoped, no leakage)
  useEffect(() => {
    let link = document.head.querySelector('link[data-cosmos="galaxy"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/cosmos/cosmos-galaxy.css';
      link.dataset.cosmos = 'galaxy';
      document.head.appendChild(link);
    }
    document.body.classList.add('galaxy-page', 'cinema-playing');
    return () => {
      link?.remove();
      document.body.classList.remove('galaxy-page', 'cinema-playing', 'cinema-revealing', 'scene-arrived', 'directory-open', 'profile-open', 'motion-off');
    };
  }, []);

  // Boot the interactive galaxy + cinematic intro once the markup is mounted
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const cleanupGalaxy = initGalaxy({
      root,
      dataset,
      institutionHref: (id) => `/institutions/${id}`,
      onViewProfile: (id) => router.push(`/institutions/${id}`),
    });
    const cleanupJourney = initJourney({ root });
    return () => {
      cleanupJourney();
      cleanupGalaxy();
    };
  }, [dataset, router]);

  return (
    <div id="cosmos" ref={rootRef} style={{ background: '#060710' }}>
      {/* ── Icon sprite ───────────────────────────────────────── */}
      <svg className="icon-definitions" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <symbol id="i-search" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></symbol>
          <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></symbol>
          <symbol id="i-orbit" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-35 12 12)" /><circle cx="12" cy="12" r="2" /><path d="M17 4h.01" strokeWidth="4" /></symbol>
          <symbol id="i-screen" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M12 17v4M8 21h8M12 5v11M4 11h16" /></symbol>
          <symbol id="i-cross" viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></symbol>
          <symbol id="i-fit" viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" /><circle cx="12" cy="12" r="2" /></symbol>
          <symbol id="i-location" viewBox="0 0 24 24"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></symbol>
          <symbol id="i-link" viewBox="0 0 24 24"><path d="m9 15 6-6M8 17l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 8a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1" transform="translate(1 0) scale(.9)" /></symbol>
          <symbol id="i-hand" viewBox="0 0 24 24"><path d="M7 12V6a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v10c0 4-3 6-7 6-3 0-5-2-7-5l-2-3a2 2 0 0 1 3-2l3 3" /></symbol>
        </defs>
      </svg>

      <canvas id="galaxy" aria-hidden="true" />
      <div className="cosmos-vignette" aria-hidden="true" />

      <main id="universe" aria-label="المجرة التفاعلية">
        <div id="node-layer" className="node-layer" aria-label="المؤسسات داخل المجرة" />
      </main>

      {/* ── Top bar ───────────────────────────────────────────── */}
      <header className="topbar">
        <Link className="brand" href="/" aria-label={`${brandName}، الرئيسية`}>
          <img src={logoUrl} width={42} height={42} alt="" />
          <span>{brandName}</span>
        </Link>
        <h1 className="masthead-title">معًا، نزداد <em>توهّجًا.</em></h1>
        <nav className="main-nav" aria-label="القائمة الرئيسية">
          <button id="nav-galaxy" className="nav-item active" aria-pressed="true">المجرة</button>
          <button id="nav-directory" className="nav-item" aria-expanded="false">المؤسسات</button>
          <Link className="nav-item" href="/screen/default">الشاشة الحضارية</Link>
          <button className="nav-item" data-about>عن المجرة</button>
          <AuthNav user={user} onLogout={onLogout} />
        </nav>
      </header>

      {/* ── Event announcement with countdown ─────────────────── */}
      <MajarraEventBanner />

      {/* ── Search / directory ────────────────────────────────── */}
      <aside className="explore-tools" aria-label="البحث في المؤسسات" hidden>
        <div className="search-box">
          <svg className="icon"><use href="#i-search" /></svg>
          <input id="search" type="search" placeholder="ابحث عن مؤسسة" aria-label="ابحث عن مؤسسة أو مجال" />
          <button className="icon-button" id="close-tools" aria-label="إغلاق البحث"><svg className="icon"><use href="#i-cross" /></svg></button>
        </div>
        <div className="filter-heading">
          <button id="reset-filters" hidden>مسح التصفية</button>
        </div>
        <div className="sector-filters" role="group" aria-label="تصفية المجالات" />
        <div className="directory glass" id="directory" hidden>
          <div className="directory-heading">
            <h2>المؤسسات</h2>
            <button className="icon-button" id="close-directory" aria-label="إغلاق قائمة المؤسسات"><svg className="icon"><use href="#i-cross" /></svg></button>
          </div>
          <div id="results-list" className="results-list" aria-label="نتائج المؤسسات" />
          <div id="empty-results" className="empty-results" hidden>
            <strong>لا توجد نتائج</strong>
            <button className="text-button" id="empty-reset">عرض الكل</button>
          </div>
        </div>
      </aside>

      {/* ── Selected institution card ─────────────────────────── */}
      <aside id="profile" className="institution-card glass" aria-label="المؤسسة المختارة" hidden>
        <button id="profile-collapse" className="profile-collapse icon-button" aria-label="إخفاء المؤسسة"><svg className="icon"><use href="#i-cross" /></svg></button>
        <div className="profile-top">
          <span id="profile-avatar" className="profile-avatar">✦</span>
          <div>
            <div id="profile-sector" className="profile-sector" />
            <h2 id="profile-name" />
          </div>
        </div>
        <div id="profile-location" className="profile-location" hidden>
          <svg className="icon"><use href="#i-location" /></svg>
          <span id="profile-city" />
        </div>
        <div className="connections-heading">
          <span><svg className="icon"><use href="#i-link" /></svg> روابط التعاون</span>
          <span id="connections-count">0</span>
        </div>
        <div id="connections" className="connections" aria-label="المؤسسات المرتبطة" />
        <div className="profile-bottom">
          <button id="focus-institution" className="profile-action profile-action--secondary"><svg className="icon"><use href="#i-fit" /></svg>تمركز</button>
          <a id="profile-view" className="profile-action profile-action--primary" href="/institutions"><svg className="icon"><use href="#i-link" /></svg>عرض الملف</a>
        </div>
      </aside>

      <button className="reopen-profile" id="reopen-profile" hidden aria-label="عرض المؤسسة المختارة">
        <span>✦</span><span id="reopen-name" />
      </button>
      <div id="map-notice" className="map-notice" role="status" aria-live="polite" hidden />

      {/* ── Bottom controls ───────────────────────────────────── */}
      <footer className="bottom-bar">
        <div className="galaxy-controls" role="group" aria-label="التحكم في المشهد">
          <button id="replay-journey" className="icon-button" aria-label="إعادة رحلة الأرض والمجرات" title="إعادة الرحلة">⟳</button>
          <span className="control-divider" />
          <button id="open-tools" className="icon-button" aria-label="البحث عن مؤسسة"><svg className="icon"><use href="#i-search" /></svg></button>
          <button id="zoom-out" className="icon-button" aria-label="تصغير المجرة">−</button>
          <output id="zoom-value" aria-label="نسبة التقريب">100%</output>
          <button id="zoom-in" className="icon-button" aria-label="تكبير المجرة">+</button>
          <button id="reset-view" className="icon-button" aria-label="المشهد الكامل"><svg className="icon"><use href="#i-fit" /></svg></button>
          <button id="toggle-motion" className="icon-button" aria-label="إيقاف الحركة" aria-pressed="false">Ⅱ</button>
          <button id="fullscreen" className="icon-button" aria-label="ملء الشاشة"><svg className="icon"><use href="#i-grid" /></svg></button>
        </div>
      </footer>

      {/* ── Cinematic intro ───────────────────────────────────── */}
      <div id="cinema" className="cinema" data-phase="loading" role="img" aria-label="رحلة بصرية تبدأ من الأرض وتبتعد عبر الفضاء إلى المجرات" style={{ position: 'fixed', inset: 0, background: '#02040a', zIndex: 100 }}>
        <canvas id="journey-space" aria-hidden="true" />
        <canvas id="journey-earth" aria-hidden="true" />
        <button id="skip-journey" aria-label="تخطي الرحلة">تخطي</button>
        <div className="journey-progress" aria-hidden="true"><i /></div>
      </div>

      {/* ── About dialog ──────────────────────────────────────── */}
      <dialog id="about-dialog" className="modal" aria-labelledby="about-title">
        <button className="modal-close icon-button" data-close aria-label="إغلاق"><svg className="icon"><use href="#i-cross" /></svg></button>
        <img className="modal-mark" src={logoUrl} alt="" />
        <h2 id="about-title">{brandName}</h2>
        <p>شبكة حضارية تربط المؤسسات والمبادرات في مجرة واحدة متوهّجة، حيث تلتقي المعرفة بالتعاون لتصنع أثرًا مشتركًا.</p>
        <div className="about-grid">
          <div><span>✧</span><strong>اكتشف</strong><p>تعرّف على المؤسسات ومجالاتها.</p></div>
          <div><span>⌘</span><strong>اتصل</strong><p>ابنِ روابط تعاون وشراكات.</p></div>
          <div><span>✦</span><strong>توهّج</strong><p>شارك أثرك مع الشبكة كاملة.</p></div>
        </div>
        <Link className="primary-button" href="/institutions">استكشف المؤسسات</Link>
      </dialog>
    </div>
  );
}

// Auth controls live in their own island so toggling the account menu never
// re-renders (and never clobbers) the engine-managed galaxy shell.
function AuthNav({ user, onLogout }: { user: any; onLogout: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  if (!user) {
    return (
      <>
        <Link className="nav-item add-nav" href="/login?redirect=/institutions/register">أضف مؤسستك</Link>
        <Link className="nav-item" href="/login">دخول</Link>
      </>
    );
  }
  return (
    <>
      <Link className="nav-item add-nav" href="/institutions/register">أضف مؤسستك</Link>
      {(user?.role === 'admin' || user?.role === 'super_admin') && (
        <Link className="nav-item" href="/admin" style={{ color: '#e4bf75' }}>لوحة التحكم</Link>
      )}
      <div style={{ position: 'relative' }}>
        <button className="nav-item" aria-haspopup="true" aria-expanded={menuOpen} onClick={() => setMenuOpen(o => !o)}>
          {user?.name || user?.name_ar || 'حسابي'} ▾
        </button>
        {menuOpen && (
          <div className="glass" style={{ position: 'absolute', top: '100%', insetInlineEnd: 0, marginTop: 8, padding: 8, borderRadius: 8, display: 'grid', gap: 4, minWidth: 160, zIndex: 60 }}>
            {(user?.role === 'admin' || user?.role === 'super_admin') && (
              <Link className="nav-item" style={{ padding: '8px 10px', height: 'auto', color: '#e4bf75' }} href="/admin" onClick={() => setMenuOpen(false)}>لوحة التحكم</Link>
            )}
            <Link className="nav-item" style={{ padding: '8px 10px', height: 'auto' }} href="/profile" onClick={() => setMenuOpen(false)}>الملف الشخصي</Link>
            <Link className="nav-item" style={{ padding: '8px 10px', height: 'auto' }} href="/institutions" onClick={() => setMenuOpen(false)}>مؤسساتي</Link>
            <button className="nav-item" style={{ padding: '8px 10px', height: 'auto', textAlign: 'start' }} onClick={() => { setMenuOpen(false); onLogout(); }}>تسجيل الخروج</button>
          </div>
        )}
      </div>
    </>
  );
}

// Freeze the shell after first mount — props are captured once at render time.
const CosmosGalaxy = memo(CosmosGalaxyShell, () => true);
export default CosmosGalaxy;
