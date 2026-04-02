import { useParams, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { API_BASE_URL } from '../config/api';
import PosterButton from './PosterButton';

const STATUS_STYLE = {
    missing: { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-300', label: '🔴 MISSING' },
    sighted: { bg: 'bg-yellow-100', text: 'text-yellow-700', border: 'border-yellow-300', label: '👁️ SIGHTED' },
    found: { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-300', label: '✅ FOUND' },
};

export default function MissingPersonProfile() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [person, setPerson] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);

    const profileUrl = window.location.href;

    useEffect(() => {
        fetch(`${API_BASE_URL}/missing/${id}`)
            .then(r => r.json())
            .then(d => {
                if (d.success) setPerson(d.person);
                else setError(d.message || 'Person not found');
            })
            .catch(() => setError('Network error. Please try again.'))
            .finally(() => setLoading(false));
    }, [id]);

    const copyLink = () => {
        navigator.clipboard.writeText(profileUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
            <div className="text-center">
                <div className="text-5xl mb-4 animate-pulse">🔍</div>
                <p className="text-gray-500 text-lg">Loading case details…</p>
            </div>
        </div>
    );

    if (error || !person) return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
            <div className="text-center max-w-sm">
                <div className="text-6xl mb-4">😔</div>
                <h2 className="text-xl font-bold text-gray-800 mb-2">Case Not Found</h2>
                <p className="text-gray-500 mb-6">{error}</p>
                <button onClick={() => navigate('/missing')}
                    className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition">
                    ← View All Cases
                </button>
            </div>
        </div>
    );

    const status = STATUS_STYLE[person.status] || STATUS_STYLE.missing;
    const caseRef = `TRX-${String(person.missingid).slice(-6).toUpperCase()}`;
    const missingDate = person.missing_date
        ? new Date(person.missing_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
        : 'Unknown';

    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 py-8 px-4">
            <div className="max-w-3xl mx-auto">

                {/* Back button */}
                <button onClick={() => navigate('/missing')}
                    className="flex items-center gap-2 text-indigo-600 hover:text-indigo-800 font-semibold mb-6 transition">
                    ← Back to all cases
                </button>

                {/* ── Header Banner ── */}
                <div className="bg-gradient-to-r from-violet-600 to-purple-500 rounded-2xl p-6 text-white mb-6 shadow-lg">
                    <p className="text-xs font-bold tracking-widest opacity-80 mb-1">GOVERNMENT OF INDIA — TRACEX REGISTRY</p>
                    <h1 className="text-3xl font-black tracking-wide mb-1">⚠️ MISSING PERSON</h1>
                    <p className="text-sm opacity-80">If you have seen this person, please contact police or the family immediately.</p>
                </div>

                {/* ── Main Card ── */}
                <div className="bg-white rounded-2xl shadow-lg overflow-hidden border border-gray-200 mb-6">

                    {/* Photo + Core Info */}
                    <div className="flex flex-col sm:flex-row gap-0">

                        {/* Photo */}
                        <div className="sm:w-64 flex-shrink-0 bg-gray-100 flex items-center justify-center min-h-64">
                            {person.missingphoto ? (
                                <img
                                    src={`${API_BASE_URL}/image?img=${person.missingphoto}`}
                                    alt={person.name}
                                    className="w-full h-64 sm:h-full object-cover"
                                />
                            ) : (
                                <div className="text-7xl p-12">👤</div>
                            )}
                        </div>

                        {/* Details */}
                        <div className="flex-1 p-6">
                            <div className="flex items-start justify-between flex-wrap gap-3 mb-4">
                                <div>
                                    <h2 className="text-2xl font-black text-gray-900">{person.name || 'Unknown'}</h2>
                                    <p className="text-sm text-gray-400 font-mono mt-0.5">{caseRef}</p>
                                </div>
                                <span className={`px-4 py-1.5 rounded-full text-sm font-bold border ${status.bg} ${status.text} ${status.border}`}>
                                    {status.label}
                                </span>
                            </div>

                            <div className="space-y-3">
                                {[
                                    ['🎂 Age', person.age ? `${person.age} years` : 'N/A'],
                                    ['📅 Missing Since', missingDate],
                                    ['📍 Last Seen', person.missing_place || 'N/A'],
                                    ['🔍 Characteristics', person.characteristics || 'N/A'],
                                ].map(([label, value]) => (
                                    <div key={label} className="flex gap-3 text-sm border-b border-gray-50 pb-2">
                                        <span className="font-semibold text-gray-600 w-40 flex-shrink-0">{label}</span>
                                        <span className="text-gray-900">{value}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* ── Contact Bar ── */}
                    <div className="bg-red-50 border-t border-red-100 px-6 py-4">
                        <p className="text-sm font-bold text-red-700 mb-2">📞 If you have information:</p>
                        <div className="flex flex-wrap gap-4 text-sm text-gray-700">
                            {person.contact_masked ? (
                                <span className="flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 px-3 py-1.5 rounded-lg font-semibold">
                                    🔒 Reporter contact is protected — <a href="/report" className="underline">Submit a sighting via TraceX</a>
                                </span>
                            ) : (
                                <>
                                    <span>👨‍👩‍👧 Family: <strong>{person.contact_number}</strong></span>
                                    {person.reporter_email && <span>✉️ {person.reporter_email}</span>}
                                </>
                            )}
                            <span className="text-red-600 font-bold">🚔 Police: 100</span>
                            <span>🔍 Helpline: 1800-180-1235</span>
                        </div>
                    </div>
                </div>

                {/* ── QR + Share + PDF Row ── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">

                    {/* QR Code panel */}
                    <div className="bg-white rounded-2xl shadow border border-indigo-100 p-6 flex flex-col items-center gap-4">
                        <p className="text-sm font-bold text-indigo-700 tracking-wide">📱 SCAN TO SHARE THIS CASE</p>
                        <div className="bg-white p-3 rounded-xl border-2 border-indigo-200 shadow-inner">
                            <QRCodeSVG
                                value={profileUrl}
                                size={180}
                                fgColor="#4f46e5"
                                bgColor="#ffffff"
                                level="H"
                                includeMargin={false}
                            />
                        </div>
                        <p className="text-xs text-gray-400 text-center">
                            Scan with any phone camera to open this case profile
                        </p>
                        <button onClick={copyLink}
                            className={`w-full py-2.5 rounded-xl text-sm font-semibold transition border
                                ${copied
                                    ? 'bg-green-50 text-green-700 border-green-200'
                                    : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'}`}>
                            {copied ? '✅ Link Copied!' : '🔗 Copy Case Link'}
                        </button>
                    </div>

                    {/* Actions panel */}
                    <div className="bg-white rounded-2xl shadow border border-gray-200 p-6 flex flex-col gap-4 justify-center">
                        <p className="text-sm font-bold text-gray-700">📋 ACTIONS</p>

                        {/* Download Poster */}
                        <div>
                            <p className="text-xs text-gray-400 mb-2">Download and share the official missing person poster:</p>
                            <PosterButton person={person} />
                        </div>

                        <hr className="border-gray-100" />

                        {/* Share via WhatsApp */}
                        <div>
                            <p className="text-xs text-gray-400 mb-2">Share this case instantly:</p>
                            <a
                                href={`https://wa.me/?text=🚨 MISSING PERSON: ${person.name}, Age ${person.age || 'N/A'}, Last seen at ${person.missing_place || 'unknown'}. Please help! View case: ${profileUrl}`}
                                target="_blank" rel="noreferrer"
                                className="flex items-center gap-2 px-4 py-2.5 bg-green-500 text-white rounded-xl font-semibold text-sm hover:bg-green-600 transition">
                                🟢 Share via WhatsApp
                            </a>
                        </div>

                        <hr className="border-gray-100" />

                        {/* Sighting report link */}
                        <div>
                            <p className="text-xs text-gray-400 mb-2">Spotted this person?</p>
                            <button onClick={() => navigate('/report')}
                                className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 text-white rounded-xl font-semibold text-sm hover:bg-amber-600 transition">
                                👁️ Report a Sighting
                            </button>
                        </div>
                    </div>
                </div>

                {/* Footer note */}
                <div className="text-center text-xs text-gray-400 pb-4">
                    TraceX AI-Powered Missing Persons Registry · Case {caseRef} ·
                    Generated {new Date().toLocaleDateString('en-IN')}
                </div>
            </div>
        </div>
    );
}
