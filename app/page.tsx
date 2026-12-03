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
  // Minimal cosmic-black screen that blends seamlessly into the cinematic intro
  // (replaces the old orbital-rings opening so only one intro is shown).
  return (
    <div style={{
      position: 'fixed', inset: 0, background: '#02040a',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16,
    }}>
      <style>{`@keyframes cosmos-fade{0%,100%{opacity:.35}50%{opacity:.7}}`}</style>
      <img src={logoUrl || '/cosmos/mark.svg'} alt="" width={46} height={46} style={{ animation: 'cosmos-fade 2.2s ease-in-out infinite' }} />
      <span style={{ color: 'rgba(197,201,234,0.5)', fontSize: 13, letterSpacing: '0.3px' }}>{brandName || 'المجرة الحضارية'}</span>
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
