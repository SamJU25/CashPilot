import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'CashPilot · Cash Flow Planning for Businesses';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 84px',
          backgroundColor: '#f8f8f9',
          color: '#09090b',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              backgroundColor: '#09090b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.5 3.5L2.5 11.2L9.5 14L17.5 18.8L21.5 3.5Z" />
              <path d="M21.5 3.5L9.5 14" />
              <path d="M9.5 14V19.5L13.1 16.2" />
            </svg>
          </div>
          <span style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em' }}>CashPilot</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 920 }}>
          <div style={{ fontSize: 64, fontWeight: 500, lineHeight: 1.08, letterSpacing: '-0.03em' }}>
            Cash flow planning for businesses.
          </div>
          <div style={{ fontSize: 28, color: '#595966', lineHeight: 1.4 }}>
            Upload read-only CSV or PDF statements to spot upcoming shortfalls, manage bills and invoices, and test decisions before spending.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 24, fontSize: 20, color: '#3f3f46' }}>
          <span>Read-only imports</span>
          <span>·</span>
          <span>4 to 26-week forecasts</span>
          <span>·</span>
          <span>Loan APR check</span>
        </div>
      </div>
    ),
    size,
  );
}
