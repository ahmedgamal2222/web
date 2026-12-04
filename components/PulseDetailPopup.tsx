'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { API_BASE, getAuthHeaders } from '@/lib/api';
import type { PulseItem } from '@/lib/api';

// ── مشتركات ──────────────────────────────────────────────────────────────────
export type PulseUrlType = 'institution' | 'event' | 'news' | 'other';

export function parsePulseUrl(url: string | null): { type: PulseUrlType; id: number | null } {
  if (!url) return { type: 'other', id: null };
  const m = url.match(/\/(institutions|events|news)\/(\d+)/);
  if (!m) return { type: 'other', id: null };
  const type = m[1] === 'institutions' ? 'institution'
             : m[1] === 'events'       ? 'event'
             : 'news';
  return { type: type as PulseUrlType, id: parseInt(m[2]) };
}

function fmtDate(dateStr: string): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('ar-SA', {
    year: 'numeric', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function timeAgo(dateStr: string): string {
  const time = dateStr ? new Date(dateStr).getTime() : NaN;
  if (!Number.isFinite(time)) return '';
  const diff = Date.now() - time;
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'الآن';
  if (m < 60) return `منذ ${m} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return `منذ ${h} ساعة`;
  const d = Math.floor(h / 24);
  if (d < 30) return `منذ ${d} يوم`;
  return `منذ ${Math.floor(d / 30)} شهر`;
}

function pulseIcon(content: string): string {
  if (/اتفاقي|توافق|تعاون|شراكة/u.test(content)) return '🤝';
  if (/فعالي|حدث|ملتقى|مؤتمر/u.test(content)) return '📅';
  if (/خبر|أعلن|أطلق/u.test(content)) return '📢';
  if (/انضم|أُسِّست|مؤسسة/u.test(content)) return '🏛️';
  if (/محاضر|درس|تعليم/u.test(content)) return '🎓';
  return '✦';
}

async function fetchPulseDetail(type: PulseUrlType, id: number): Promise<any> {
  if (type === 'institution') {
    const res = await fetch(`${API_BASE}/api/institutions/${id}`, { headers: getAuthHeaders() });
    const json = await res.json() as any;
    return json.data || json;
  }
  if (type === 'event') {
    const res = await fetch(`${API_BASE}/api/events/${id}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const json = await res.json() as any;
      return json.data || json;
    }
    const all = await fetch(`${API_BASE}/api/events`, { headers: getAuthHeaders() });
    const allJson = await all.json() as any;
    return ((allJson.data || allJson) as any[]).find((e: any) => e.id === id) || null;
  }
  if (type === 'news') {
    const res = await fetch(`${API_BASE}/api/news/${id}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const json = await res.json() as any;
      return json.data || json;
    }
    const all = await fetch(`${API_BASE}/api/news`, { headers: getAuthHeaders() });
    const allJson = await all.json() as any;
    return ((allJson.data || allJson) as any[]).find((n: any) => n.id === id) || null;
  }
  return null;
}

// ── ثوابت اللون ───────────────────────────────────────────────────────────────
const TEAL  = '#a798ef';
const MINT  = '#e4bf75';
const NAVY  = '#10121e';
const GOLD  = '#f5c842';

// ════════════════════════════════════════════════════════════════
// ── مكون البوب-أب ───────────────────────────────────────────
// ════════════════════════════════════════════════════════════════
export default function PulseDetailPopup({
  item,
  onClose,
}: {
  item: PulseItem;
  onClose: () => void;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { type, id } = parsePulseUrl(item.url);

  useEffect(() => {
    if (id !== null && type !== 'other') {
      fetchPulseDetail(type, id)
        .then(d => { setDetail(d); setLoading(false); })
        .catch(() => setLoading(false));
    } else {
      setLoading(false);
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isEventEnded = type === 'event' && detail
    ? new Date(detail.end_datetime || detail.start_datetime || 0) < new Date()
    : false;

  const icon = pulseIcon(item.content);

  return (
    <div
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(3,4,13,0.73)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '20px',
        backdropFilter: 'blur(12px)',
      }}
    >
      <div style={{
        background: 'radial-gradient(ellipse at 85% 5%, rgba(39,33,63,0.5), transparent 50%), #090d18',
        border: `1px solid ${item.is_featured ? GOLD + '55' : 'rgba(201,194,222,0.18)'}`,
        borderRadius: 10,
        maxWidth: 560, width: '100%',
        padding: '38px 34px 32px',
        position: 'relative',
        boxShadow: '0 40px 150px rgba(0,0,0,0.66)',
        maxHeight: '90vh', overflowY: 'auto',
        direction: 'rtl', fontFamily: 'Alexandria, Tajawal, sans-serif',
      }}>
        {/* زر الإغلاق */}
        <button
          onClick={onClose}
          aria-label="إغلاق"
          style={{
            position: 'absolute', top: 14, left: 14,
            background: 'rgba(255,255,255,0.05)',
            border: 'none', borderRadius: 7,
            width: 32, height: 32, cursor: 'pointer',
            color: '#a79cb7', fontSize: '1rem',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >✕</button>

        {/* النوع + توقيت */}
        <div style={{ marginBottom: 14 }}>
          {item.is_featured === 1 && (
            <span style={{
              background: 'rgba(228,191,117,0.12)', color: MINT,
              border: '1px solid rgba(228,191,117,0.3)',
              fontSize: '0.7rem', fontWeight: 600,
              padding: '3px 11px', borderRadius: 4,
              display: 'inline-block', marginBottom: 10,
            }}>✦ نبضة مميزة</span>
          )}
          <div style={{ color: '#b4a0d3', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '1.1rem' }}>{icon}</span>
            <span>{type === 'event' ? 'حدث' : type === 'institution' ? 'مؤسسة' : type === 'news' ? 'خبر' : 'نبضة'}</span>
            {(() => {
              const label = timeAgo((item as any).pulse_date || (item as any).created_at || (item as any).date || '');
              return label ? <span style={{ color: '#6e6a99' }}>· {label}</span> : null;
            })()}
          </div>
        </div>

        {/* صورة النبضة */}
        {item.image_url && (
          <div style={{ borderRadius: 8, overflow: 'hidden', marginBottom: 18, maxHeight: 200, border: '1px solid rgba(255,255,255,0.06)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.image_url} alt="" style={{ width: '100%', objectFit: 'cover' }} />
          </div>
        )}

        {/* نص النبضة */}
        <h2 style={{
          color: '#f0edf6', fontSize: '1.35rem', lineHeight: 1.7,
          margin: '0 0 8px', fontWeight: 500, letterSpacing: '-0.4px',
        }}>
          {item.content}
        </h2>

        {/* تفاصيل النوع */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '20px 0', color: '#6b6782', fontSize: '0.9rem' }}>
            جارٍ تحميل التفاصيل…
          </div>
        ) : detail ? (
          <div style={{
            background: 'rgba(167,152,239,0.06)',
            border: '1px solid rgba(167,152,239,0.18)',
            borderRadius: 8, padding: '18px 20px', marginBottom: 22, marginTop: 18,
          }}>
            {/* مؤسسة */}
            {type === 'institution' && (
              <>
                {detail.logo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={detail.logo_url} alt="" style={{ width: 56, height: 56, objectFit: 'contain', borderRadius: 10, marginBottom: 10 }} />
                )}
                <h3 style={{ color: MINT, margin: '0 0 6px', fontSize: '1.05rem' }}>
                  {detail.name_ar || detail.name}
                </h3>
                {detail.city && (
                  <p style={{ color: '#8888aa', margin: '0 0 4px', fontSize: '0.85rem' }}>
                    📍 {detail.city}{detail.country ? `، ${detail.country}` : ''}
                  </p>
                )}
                {detail.description && (
                  <p style={{ color: '#a0a0cc', margin: '8px 0 0', fontSize: '0.87rem', lineHeight: 1.6 }}>
                    {detail.description}
                  </p>
                )}
              </>
            )}

            {/* فعالية */}
            {type === 'event' && (
              <>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
                  <h3 style={{ color: MINT, margin: 0, fontSize: '1.05rem', flex: 1 }}>
                    {detail.title}
                  </h3>
                  {isEventEnded && (
                    <span style={{
                      background: 'rgba(248,113,113,0.15)',
                      border: '1px solid rgba(248,113,113,0.4)',
                      color: '#f87171', fontSize: '0.72rem', fontWeight: 700,
                      padding: '3px 10px', borderRadius: 20, whiteSpace: 'nowrap',
                    }}>
                      ⏹ انتهت الفعالية
                    </span>
                  )}
                </div>
                {detail.description && (
                  <p style={{ color: '#a0a0cc', margin: '0 0 10px', fontSize: '0.87rem', lineHeight: 1.65 }}>
                    {detail.description}
                  </p>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {detail.start_datetime && (
                    <span style={{ color: '#8888aa', fontSize: '0.82rem' }}>🗓 يبدأ: {fmtDate(detail.start_datetime)}</span>
                  )}
                  {detail.end_datetime && (
                    <span style={{ color: '#8888aa', fontSize: '0.82rem' }}>🏁 ينتهي: {fmtDate(detail.end_datetime)}</span>
                  )}
                  {detail.location && (
                    <span style={{ color: '#8888aa', fontSize: '0.82rem' }}>📍 {detail.location}</span>
                  )}
                  {detail.is_online && !detail.location && (
                    <span style={{ color: TEAL, fontSize: '0.82rem' }}>🌐 فعالية إلكترونية</span>
                  )}
                </div>
              </>
            )}

            {/* خبر */}
            {type === 'news' && (
              <>
                {detail.image_url && (
                  <div style={{ borderRadius: 10, overflow: 'hidden', marginBottom: 12, maxHeight: 160 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={detail.image_url} alt="" style={{ width: '100%', objectFit: 'cover' }} />
                  </div>
                )}
                <h3 style={{ color: MINT, margin: '0 0 10px', fontSize: '1.05rem' }}>
                  {detail.title}
                </h3>
                {detail.content && (
                  <p style={{ color: '#a0a0cc', margin: 0, fontSize: '0.87rem', lineHeight: 1.7 }}>
                    {detail.content.slice(0, 300)}{detail.content.length > 300 ? '…' : ''}
                  </p>
                )}
                {detail.published_at && (
                  <div style={{ color: '#6e6a99', fontSize: '0.78rem', marginTop: 10 }}>
                    📅 {fmtDate(detail.published_at)}
                  </div>
                )}
              </>
            )}
          </div>
        ) : null}

        {/* أزرار التنقل */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button onClick={onClose} style={{
            padding: '10px 22px',
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(201,194,222,0.14)',
            borderRadius: 5, cursor: 'pointer',
            color: '#c5bdd3', fontFamily: 'Alexandria, Tajawal, sans-serif',
            fontWeight: 500, fontSize: '0.9rem',
          }}>
            إغلاق
          </button>

          {type === 'institution' && item.url && (
            <button onClick={() => { router.push(item.url!); onClose(); }} style={{
              padding: '10px 24px',
              background: '#d8c9a8',
              border: '1px solid #ead9b5', borderRadius: 5, cursor: 'pointer',
              color: '#251b0c', fontFamily: 'Alexandria, Tajawal, sans-serif',
              fontWeight: 600, fontSize: '0.9rem',
            }}>
              🏛️ عرض المؤسسة →
            </button>
          )}

          {type === 'event' && item.url && !isEventEnded && (
            <button onClick={() => { router.push(item.url!); onClose(); }} style={{
              padding: '10px 24px',
              background: '#d8c9a8',
              border: '1px solid #ead9b5', borderRadius: 5, cursor: 'pointer',
              color: '#251b0c', fontFamily: 'Alexandria, Tajawal, sans-serif',
              fontWeight: 600, fontSize: '0.9rem',
            }}>
              📅 عرض الفعالية →
            </button>
          )}

          {type === 'news' && item.url && (
            <button onClick={() => { router.push(item.url!); onClose(); }} style={{
              padding: '10px 24px',
              background: '#d8c9a8',
              border: '1px solid #ead9b5', borderRadius: 5, cursor: 'pointer',
              color: '#251b0c', fontFamily: 'Alexandria, Tajawal, sans-serif',
              fontWeight: 600, fontSize: '0.9rem',
            }}>
              📢 قراءة الخبر كاملاً →
            </button>
          )}

          {type === 'other' && item.url && (
            <button onClick={() => { router.push(item.url!); onClose(); }} style={{
              padding: '10px 24px',
              background: '#d8c9a8',
              border: '1px solid #ead9b5', borderRadius: 5, cursor: 'pointer',
              color: '#251b0c', fontFamily: 'Alexandria, Tajawal, sans-serif',
              fontWeight: 600, fontSize: '0.9rem',
            }}>
              عرض التفاصيل →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}