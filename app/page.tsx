'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchGalaxyData, fetchInstitutionTypes, fetchSiteSettings, API_BASE } from '@/lib/api';
import { toCosmosDataset, type CosmosDataset } from '@/lib/cosmosData';
import CosmosGalaxy from '@/components/cosmos/CosmosGalaxy';
export default function HomePage() {
  const [dataset, setDataset] = useState<CosmosDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [siteSettings, setSiteSettings] = useState<any>(null);
  const mounted = useRef(true);

  useEffect(() => {
    try {
      const u = localStorage.getItem('user');
      if (u) setUser(JSON.parse(u));
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      try {
        setLoading(true);
        const [galaxy, types, settings] = await Promise.all([
          fetchGalaxyData(),
          fetchInstitutionTypes().catch(() => [] as { type: string; name_ar: string }[]),
          fetchSiteSettings().catch(() => null),
        ]);
        const typeLabels: Record<string, string> = {};
        for (const t of types || []) if (t?.type) typeLabels[t.type] = t.name_ar || t.type;
        if (mounted.current) {
          if (settings) setSiteSettings(settings);
          setDataset(toCosmosDataset(galaxy, typeLabels));
          setError(null);
        }
      } catch (e) {
        console.error(e);
        if (mounted.current) setError('فشل في تحميل بيانات المجرة');
      } finally {
        if (mounted.current) setLoading(false);
      }
    })();
    return () => { mounted.current = false; };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        headers: { 'X-Session-ID': localStorage.getItem('sessionId') || '' },
      });
    } catch { /* ignore */ }
    finally {
      localStorage.removeItem('user');
      localStorage.removeItem('sessionId');
      setUser(null);
      // The galaxy shell is frozen after mount; reload to reflect the signed-out state.
      location.reload();
    }
  };

  if (error && !dataset) return <GalaxyError message={error} />;
  if (!dataset) return <GalaxyLoader brandName={siteSettings?.site_name} logoUrl={siteSettings?.logo_url} />;

  return <CosmosGalaxy dataset={dataset} user={user} siteSettings={siteSettings} onLogout={handleLogout} />;
}

function GalaxyLoader({ brandName, logoUrl }: { brandName?: string; logoUrl?: string }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, background: '#060710',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28,
    }}>
      <style>{`@keyframes cosmos-spin{to{transform:rotate(360deg)}}@keyframes cosmos-pulse{0%,100%{opacity:.5;transform:scale(1)}50%{opacity:.95;transform:scale(1.08)}}`}</style>
      <div style={{ position: 'relative', width: 120, height: 120 }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '1.5px solid rgba(167,152,239,0.35)', animation: 'cosmos-spin 9s linear infinite' }} />
        <div style={{ position: 'absolute', inset: 16, borderRadius: '50%', border: '1.5px solid rgba(113,213,207,0.3)', animation: 'cosmos-spin 6s linear infinite reverse' }} />
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: 46, height: 46, borderRadius: '50%', background: 'radial-gradient(circle, rgba(228,191,117,0.9) 0%, rgba(167,152,239,0.4) 55%, transparent 100%)', animation: 'cosmos-pulse 2.4s ease-in-out infinite', boxShadow: '0 0 40px rgba(228,191,117,0.5)' }} />
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <img src={logoUrl || '/cosmos/mark.svg'} alt="" width={48} height={48} />
        <span style={{ color: '#e8cf9f', fontSize: 18, letterSpacing: '-0.5px' }}>{brandName || 'المجرة الحضارية'}</span>
      </div>
    </div>
  );
}

function GalaxyError({ message }: { message: string }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#060710', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center', padding: '40px 48px', background: 'rgba(16,18,30,0.9)', border: '1px solid rgba(167,152,239,0.2)', borderRadius: 14, color: '#f0edf6', maxWidth: 420 }}>
        <div style={{ fontSize: 40, color: '#e4bf75', marginBottom: 16 }}>✦</div>
        <p style={{ marginBottom: 20, color: '#c8d6e5' }}>{message}</p>
        <button onClick={() => location.reload()} style={{ background: '#ddc38d', color: '#251b0c', border: 0, borderRadius: 6, padding: '12px 22px', fontSize: 14, cursor: 'pointer' }}>إعادة المحاولة</button>
      </div>
    </div>
  );
}
