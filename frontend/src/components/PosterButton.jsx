import { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { API_BASE_URL } from '../config/api';

/* ─────────────────────────────────────────────────────────────────────────────
   MissingPersonPoster
   - Renders a print-quality A4 poster inside a hidden div
   - Captures it with html2canvas → saves as PDF via jsPDF
   - Shows a real QR code pointing to the TraceX missing person URL
───────────────────────────────────────────────────────────────────────────── */

const TRACEX_URL = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

export default function PosterButton({ person, profileUrl }) {
    const [generating, setGenerating] = useState(false);
    const posterRef = useRef(null);

    const missingDate = person.missing_date
        ? new Date(person.missing_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
        : 'Unknown';

    // Use passed profileUrl or build one from the person ID
    const qrUrl = profileUrl || `${TRACEX_URL}/missing/${person.missingid}`;

    const generatePDF = async () => {
        if (!posterRef.current) return;
        setGenerating(true);
        try {
            // Make the poster visible temporarily
            posterRef.current.style.display = 'block';
            await new Promise(r => setTimeout(r, 300));   // let QR + img render

            const canvas = await html2canvas(posterRef.current, {
                scale: 2,
                useCORS: true,
                allowTaint: true,
                backgroundColor: '#ffffff',
            });

            // A4 dimensions at 72 DPI: 595.28 x 841.89 pt
            const pdf = new jsPDF('p', 'pt', 'a4');
            const pdfW = pdf.internal.pageSize.getWidth();
            const pdfH = pdf.internal.pageSize.getHeight();
            const imgW = canvas.width;
            const imgH = canvas.height;
            const ratio = Math.min(pdfW / imgW, pdfH / imgH);

            const centerX = (pdfW - imgW * ratio) / 2;
            const centerY = (pdfH - imgH * ratio) / 2;

            pdf.addImage(canvas.toDataURL('image/png'), 'PNG', centerX, centerY, imgW * ratio, imgH * ratio);
            pdf.save(`TraceX_Missing_${person.name || 'Person'}_Poster.pdf`);
        } catch (e) {
            console.error('PDF error:', e);
            alert('Could not generate PDF. Please try again.');
        } finally {
            if (posterRef.current) posterRef.current.style.display = 'none';
            setGenerating(false);
        }
    };

    return (
        <>
            {/* Download Button */}
            <button
                onClick={generatePDF}
                disabled={generating}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-red-500 to-orange-500
                           text-white rounded-xl font-semibold text-sm shadow hover:opacity-90
                           transition disabled:opacity-60"
                title="Download Missing Person Poster as PDF"
            >
                {generating
                    ? <><span className="animate-spin">⏳</span> Generating…</>
                    : <><span>📄</span> Download Poster</>}
            </button>

            {/* ── Hidden Poster DOM (captured by html2canvas) ── */}
            <div ref={posterRef} style={{ display: 'none', position: 'fixed', top: '-9999px', left: '-9999px' }}>
                <div style={{
                    width: '794px',
                    minHeight: '1123px',
                    backgroundColor: '#ffffff',
                    fontFamily: 'Arial, sans-serif',
                    padding: '0',
                    boxSizing: 'border-box',
                    border: '3px solid #dc2626',
                }}>

                    {/* ── Header ── */}
                    <div style={{
                        background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
                        padding: '24px 40px',
                        textAlign: 'center',
                        color: '#fff',
                    }}>
                        <p style={{ fontSize: '13px', letterSpacing: '4px', margin: '0 0 6px', opacity: 0.85 }}>
                            GOVERNMENT OF INDIA — TRACEX REGISTRY
                        </p>
                        <h1 style={{ fontSize: '42px', fontWeight: 900, margin: '0 0 4px', letterSpacing: '2px' }}>
                            ⚠️ MISSING PERSON
                        </h1>
                        <p style={{ fontSize: '14px', margin: 0, opacity: 0.8 }}>
                            If you have any information, please contact police immediately
                        </p>
                    </div>

                    {/* ── Red Alert Bar ── */}
                    <div style={{
                        background: '#dc2626',
                        color: '#fff',
                        textAlign: 'center',
                        padding: '8px',
                        fontSize: '15px',
                        fontWeight: 700,
                        letterSpacing: '2px',
                    }}>
                        🚨 PLEASE HELP US FIND THIS PERSON 🚨
                    </div>

                    {/* ── Photo + Details ── */}
                    <div style={{ display: 'flex', gap: '32px', padding: '32px 40px', alignItems: 'flex-start' }}>

                        {/* Photo */}
                        <div style={{ flexShrink: 0 }}>
                            <div style={{
                                width: '240px',
                                height: '280px',
                                border: '4px solid #7c3aed',
                                borderRadius: '12px',
                                overflow: 'hidden',
                                backgroundColor: '#f3f4f6',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}>
                                {person.missingphoto ? (
                                    <img
                                        src={`${API_BASE_URL}/image?img=${person.missingphoto}`}
                                        alt={person.name}
                                        crossOrigin="anonymous"
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                ) : (
                                    <span style={{ fontSize: '64px' }}>👤</span>
                                )}
                            </div>
                            <p style={{ textAlign: 'center', fontSize: '11px', color: '#6b7280', marginTop: '6px' }}>
                                Last known photo
                            </p>
                        </div>

                        {/* Info */}
                        <div style={{ flex: 1 }}>
                            <h2 style={{ fontSize: '32px', fontWeight: 900, color: '#111827', margin: '0 0 6px' }}>
                                {person.name || 'Unknown'}
                            </h2>

                            <div style={{
                                display: 'inline-block',
                                background: person.status === 'missing' ? '#fef2f2' : '#f0fdf4',
                                color: person.status === 'missing' ? '#dc2626' : '#16a34a',
                                border: `2px solid ${person.status === 'missing' ? '#fca5a5' : '#86efac'}`,
                                borderRadius: '999px',
                                padding: '3px 14px',
                                fontSize: '13px',
                                fontWeight: 700,
                                marginBottom: '20px',
                                textTransform: 'uppercase',
                                letterSpacing: '1px',
                            }}>
                                {person.status || 'MISSING'}
                            </div>

                            {/* Details table */}
                            {[
                                ['🎂 Age', person.age ? `${person.age} years` : 'N/A'],
                                ['📅 Missing Since', missingDate],
                                ['📍 Last Seen', person.missing_place || 'N/A'],
                                ['🔍 Characteristics', person.characteristics || 'N/A'],
                                ['🪪 Case ID', `TRX-${String(person.missingid || '').slice(-6).toUpperCase()}`],
                            ].map(([label, value]) => (
                                <div key={label} style={{
                                    display: 'flex',
                                    gap: '12px',
                                    marginBottom: '12px',
                                    borderBottom: '1px solid #f3f4f6',
                                    paddingBottom: '10px',
                                }}>
                                    <span style={{ fontWeight: 700, color: '#374151', minWidth: '160px', fontSize: '14px' }}>
                                        {label}
                                    </span>
                                    <span style={{ color: '#111827', fontSize: '14px' }}>{value}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* ── Contact + QR Row ── */}
                    <div style={{
                        display: 'flex',
                        gap: '24px',
                        padding: '0 40px 32px',
                        alignItems: 'stretch',
                    }}>

                        {/* Contact Box */}
                        <div style={{
                            flex: 1,
                            background: '#fef2f2',
                            border: '2px solid #fca5a5',
                            borderRadius: '12px',
                            padding: '20px',
                        }}>
                            <h3 style={{ color: '#dc2626', fontWeight: 800, fontSize: '16px', margin: '0 0 16px' }}>
                                📞 IF YOU SPOT THIS PERSON
                            </h3>
                            <p style={{ fontSize: '14px', margin: '0 0 8px', color: '#1f2937' }}>
                                <strong>📞 Family Contact:</strong> {person.contact_number || 'N/A'}
                            </p>
                            <p style={{ fontSize: '14px', margin: '0 0 8px', color: '#1f2937' }}>
                                <strong>✉️ Email:</strong> {person.reporter_email || 'N/A'}
                            </p>
                            <div style={{ marginTop: '12px', borderTop: '1px solid #fca5a5', paddingTop: '12px' }}>
                                <p style={{ fontSize: '13px', color: '#dc2626', fontWeight: 700, margin: '0 0 4px' }}>
                                    🚔 Emergency Numbers:
                                </p>
                                <p style={{ fontSize: '13px', color: '#374151', margin: 0 }}>
                                    Police: <strong>100</strong> &nbsp;|&nbsp;
                                    Missing Helpline: <strong>1800-180-1235</strong> &nbsp;|&nbsp;
                                    Child Helpline: <strong>1098</strong>
                                </p>
                            </div>
                        </div>

                        {/* QR Code Box */}
                        <div style={{
                            background: '#f5f0ff',
                            border: '2px solid #a855f7',
                            borderRadius: '12px',
                            padding: '20px',
                            textAlign: 'center',
                            minWidth: '180px',
                        }}>
                            <p style={{ fontSize: '12px', color: '#7c3aed', fontWeight: 700, margin: '0 0 10px', letterSpacing: '1px' }}>
                                SCAN TO VIEW CASE
                            </p>
                            <div style={{
                                background: '#fff',
                                padding: '8px',
                                borderRadius: '8px',
                                display: 'inline-block',
                                border: '2px solid #e9d5ff',
                            }}>
                                <QRCodeSVG value={qrUrl} size={120} />
                            </div>
                            <p style={{ fontSize: '10px', color: '#9ca3af', margin: '8px 0 0' }}>
                                TraceX Case Registry
                            </p>
                        </div>
                    </div>

                    {/* ── Footer ── */}
                    <div style={{
                        background: '#1f2937',
                        color: '#e5e7eb',
                        textAlign: 'center',
                        padding: '16px 40px',
                        fontSize: '12px',
                    }}>
                        <p style={{ margin: '0 0 4px', fontWeight: 700, fontSize: '14px', color: '#a78bfa' }}>
                            🔍 TraceX — AI-Powered Missing Persons Registry
                        </p>
                        <p style={{ margin: 0 }}>
                            Generated: {new Date().toLocaleString('en-IN')} &nbsp;|&nbsp;
                            Case Ref: TRX-{String(person.missingid || '').slice(-6).toUpperCase()} &nbsp;|&nbsp;
                            tracex.gov.in
                        </p>
                    </div>
                </div>
            </div>
        </>
    );
}
