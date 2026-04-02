import { useState, useEffect, useRef, useCallback } from 'react';
import { API_BASE_URL } from '../config/api';
import { useStore } from '../store';

/* ─── Helpers ─────────────────────────────────────────────────────────── */
const statusBadge = (status) => {
    const map = {
        active: 'bg-red-100 text-red-700 border-red-200',
        history: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    };
    return map[status] || 'bg-gray-100 text-gray-600';
};

/* ─── Tab 1: Browse Active Suspects ────────────────────────────────────── */
function BrowseSuspects() {
    const [suspects, setSuspects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(null);

    useEffect(() => {
        fetch(`${API_BASE_URL}/suspects`)
            .then(r => r.json())
            .then(d => { if (d.success) setSuspects(d.suspects); })
            .finally(() => setLoading(false));
    }, []);

    if (loading) return <div className="text-center py-16 text-gray-400 text-lg">⏳ Loading suspects...</div>;

    if (suspects.length === 0) return (
        <div className="text-center py-16">
            <div className="text-5xl mb-3">🔍</div>
            <p className="text-gray-400">No active suspects listed by authorities.</p>
        </div>
    );

    return (
        <div>
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-5 text-sm text-red-700 flex items-center gap-2">
                ⚠️ This list is maintained exclusively by government authorities. If you recognise any suspect, please file a complaint.
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {suspects.map(s => (
                    <div key={s.suspect_id}
                        className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm hover:border-[#A294F9] hover:shadow-md transition-all cursor-pointer"
                        onClick={() => setSelected(selected?.suspect_id === s.suspect_id ? null : s)}>
                        <div className="flex gap-4">
                            {s.photo_path
                                ? <img src={`http://127.0.0.1:5000/${s.photo_path}`} alt={s.name}
                                    className="w-20 h-20 rounded-xl object-cover border-2 border-red-200 flex-shrink-0" />
                                : <div className="w-20 h-20 rounded-xl bg-red-50 border-2 border-red-200 flex items-center justify-center text-3xl flex-shrink-0">🕵️</div>
                            }
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="font-bold text-gray-900 text-base truncate">{s.name}</span>
                                    <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold flex-shrink-0 ${statusBadge('active')}`}>WANTED</span>
                                </div>
                                {s.crime_type && <p className="text-sm text-red-600 font-medium mb-1">⚡ {s.crime_type}</p>}
                                <p className="text-sm text-gray-600 line-clamp-2">{s.description}</p>
                                {s.last_known_location && (
                                    <p className="text-xs text-gray-400 mt-1">📍 Last known: {s.last_known_location}</p>
                                )}
                            </div>
                        </div>
                        {/* Expanded detail */}
                        {selected?.suspect_id === s.suspect_id && (
                            <div className="mt-4 pt-4 border-t border-gray-100 space-y-2">
                                {s.appearance && <p className="text-sm text-gray-700"><span className="font-semibold text-gray-900">Appearance:</span> {s.appearance}</p>}
                                {s.clothing && <p className="text-sm text-gray-700"><span className="font-semibold text-gray-900">Clothing:</span> {s.clothing}</p>}
                                <p className="text-xs text-gray-400">Listed on: {s.added_at ? new Date(s.added_at).toLocaleDateString('en-IN') : 'N/A'}</p>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ─── Tab 2: Smart Suspect Search (Text + Face Photo) ──────────────────── */
function SearchSuspects() {
    const [mode, setMode] = useState('text');   // 'text' | 'face'

    /* ── Voice search state ── */
    const [listening, setListening] = useState(false);
    const [voiceSupport, setVoiceSupport] = useState(true);
    const [voiceLang, setVoiceLang] = useState('en-IN');  // en-IN | ta-IN | hi-IN
    const recognitionRef = useRef(null);

    // Start / stop voice recognition
    const toggleVoice = useCallback(() => {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { setVoiceSupport(false); return; }

        if (listening) {
            recognitionRef.current?.stop();
            setListening(false);
            return;
        }

        const rec = new SR();
        rec.lang = voiceLang;
        rec.continuous = false;
        rec.interimResults = false;
        recognitionRef.current = rec;

        rec.onstart = () => setListening(true);
        rec.onend = () => setListening(false);
        rec.onerror = () => setListening(false);
        rec.onresult = (e) => {
            const transcript = e.results[0][0].transcript;
            setKeyword(transcript);
            doTextSearch(transcript);
        };
        rec.start();
    }, [listening, voiceLang]);


    const [keyword, setKeyword] = useState('');
    const [textResults, setTextResults] = useState([]);
    const [textLoading, setTextLoading] = useState(false);
    const [textSearched, setTextSearched] = useState(false);
    const [textError, setTextError] = useState('');
    const [aiSummary, setAiSummary] = useState('');
    const [refinedQuery, setRefinedQuery] = useState('');

    /* ── Face search state ── */
    const [photo, setPhoto] = useState(null);
    const [preview, setPreview] = useState(null);
    const [faceResults, setFaceResults] = useState([]);
    const [faceLoading, setFaceLoading] = useState(false);
    const [faceSearched, setFaceSearched] = useState(false);
    const [faceMsg, setFaceMsg] = useState({ text: '', ok: true });

    const chips = ['Tall man', 'Short woman', 'Bald', 'Long beard', 'Scar on face', 'Tattoo', 'Dark skin', 'Fair skin', 'Red shirt', 'Black jacket', 'Glasses'];

    /* ── Text search ── */
    const doTextSearch = async (kw) => {
        const q = (kw || keyword).trim();
        if (!q) return;
        setTextLoading(true); setTextError(''); setTextSearched(false);
        setAiSummary(''); setRefinedQuery('');
        try {
            const res = await fetch(`${API_BASE_URL}/search_suspect`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ keyword: q }),
            });
            const data = await res.json();
            if (data.success) {
                setTextResults(data.suspects || []);
                setAiSummary(data.ai_summary || '');
                setRefinedQuery(data.refined_query || '');
                setTextSearched(true);
            } else {
                setTextError(data.message || 'Search failed');
            }
        } catch { setTextError('Network error. Please try again.'); }
        finally { setTextLoading(false); }
    };

    /* ── Face search ── */
    const handlePhotoChange = e => {
        const file = e.target.files[0];
        if (!file) return;
        setPhoto(file);
        setPreview(URL.createObjectURL(file));
        setFaceResults([]); setFaceSearched(false);
        setFaceMsg({ text: '', ok: true });
    };

    const doFaceSearch = async () => {
        if (!photo) { setFaceMsg({ text: 'Please upload a photo first.', ok: false }); return; }
        setFaceLoading(true); setFaceMsg({ text: '', ok: true }); setFaceSearched(false);
        try {
            const fd = new FormData();
            fd.append('image', photo);
            const res = await fetch(`${API_BASE_URL}/suspect/face_search`, {
                method: 'POST', body: fd,
            });
            const data = await res.json();
            if (data.success) {
                setFaceResults(data.suspects || []);
                setFaceSearched(true);
                setFaceMsg({
                    text: data.suspects?.length
                        ? `✅ Found ${data.suspects.length} match(es) using DeepFace AI`
                        : '🔍 No face matches found in active suspect database.',
                    ok: data.suspects?.length > 0,
                });
                if (data.note) setFaceMsg(m => ({ ...m, text: m.text + ' · ' + data.note }));
            } else {
                setFaceMsg({ text: data.message || 'Face search failed.', ok: false });
            }
        } catch { setFaceMsg({ text: 'Network error. Please try again.', ok: false }); }
        finally { setFaceLoading(false); }
    };

    /* ── Shared result card ── */
    const ResultCard = ({ s, showScore = false }) => (
        <div className="bg-white border border-[#E5D9F2] rounded-2xl p-4 shadow-sm hover:shadow-md transition-all">
            <div className="flex gap-4">
                {s.photo_path
                    ? <img src={`http://127.0.0.1:5000/${s.photo_path}`} alt={s.name}
                        className="w-20 h-20 rounded-xl object-cover border-2 border-red-200 flex-shrink-0" />
                    : <div className="w-20 h-20 rounded-xl bg-red-50 flex items-center justify-center text-3xl flex-shrink-0">🕵️</div>
                }
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="font-bold text-gray-900">{s.name}</span>
                        {showScore && s.match_score !== undefined && (
                            <span className={`text-xs px-2 py-0.5 rounded-full font-bold border ${s.match_score >= 70 ? 'bg-green-100 text-green-700 border-green-200' :
                                s.match_score >= 45 ? 'bg-amber-100 text-amber-700 border-amber-200' :
                                    'bg-gray-100 text-gray-500 border-gray-200'
                                }`}>
                                {s.match_score}% match
                            </span>
                        )}
                    </div>
                    {s.crime_type && <p className="text-sm text-red-600 font-medium mb-1">⚡ {s.crime_type}</p>}
                    {s.description && <p className="text-sm text-gray-600 line-clamp-2">{s.description}</p>}
                    {s.ai_reason && (
                        <p className="text-xs text-indigo-500 mt-1 italic">🤖 {s.ai_reason}</p>
                    )}
                    {s.matched_on?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                            {s.matched_on.map((m, i) => (
                                <span key={i} className="text-[10px] px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded-full border border-indigo-100">
                                    {m}
                                </span>
                            ))}
                        </div>
                    )}
                    {s.last_known_location && <p className="text-xs text-gray-400 mt-1">📍 {s.last_known_location}</p>}
                </div>
            </div>
        </div>
    );

    return (
        <div className="max-w-2xl mx-auto space-y-5">

            {/* Mode toggle */}
            <div className="flex gap-2 p-1 bg-gray-100 rounded-xl">
                <button onClick={() => setMode('text')}
                    className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all ${mode === 'text' ? 'bg-white shadow text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}>
                    🔤 Describe Suspect
                </button>
                <button onClick={() => setMode('face')}
                    className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all ${mode === 'face' ? 'bg-white shadow text-indigo-700' : 'text-gray-500 hover:text-gray-700'}`}>
                    📸 Search by Face Photo
                </button>
            </div>

            {/* ── TEXT SEARCH ── */}
            {mode === 'text' && (
                <div className="space-y-4">
                    <p className="text-xs text-center text-gray-400">
                        🤖 Powered by CLIP AI — understands natural language descriptions semantically
                    </p>

                    {/* Quick chips */}
                    <div className="flex flex-wrap gap-1.5 justify-center">
                        {chips.map(c => (
                            <button key={c} onClick={() => { setKeyword(c); doTextSearch(c); }}
                                className="px-3 py-1 text-xs bg-[#F5F0FF] border border-[#A294F9] text-[#7c3aed] rounded-full hover:bg-[#A294F9] hover:text-white transition">
                                {c}
                            </button>
                        ))}
                    </div>

                    <form onSubmit={e => { e.preventDefault(); doTextSearch(); }} className="flex gap-2">
                        <div className="relative flex-1">
                            <input value={keyword} onChange={e => setKeyword(e.target.value)} required
                                placeholder='e.g. "tall dark man with beard and scar near market"'
                                className="w-full border border-gray-300 rounded-xl p-3 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                        </div>

                        {/* 🎤 Voice Button */}
                        {voiceSupport && (
                            <div className="relative flex-shrink-0">
                                {/* Language picker for voice */}
                                <select value={voiceLang} onChange={e => setVoiceLang(e.target.value)}
                                    className="absolute -top-6 right-0 text-[10px] text-gray-400 bg-transparent border-0 outline-none cursor-pointer">
                                    <option value="en-IN">EN</option>
                                    <option value="ta-IN">TA</option>
                                    <option value="hi-IN">HI</option>
                                </select>
                                <button type="button" onClick={toggleVoice}
                                    title={listening ? 'Stop listening' : 'Click to speak your search'}
                                    className={`w-12 h-12 rounded-xl flex items-center justify-center transition font-bold text-lg
                                        ${listening
                                            ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-200'
                                            : 'bg-indigo-100 text-indigo-600 hover:bg-indigo-200 border border-indigo-200'}`}>
                                    {listening ? '⏹' : '🎤'}
                                </button>
                            </div>
                        )}

                        <button type="submit" disabled={textLoading}
                            className="bg-indigo-600 text-white px-5 py-3 rounded-xl font-semibold hover:bg-indigo-700 transition disabled:opacity-60 flex-shrink-0">
                            {textLoading ? <span className="flex items-center gap-2">
                                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                                AI...
                            </span> : '🔍 Search'}
                        </button>
                    </form>

                    {/* Listening indicator */}
                    {listening && (
                        <div className="flex items-center justify-center gap-3 bg-red-50 border border-red-200 rounded-xl p-3">
                            <div className="flex gap-1">
                                {[0, 1, 2, 3, 4].map(i => (
                                    <div key={i} className="w-1 bg-red-500 rounded-full animate-bounce"
                                        style={{ height: `${12 + Math.random() * 16}px`, animationDelay: `${i * 100}ms` }} />
                                ))}
                            </div>
                            <span className="text-red-600 font-semibold text-sm">🎤 Listening… Speak your description</span>
                        </div>
                    )}

                    {textError && <div className="bg-red-50 border border-red-200 text-red-600 p-3 rounded-lg text-sm">{textError}</div>}

                    {aiSummary && (
                        <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3 text-xs text-indigo-700 space-y-1.5">
                            <div className="flex items-start gap-2">
                                <span>🤖</span><span className="font-semibold">{aiSummary}</span>
                            </div>
                            {refinedQuery && (
                                <details className="mt-1">
                                    <summary className="cursor-pointer text-indigo-400 hover:text-indigo-600 select-none">
                                        🔎 See how AI refined your query…
                                    </summary>
                                    <p className="mt-1.5 text-[11px] text-gray-500 italic leading-relaxed pl-4 border-l-2 border-indigo-200">
                                        {refinedQuery}
                                    </p>
                                </details>
                            )}
                        </div>
                    )}

                    {textSearched && textResults.length === 0 && (
                        <div className="text-center py-10 text-gray-400">
                            <div className="text-4xl mb-2">🔍</div>
                            <p>No suspects matched <strong>"{keyword}"</strong>.</p>
                            <p className="text-xs mt-1">Try different keywords or use the Face Search tab.</p>
                        </div>
                    )}

                    <div className="space-y-3">
                        {textResults.map(s => <ResultCard key={s.suspect_id} s={s} showScore={true} />)}
                    </div>
                </div>
            )}

            {/* ── FACE SEARCH ── */}
            {mode === 'face' && (
                <div className="space-y-4">
                    <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 text-xs text-blue-700 flex items-start gap-2">
                        <span>⚡</span>
                        <span>Upload a photo of the suspect. Our <strong>DeepFace Facenet512</strong> AI compares against stored face embeddings — results in under a second.</span>
                    </div>

                    {/* Photo upload area */}
                    <div
                        onClick={() => document.getElementById('face_search_input').click()}
                        className={`border-2 border-dashed rounded-2xl cursor-pointer transition overflow-hidden
                            ${preview ? 'border-indigo-400 bg-indigo-50' : 'border-gray-300 bg-gray-50 hover:border-indigo-400 hover:bg-indigo-50'}`}
                        style={{ minHeight: '140px' }}>
                        {preview ? (
                            <div className="flex items-center gap-4 p-4">
                                <img src={preview} alt="upload" className="w-28 h-28 object-cover rounded-xl shadow border border-indigo-200" />
                                <div>
                                    <p className="text-sm font-semibold text-indigo-700">✅ Photo ready</p>
                                    <p className="text-xs text-gray-400 mt-0.5">{photo?.name}</p>
                                    <p className="text-xs text-indigo-400 mt-2">Click to change photo</p>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center py-10 text-gray-400">
                                <span className="text-4xl mb-2">📸</span>
                                <p className="text-sm font-semibold">Click to upload suspect photo</p>
                                <p className="text-xs mt-1">Clear, well-lit frontal photo works best</p>
                            </div>
                        )}
                    </div>
                    <input id="face_search_input" type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />

                    <button onClick={doFaceSearch} disabled={faceLoading || !photo}
                        className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition disabled:opacity-50 shadow">
                        {faceLoading ? (
                            <span className="flex items-center justify-center gap-2">
                                <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                                Comparing face embeddings…
                            </span>
                        ) : '🔍 Search by Face'}
                    </button>

                    {faceMsg.text && (
                        <div className={`p-3 rounded-xl text-sm font-medium border ${faceMsg.ok ? 'bg-green-50 text-green-700 border-green-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}>{faceMsg.text}</div>
                    )}

                    {faceSearched && faceResults.length === 0 && (
                        <div className="text-center py-8 text-gray-400">
                            <div className="text-4xl mb-2">🤷</div>
                            <p className="text-sm">No face matches found above confidence threshold.</p>
                            <p className="text-xs mt-1 text-gray-300">Try a clearer, brighter, front-facing photo.</p>
                        </div>
                    )}

                    <div className="space-y-3">
                        {faceResults.map((s, i) => (
                            <div key={s.suspect_id || i}>
                                <ResultCard s={s} showScore={true} />
                                {s.match_score >= 70 && (
                                    <div className="mt-1 ml-2 text-xs text-green-600 font-semibold flex items-center gap-1">
                                        <span className="w-2 h-2 rounded-full bg-green-500 inline-block" /> High confidence match
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

/* ─── Tab 3: Suspect History ────────────────────────────────────────────── */
function SuspectHistory() {
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch(`${API_BASE_URL}/suspects/history`)
            .then(r => r.json())
            .then(d => { if (d.success) setHistory(d.history); })
            .finally(() => setLoading(false));
    }, []);

    if (loading) return <div className="text-center py-16 text-gray-400">⏳ Loading history...</div>;

    return (
        <div>
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 mb-5 text-sm text-yellow-800">
                📜 These individuals have served their punishment and been released. Records are visible for <strong>90 days</strong> after release, then archived from public view.
            </div>

            {history.length === 0 && (
                <div className="text-center py-16 text-gray-400">
                    <div className="text-4xl mb-2">📂</div>
                    <p>No recent history records available.</p>
                </div>
            )}

            <div className="space-y-4">
                {history.map(s => (
                    <div key={s.suspect_id} className="bg-white border border-yellow-200 rounded-2xl p-5">
                        <div className="flex gap-4">
                            {s.photo_path
                                ? <img src={`http://127.0.0.1:5000/${s.photo_path}`} alt={s.name}
                                    className="w-16 h-16 rounded-xl object-cover border-2 border-yellow-200 flex-shrink-0 opacity-70" />
                                : <div className="w-16 h-16 rounded-xl bg-yellow-50 flex items-center justify-center text-2xl flex-shrink-0 opacity-70">👤</div>
                            }
                            <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="font-bold text-gray-700">{s.name}</span>
                                    <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-700 border border-yellow-200">RELEASED</span>
                                    <span className="text-xs text-orange-500 font-medium ml-auto">
                                        🕐 Archived in {s.days_left_visible} days
                                    </span>
                                </div>
                                <p className="text-sm text-gray-600 mb-1">{s.description}</p>
                                {s.crime_type && <p className="text-xs text-gray-500"><b>Crime:</b> {s.crime_type}</p>}
                                {s.punishment && <p className="text-xs text-gray-500"><b>Punishment:</b> {s.punishment}</p>}
                                {s.released_at && <p className="text-xs text-gray-400 mt-1">Released: {new Date(s.released_at).toLocaleDateString('en-IN')}</p>}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ─── Tab 4: File Complaint ─────────────────────────────────────────────── */
function FileComplaint() {
    const [suspects, setSuspects] = useState([]);
    const [missingPersons, setMissingPersons] = useState([]);
    const [mpSearch, setMpSearch] = useState('');
    const [showMpDrop, setShowMpDrop] = useState(false);
    const [selectedMp, setSelectedMp] = useState(null);
    const [form, setForm] = useState({
        complainant_name: '', complainant_phone: '', complainant_email: '',
        missing_id: '', suspect_id: '', complaint_details: '',
        incident_location: '', incident_date: '',
    });
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        fetch(`${API_BASE_URL}/suspects`).then(r => r.json()).then(d => { if (d.success) setSuspects(d.suspects); });
        fetch(`${API_BASE_URL}/missing`).then(r => r.json()).then(d => { if (d.success || d.missing) setMissingPersons(d.missing || []); });
    }, []);

    // Filter missing persons by search input
    const filteredMp = missingPersons.filter(p =>
        !mpSearch || p.name?.toLowerCase().includes(mpSearch.toLowerCase()) ||
        p.missing_place?.toLowerCase().includes(mpSearch.toLowerCase())
    );

    const selectMissingPerson = (person) => {
        setSelectedMp(person);
        setForm(f => ({ ...f, missing_id: person.missingid }));
        setShowMpDrop(false);
        setMpSearch('');
    };

    const clearMp = () => {
        setSelectedMp(null);
        setForm(f => ({ ...f, missing_id: '' }));
    };

    const handleChange = e => setForm({ ...form, [e.target.name]: e.target.value });

    const handleSubmit = async e => {
        e.preventDefault(); setLoading(true); setError(''); setResult(null);
        try {
            const res = await fetch(`${API_BASE_URL}/file_complaint`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
            });
            const data = await res.json();
            if (data.success) setResult(data); else setError(data.message || 'Failed');
        } catch { setError('Network error.'); } finally { setLoading(false); }
    };

    if (result) return (
        <div className="max-w-lg mx-auto mt-8 p-8 bg-green-50 border border-green-300 rounded-2xl text-center">
            <div className="text-5xl mb-4">📋</div>
            <h2 className="text-2xl font-bold text-green-700 mb-2">Complaint Filed!</h2>
            <p className="text-green-600 mb-4">{result.message}</p>
            <div className="bg-white border border-green-200 rounded-xl p-4">
                <p className="text-sm text-gray-500 mb-1">Your Reference Number</p>
                <p className="text-3xl font-bold font-mono text-[#A294F9]">{result.reference_no}</p>
                <p className="text-xs text-gray-400 mt-1">Save this to track your complaint with authorities</p>
            </div>
            <button onClick={() => setResult(null)} className="mt-6 bg-[#A294F9] text-white px-6 py-2 rounded-lg hover:bg-[#7c3aed] transition">
                File Another
            </button>
        </div>
    );

    return (
        <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl mx-auto">
            {error && <div className="bg-red-50 border border-red-300 text-red-600 p-3 rounded-lg text-sm">{error}</div>}
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-sm text-yellow-800">
                ⚠️ Filing a false complaint is a legal offence. Please provide accurate information only.
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Your Full Name *</label>
                    <input name="complainant_name" value={form.complainant_name} onChange={handleChange} required
                        placeholder="Your full name"
                        className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9]" />
                </div>
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Phone Number *</label>
                    <input name="complainant_phone" value={form.complainant_phone} onChange={handleChange} required
                        placeholder="Your contact number"
                        className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9]" />
                </div>
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Email Address</label>
                    <input type="email" name="complainant_email" value={form.complainant_email} onChange={handleChange}
                        placeholder="your@email.com"
                        className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9]" />
                </div>
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Incident Date</label>
                    <input type="date" name="incident_date" value={form.incident_date} onChange={handleChange}
                        className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9]" />
                </div>
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Select Suspect (optional)</label>
                    <select name="suspect_id" value={form.suspect_id} onChange={handleChange}
                        className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9]">
                        <option value="">-- Select from official list --</option>
                        {suspects.map(s => <option key={s.suspect_id} value={s.suspect_id}>{s.name} — {s.crime_type}</option>)}
                    </select>
                </div>
                <div className="relative">
                    <label className="block text-sm font-semibold text-gray-700 mb-1">🔍 Link to Missing Person Case <span className="text-gray-400 font-normal">(optional)</span></label>

                    {/* Selected preview card */}
                    {selectedMp ? (
                        <div className="flex items-center gap-3 border border-indigo-200 bg-indigo-50 rounded-xl px-3 py-2">
                            <div className="w-10 h-10 rounded-lg overflow-hidden border border-indigo-200 flex-shrink-0 bg-gray-100">
                                {selectedMp.missingphoto
                                    ? <img src={`${API_BASE_URL}/image?img=${selectedMp.missingphoto}`} alt={selectedMp.name} className="w-full h-full object-cover" />
                                    : <div className="w-full h-full flex items-center justify-center text-lg">👤</div>
                                }
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="font-bold text-sm text-indigo-800 truncate">{selectedMp.name}</p>
                                <p className="text-xs text-indigo-500 truncate">{selectedMp.missing_place || 'Location unknown'}</p>
                            </div>
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${selectedMp.status === 'missing' ? 'bg-red-100 text-red-600' :
                                    selectedMp.status === 'sighted' ? 'bg-yellow-100 text-yellow-600' : 'bg-green-100 text-green-600'
                                }`}>{selectedMp.status}</span>
                            <button type="button" onClick={clearMp}
                                className="ml-1 text-gray-400 hover:text-red-500 text-lg font-bold leading-none">✕</button>
                        </div>
                    ) : (
                        <div className="relative">
                            <input
                                type="text"
                                value={mpSearch}
                                onFocus={() => setShowMpDrop(true)}
                                onChange={e => { setMpSearch(e.target.value); setShowMpDrop(true); }}
                                placeholder="Search by name or place… (leave blank if not linked)"
                                className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9]"
                            />
                            {showMpDrop && (
                                <div className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl max-h-56 overflow-y-auto">
                                    {filteredMp.length === 0 ? (
                                        <p className="text-center text-gray-400 text-sm py-4">No matching cases found</p>
                                    ) : filteredMp.map(p => (
                                        <button key={p.missingid} type="button"
                                            onClick={() => selectMissingPerson(p)}
                                            className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-indigo-50 transition text-left border-b border-gray-50 last:border-0">
                                            <div className="w-9 h-9 rounded-lg overflow-hidden border border-gray-200 flex-shrink-0 bg-gray-100">
                                                {p.missingphoto
                                                    ? <img src={`${API_BASE_URL}/image?img=${p.missingphoto}`} alt={p.name} className="w-full h-full object-cover" />
                                                    : <div className="w-full h-full flex items-center justify-center text-base">👤</div>
                                                }
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-semibold text-sm text-gray-800 truncate">{p.name}</p>
                                                <p className="text-xs text-gray-400 truncate">{p.missing_place || 'Unknown'} · Age {p.age}</p>
                                            </div>
                                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${p.status === 'missing' ? 'bg-red-100 text-red-600' :
                                                    p.status === 'sighted' ? 'bg-yellow-100 text-yellow-600' : 'bg-green-100 text-green-600'
                                                }`}>{p.status}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
            <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Incident Location *</label>
                <input name="incident_location" value={form.incident_location} onChange={handleChange} required
                    placeholder="Where did the incident happen?"
                    className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9]" />
            </div>
            <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Full Complaint Details *</label>
                <textarea name="complaint_details" value={form.complaint_details} onChange={handleChange} required rows={5}
                    placeholder="Describe the full incident in detail..."
                    className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9]" />
            </div>
            <button type="submit" disabled={loading}
                className="w-full bg-red-600 text-white py-3 rounded-xl font-semibold hover:bg-red-700 transition disabled:opacity-60 shadow-lg">
                {loading ? '⏳ Filing Complaint...' : '📋 File Official Complaint'}
            </button>
        </form>
    );
}

/* ─── Main SuspectPortal Page ──────────────────────────────────────────── */
const TABS = [
    { id: 'browse', icon: '📋', label: 'Active Suspects', desc: 'View official government-listed suspects' },
    { id: 'search', icon: '🔍', label: 'Search', desc: 'Search by physical features or clothing' },
    { id: 'history', icon: '📜', label: 'History', desc: 'Past suspects who served punishment' },
    { id: 'complaint', icon: '📝', label: 'File Complaint', desc: 'Report an incident to authorities' },
];

const SuspectPortal = () => {
    const [activeTab, setActiveTab] = useState('browse');
    const { user } = useStore();
    const isAdmin = user?.role === 'admin';

    // Admins manage complaints — they don't file them
    const visibleTabs = isAdmin ? TABS.filter(t => t.id !== 'complaint') : TABS;

    return (
        <div className="min-h-screen bg-gradient-to-br from-[#F5F0FF] via-white to-[#FFF0F0] py-10 px-4">
            <div className="max-w-4xl mx-auto">

                {/* Header */}
                <div className="text-center mb-10">
                    <div className="inline-flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-full text-sm font-semibold mb-4">
                        🚨 Government Suspect Registry
                    </div>
                    <h1 className="text-4xl font-extrabold text-gray-900 mb-3">
                        Suspect <span className="text-[#A294F9]">Portal</span>
                    </h1>
                    <p className="text-gray-500 max-w-xl mx-auto">
                        Official government-maintained suspect database. You can view active suspects, search by characteristics, check history, and file complaints with authorities.
                    </p>
                </div>

                {/* Tabs */}
                <div className={`grid gap-3 mb-8 ${isAdmin ? 'grid-cols-3' : 'grid-cols-2 md:grid-cols-4'}`}>
                    {visibleTabs.map(tab => (
                        <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                            className={`p-3 rounded-2xl border-2 text-left transition-all ${activeTab === tab.id
                                ? 'border-[#A294F9] bg-[#F5F0FF] shadow-md'
                                : 'border-gray-200 bg-white hover:border-[#A294F9]'
                                }`}>
                            <div className="text-xl mb-1">{tab.icon}</div>
                            <div className="font-bold text-sm text-gray-800">{tab.label}</div>
                            <div className="text-xs text-gray-400 leading-tight mt-0.5">{tab.desc}</div>
                        </button>
                    ))}
                </div>

                {/* Content */}
                <div className="bg-white rounded-3xl shadow-xl p-6 md:p-8 border border-[#E5D9F2]">
                    {activeTab === 'browse' && <BrowseSuspects />}
                    {activeTab === 'search' && <SearchSuspects />}
                    {activeTab === 'history' && <SuspectHistory />}
                    {activeTab === 'complaint' && <FileComplaint />}
                </div>

                {isAdmin
                    ? <p className="text-xs text-indigo-500 font-medium">🛡️ Admin view — complaint filing is managed from the Admin Panel</p>
                    : <p className="text-center text-xs text-gray-400">🔒 This registry is managed by government authorities. Public users can only view and file complaints.</p>
                }
            </div>
        </div>
    );
};

export default SuspectPortal;
