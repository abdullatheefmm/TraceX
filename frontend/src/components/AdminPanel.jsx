import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/index';
import { API_BASE_URL } from '../config/api';
import AnalyticsDashboard from './AnalyticsDashboard';

/* ─── Admin Add Suspect Form (Simplified) ──────────────────────────────── */
function AddSuspect({ token, onAdded }) {
    const [form, setForm] = useState({
        name: '', crime_type: '', last_known_location: '', description: '',
    });
    const [photo, setPhoto] = useState(null);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [msg, setMsg] = useState({ text: '', ok: false });

    const handleChange = e => setForm({ ...form, [e.target.name]: e.target.value });

    const handlePhoto = e => {
        const file = e.target.files[0];
        if (!file) return;
        setPhoto(file);
        setPreview(URL.createObjectURL(file));
    };

    const handleSubmit = async e => {
        e.preventDefault();
        if (!photo) { setMsg({ text: '⚠️ Please upload a suspect photo.', ok: false }); return; }
        setLoading(true); setMsg({ text: '', ok: false });
        try {
            const fd = new FormData();
            Object.entries(form).forEach(([k, v]) => fd.append(k, v));
            fd.append('suspect_photo', photo);
            const res = await fetch(`${API_BASE_URL}/admin/suspects`, {
                method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd,
            });
            const data = await res.json();
            setMsg({ text: data.message, ok: data.success });
            if (data.success) {
                setForm({ name: '', crime_type: '', last_known_location: '', description: '' });
                setPhoto(null); setPreview(null);
                onAdded();
            }
        } catch { setMsg({ text: 'Network error.', ok: false }); }
        finally { setLoading(false); }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-5 max-w-2xl mx-auto">
            <div>
                <h2 className="text-xl font-bold text-gray-900">➕ Add New Suspect</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                    Upload a clear photo — CLIP AI will extract visual features automatically.
                </p>
            </div>

            {msg.text && (
                <div className={`p-3 rounded-xl text-sm font-medium border ${msg.ok ? 'bg-green-50 text-green-700 border-green-200'
                    : 'bg-red-50 text-red-700 border-red-200'
                    }`}>{msg.text}</div>
            )}

            <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                    📷 Suspect Photo <span className="text-red-500">*</span>
                </label>
                <div
                    onClick={() => document.getElementById('suspect_photo_input').click()}
                    className={`relative border-2 border-dashed rounded-2xl cursor-pointer transition overflow-hidden
                        ${preview ? 'border-indigo-400 bg-indigo-50' : 'border-gray-300 bg-gray-50 hover:border-indigo-400 hover:bg-indigo-50'}`}
                    style={{ minHeight: '160px' }}>
                    {preview ? (
                        <div className="flex items-center gap-4 p-4">
                            <img src={preview} alt="preview"
                                className="w-32 h-32 object-cover rounded-xl shadow border border-indigo-200" />
                            <div>
                                <p className="text-sm font-semibold text-indigo-700">✅ Photo selected</p>
                                <p className="text-xs text-gray-500 mt-1">{photo?.name}</p>
                                <p className="text-xs text-indigo-500 mt-2">Click to change photo</p>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-10 text-gray-400">
                            <span className="text-4xl mb-2">📸</span>
                            <p className="text-sm font-semibold">Click to upload suspect photo</p>
                            <p className="text-xs mt-1">JPG, PNG supported</p>
                        </div>
                    )}
                </div>
                <input id="suspect_photo_input" type="file" accept="image/*"
                    onChange={handlePhoto} className="hidden" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                        Full Name <span className="text-red-500">*</span>
                    </label>
                    <input name="name" value={form.name} onChange={handleChange} required
                        placeholder="Suspect's full name or alias"
                        className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                </div>
                <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                        Crime Type <span className="text-red-500">*</span>
                    </label>
                    <select name="crime_type" value={form.crime_type} onChange={handleChange} required
                        className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white">
                        <option value="">— Select Crime Type —</option>

                        <optgroup label="🔴 Crimes Against Persons">
                            <option>Murder</option>
                            <option>Attempted Murder</option>
                            <option>Culpable Homicide</option>
                            <option>Kidnapping</option>
                            <option>Abduction</option>
                            <option>Human Trafficking</option>
                            <option>Child Trafficking</option>
                            <option>Sexual Assault</option>
                            <option>Rape</option>
                            <option>Stalking</option>
                            <option>Domestic Violence</option>
                            <option>Assault &amp; Battery</option>
                            <option>Grievous Hurt</option>
                            <option>Acid Attack</option>
                            <option>Eve Teasing / Harassment</option>
                            <option>Child Abuse</option>
                            <option>Elder Abuse</option>
                        </optgroup>

                        <optgroup label="🟠 Property &amp; Financial Crimes">
                            <option>Robbery</option>
                            <option>Dacoity (Armed Robbery)</option>
                            <option>Burglary</option>
                            <option>Theft</option>
                            <option>Fraud / Cheating</option>
                            <option>Forgery</option>
                            <option>Extortion</option>
                            <option>Money Laundering</option>
                            <option>Vehicle Theft</option>
                            <option>Chain Snatching</option>
                            <option>Land Grabbing</option>
                        </optgroup>

                        <optgroup label="🟡 Drug &amp; Narcotics">
                            <option>Drug Trafficking</option>
                            <option>Drug Possession</option>
                            <option>Drug Manufacturing</option>
                            <option>Smuggling</option>
                        </optgroup>

                        <optgroup label="🔵 Cybercrime &amp; Tech">
                            <option>Cybercrime</option>
                            <option>Online Fraud / Scam</option>
                            <option>Identity Theft</option>
                            <option>Hacking</option>
                            <option>Cyber Stalking</option>
                            <option>Child Pornography / CSAM</option>
                            <option>Phishing</option>
                        </optgroup>

                        <optgroup label="🟣 Organized &amp; Serious Crime">
                            <option>Terrorism</option>
                            <option>Sedition</option>
                            <option>Gangsterism / Organized Crime</option>
                            <option>Arms Trafficking</option>
                            <option>Explosives Possession</option>
                            <option>Arson</option>
                            <option>Rioting</option>
                            <option>Mob Lynching</option>
                        </optgroup>

                        <optgroup label="⚫ Other">
                            <option>Corruption / Bribery</option>
                            <option>Dowry Harassment</option>
                            <option>Honor Killing</option>
                            <option>Wildlife Poaching</option>
                            <option>Environmental Crime</option>
                            <option>Hit and Run</option>
                            <option>Drunk Driving</option>
                            <option>Other</option>
                        </optgroup>
                    </select>
                </div>
                <div className="md:col-span-2">
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Last Known Location</label>
                    <input name="last_known_location" value={form.last_known_location}
                        onChange={handleChange} placeholder="City, area or landmark"
                        className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                </div>
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Case Notes <span className="text-red-500">*</span>
                </label>
                <textarea name="description" value={form.description} onChange={handleChange}
                    required rows={3}
                    placeholder="Brief case notes — known aliases, danger level, any other relevant information..."
                    className="w-full border border-gray-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none" />
            </div>

            <button type="submit" disabled={loading}
                className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition disabled:opacity-60 shadow-lg">
                {loading ? '⏳ Adding to Registry...' : '➕ Add to Suspect Registry'}
            </button>
        </form>
    );
}

/* ─── Admin Suspect List ────────────────────────────────────────────────── */
function ManageSuspects({ token }) {
    const [suspects, setSuspects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('active');
    const [actionMsg, setActionMsg] = useState('');
    const [releaseForm, setReleaseForm] = useState({ id: null, punishment: '' });

    const load = () => {
        setLoading(true);
        fetch(`${API_BASE_URL}/admin/suspects?status=${filter}`, { headers: { Authorization: `Bearer ${token}` } })
            .then(r => r.json())
            .then(d => { if (d.success) setSuspects(d.suspects); })
            .finally(() => setLoading(false));
    };

    useEffect(() => { load(); }, [filter]);

    const doDelete = async (id, name) => {
        if (!window.confirm(`Permanently delete "${name}"? This cannot be undone.`)) return;
        const res = await fetch(`${API_BASE_URL}/admin/suspects/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        setActionMsg(data.message); load();
    };

    const doRelease = async (id) => {
        if (!releaseForm.punishment.trim()) { alert('Please enter punishment details before releasing.'); return; }
        const res = await fetch(`${API_BASE_URL}/admin/suspects/${id}/release`, {
            method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ punishment: releaseForm.punishment }),
        });
        const data = await res.json();
        setActionMsg(data.message); setReleaseForm({ id: null, punishment: '' }); load();
    };

    const doReactivate = async (id) => {
        const res = await fetch(`${API_BASE_URL}/admin/suspects/${id}/reactivate`, {
            method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        });
        const data = await res.json();
        setActionMsg(data.message); load();
    };

    const statusColor = { active: 'bg-red-100 text-red-700', history: 'bg-yellow-100 text-yellow-700' };

    return (
        <div>
            <div className="flex gap-2 mb-5">
                {['active', 'history'].map(s => (
                    <button key={s} onClick={() => setFilter(s)}
                        className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${filter === s ? 'bg-[#A294F9] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                        {s === 'active' ? '🔴 Active' : '📜 History'}
                    </button>
                ))}
            </div>

            {actionMsg && (
                <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-xl text-sm text-blue-700">{actionMsg}</div>
            )}

            {loading ? <div className="text-center py-10 text-gray-400">⏳ Loading...</div> : (
                <div className="space-y-4">
                    {suspects.length === 0 && <div className="text-center py-10 text-gray-400">No {filter} suspects.</div>}
                    {suspects.map(s => (
                        <div key={s.suspect_id} className="bg-white border border-gray-200 rounded-2xl p-4">
                            <div className="flex gap-4">
                                {s.photo_path
                                    ? <img src={`http://127.0.0.1:5000/${s.photo_path}`} alt={s.name}
                                        className="w-16 h-16 rounded-xl object-cover border flex-shrink-0" />
                                    : <div className="w-16 h-16 rounded-xl bg-gray-100 flex items-center justify-center text-2xl flex-shrink-0">🕵️</div>
                                }
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="font-bold text-gray-900">{s.name}</span>
                                        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${statusColor[s.status] || 'bg-gray-100 text-gray-600'}`}>
                                            {s.status?.toUpperCase()}
                                        </span>
                                        {s.case_reference && <span className="text-xs text-gray-400 font-mono">#{s.case_reference}</span>}
                                    </div>
                                    {s.crime_type && <p className="text-sm text-red-600 font-medium">{s.crime_type}</p>}
                                    <p className="text-sm text-gray-600 mt-0.5">{s.description}</p>
                                    {s.status === 'history' && s.days_left_visible !== null && (
                                        <p className="text-xs text-orange-500 mt-1">
                                            ⏳ Public visibility: {s.days_left_visible} days remaining
                                            {!s.can_reactivate && ' (cannot reactivate — expired)'}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {releaseForm.id === s.suspect_id && (
                                <div className="mt-3 flex gap-2">
                                    <input value={releaseForm.punishment} onChange={e => setReleaseForm({ ...releaseForm, punishment: e.target.value })}
                                        placeholder="Punishment served (e.g. 5 years imprisonment)"
                                        className="flex-1 border border-yellow-300 rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400" />
                                    <button onClick={() => doRelease(s.suspect_id)}
                                        className="bg-yellow-500 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-yellow-600 transition">
                                        Confirm Release
                                    </button>
                                    <button onClick={() => setReleaseForm({ id: null, punishment: '' })}
                                        className="bg-gray-200 text-gray-600 px-3 py-2 rounded-xl text-sm hover:bg-gray-300 transition">
                                        Cancel
                                    </button>
                                </div>
                            )}

                            <div className="flex gap-2 mt-3 flex-wrap">
                                {s.status === 'active' && (
                                    <>
                                        <button onClick={() => setReleaseForm({ id: s.suspect_id, punishment: '' })}
                                            className="px-4 py-2 bg-yellow-50 border border-yellow-300 text-yellow-700 rounded-xl text-xs font-semibold hover:bg-yellow-100 transition">
                                            ✅ Mark as Released
                                        </button>
                                        <button onClick={() => doDelete(s.suspect_id, s.name)}
                                            className="px-4 py-2 bg-red-50 border border-red-300 text-red-700 rounded-xl text-xs font-semibold hover:bg-red-100 transition">
                                            🗑 Delete Permanently
                                        </button>
                                    </>
                                )}
                                {s.status === 'history' && s.can_reactivate && (
                                    <button onClick={() => doReactivate(s.suspect_id)}
                                        className="px-4 py-2 bg-red-50 border border-red-300 text-red-700 rounded-xl text-xs font-semibold hover:bg-red-100 transition">
                                        🔄 Reactivate (within {s.days_left_visible} days)
                                    </button>
                                )}
                                {s.status === 'history' && !s.can_reactivate && (
                                    <span className="px-4 py-2 bg-gray-50 border border-gray-200 text-gray-400 rounded-xl text-xs">
                                        🔒 90-day window expired — use Add Suspect to re-list
                                    </span>
                                )}
                                {s.status === 'history' && (
                                    <button onClick={() => doDelete(s.suspect_id, s.name)}
                                        className="px-4 py-2 bg-red-50 border border-red-300 text-red-700 rounded-xl text-xs font-semibold hover:bg-red-100 transition">
                                        🗑 Delete Permanently
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ─── Notify Modal ──────────────────────────────────────────────────────── */
function NotifyModal({ complaint, token, onClose }) {
    const [method, setMethod] = useState('whatsapp');
    const [subject, setSubject] = useState(`Update on your complaint ${complaint.reference_no}`);
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [result, setResult] = useState(null);

    const TEMPLATES = [
        { label: '✅ Resolved', text: `Dear ${complaint.complainant_name},\n\nYour complaint (Ref: ${complaint.reference_no}) has been reviewed and resolved by our authorities. We appreciate your cooperation in reporting this matter.\n\nThank you,\nTraceX Authority` },
        { label: '🔍 Under Review', text: `Dear ${complaint.complainant_name},\n\nYour complaint (Ref: ${complaint.reference_no}) is currently under active review by our team. We will update you once further action has been taken.\n\nThank you for your patience.\n\nTraceX Authority` },
        { label: '📋 Received', text: `Dear ${complaint.complainant_name},\n\nWe have received your complaint (Ref: ${complaint.reference_no}) and it has been logged in our system. Authorities will review it shortly.\n\nTraceX Authority` },
        { label: '❌ Rejected', text: `Dear ${complaint.complainant_name},\n\nAfter careful review, your complaint (Ref: ${complaint.reference_no}) could not be processed at this time due to insufficient information. Please re-file with additional details if needed.\n\nTraceX Authority` },
    ];

    const send = async () => {
        if (!message.trim()) return;
        setSending(true); setResult(null);
        const payload = { method, email: complaint.complainant_email, phone: complaint.complainant_phone, subject, message, reference_no: complaint.reference_no };
        try {
            const res = await fetch(`${API_BASE_URL}/admin/notify_reporter`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            setResult({ ok: data.success, msg: data.message });
        } catch {
            setResult({ ok: false, msg: 'Network error. Please try again.' });
        } finally { setSending(false); }
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-gray-100">
                <div className="flex items-center justify-between p-5 border-b border-gray-100">
                    <div>
                        <h3 className="font-bold text-gray-900 text-base">📨 Notify Reporter</h3>
                        <p className="text-xs text-gray-400 mt-0.5">{complaint.complainant_name} · Ref: {complaint.reference_no}</p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">✕</button>
                </div>

                <div className="p-5 space-y-4">
                    <div className="flex gap-2 p-1 bg-gray-100 rounded-xl">
                        <button onClick={() => setMethod('whatsapp')}
                            className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${method === 'whatsapp' ? 'bg-green-500 text-white shadow' : 'text-gray-500 hover:text-gray-700'}`}>
                            💬 WhatsApp
                        </button>
                        <button onClick={() => setMethod('email')} disabled={!complaint.complainant_email}
                            className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${method === 'email' ? 'bg-indigo-600 text-white shadow' : 'text-gray-500 hover:text-gray-700'} disabled:opacity-40`}>
                            📧 Email
                        </button>
                    </div>

                    <div className="bg-gray-50 rounded-xl p-3 text-xs space-y-1">
                        <p><span className="text-gray-400">To:</span> <span className="font-semibold text-gray-700">{complaint.complainant_name}</span></p>
                        {method === 'email' && <p><span className="text-gray-400">Email:</span> <span className="text-indigo-600">{complaint.complainant_email || '—'}</span></p>}
                        {method === 'whatsapp' && <p><span className="text-gray-400">Phone:</span> <span className="text-green-600">{complaint.complainant_phone || '—'}</span></p>}
                    </div>

                    <div>
                        <p className="text-xs text-gray-400 mb-1.5 font-medium">Quick Templates</p>
                        <div className="flex flex-wrap gap-1.5">
                            {TEMPLATES.map(t => (
                                <button key={t.label} onClick={() => setMessage(t.text)}
                                    className="text-xs px-2.5 py-1 bg-indigo-50 text-indigo-600 border border-indigo-100 rounded-lg hover:bg-indigo-100 transition">
                                    {t.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {method === 'email' && (
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1">Subject</label>
                            <input value={subject} onChange={e => setSubject(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Message</label>
                        <textarea value={message} onChange={e => setMessage(e.target.value)} rows={6}
                            placeholder="Type your message or use a quick template above…"
                            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none" />
                    </div>

                    {result && (
                        <div className={`p-3 rounded-xl text-sm font-medium ${result.ok ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-600 border border-red-200'}`}>
                            {result.msg}
                        </div>
                    )}

                    <button onClick={send} disabled={sending || !message.trim()}
                        className={`w-full py-3 rounded-xl font-bold text-white transition shadow disabled:opacity-50 ${method === 'whatsapp' ? 'bg-green-500 hover:bg-green-600' : 'bg-indigo-600 hover:bg-indigo-700'}`}>
                        {sending ? '⏳ Sending…' : method === 'whatsapp' ? '💬 Send WhatsApp Message' : '📧 Send Email'}
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ─── View Complaints ───────────────────────────────────────────────────── */
function ViewComplaints({ token }) {
    const [complaints, setComplaints] = useState([]);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(null);
    const [notifyTarget, setNotifyTarget] = useState(null);
    const [view, setView] = useState('active');
    const [confirmDel, setConfirmDel] = useState(null);

    const load = (v) => {
        const currentView = v || view;
        setLoading(true);
        fetch(`${API_BASE_URL}/admin/complaints?view=${currentView}`, { headers: { Authorization: `Bearer ${token}` } })
            .then(r => r.json())
            .then(d => { if (d.success) setComplaints(d.complaints); })
            .finally(() => setLoading(false));
    };
    useEffect(() => { load(view); }, [view]);

    const updateStatus = async (id, status, notes) => {
        setUpdating(id);
        await fetch(`${API_BASE_URL}/admin/complaints/${id}`, {
            method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ status, authority_notes: notes }),
        });
        load(); setUpdating(null);
    };

    const archive = async (id) => {
        setUpdating(id);
        await fetch(`${API_BASE_URL}/admin/complaints/${id}`, {
            method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'archive' }),
        });
        load(); setUpdating(null);
    };

    const unarchive = async (id) => {
        setUpdating(id);
        await fetch(`${API_BASE_URL}/admin/complaints/${id}`, {
            method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'unarchive' }),
        });
        load(); setUpdating(null);
    };

    const deletePermanently = async (id) => {
        setUpdating(id);
        await fetch(`${API_BASE_URL}/admin/complaints/${id}`, {
            method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
        });
        setConfirmDel(null);
        load(); setUpdating(null);
    };

    const statusColor = {
        filed: 'bg-blue-100 text-blue-700',
        reviewed: 'bg-yellow-100 text-yellow-700',
        resolved: 'bg-green-100 text-green-700',
        rejected: 'bg-red-100 text-red-700',
    };

    return (
        <>
            {notifyTarget && <NotifyModal complaint={notifyTarget} token={token} onClose={() => setNotifyTarget(null)} />}

            {confirmDel && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                    onClick={e => e.target === e.currentTarget && setConfirmDel(null)}>
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center">
                        <div className="text-4xl mb-3">⚠️</div>
                        <h3 className="font-bold text-gray-900 text-lg mb-2">Permanently Delete?</h3>
                        <p className="text-sm text-gray-500 mb-1">Ref: <span className="font-mono font-bold text-red-500">{confirmDel.reference_no}</span></p>
                        <p className="text-xs text-gray-400 mb-6">This <strong>cannot be undone</strong>. The complaint will be removed from the database forever.</p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmDel(null)}
                                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-semibold hover:bg-gray-50 transition">Cancel</button>
                            <button onClick={() => deletePermanently(confirmDel.complaint_id)}
                                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 transition">🗑️ Delete Forever</button>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex gap-2 p-1 bg-gray-100 rounded-xl mb-5">
                <button onClick={() => setView('active')}
                    className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${view === 'active' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
                    📋 Active
                </button>
                <button onClick={() => setView('archived')}
                    className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${view === 'archived' ? 'bg-amber-500 text-white shadow' : 'text-gray-500 hover:text-gray-700'}`}>
                    📦 Archived
                </button>
            </div>

            {loading && <div className="text-center py-10 text-gray-400">⏳ Loading...</div>}

            {!loading && (
                <div className="space-y-4">
                    {complaints.length === 0 && (
                        <div className="text-center py-12 text-gray-400">
                            {view === 'archived' ? '📦 No archived complaints.' : 'No complaints filed yet.'}
                        </div>
                    )}
                    {complaints.map(c => (
                        <div key={c.complaint_id} className="bg-white border border-gray-200 rounded-2xl p-5">
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center flex-wrap gap-2">
                                    <span className="font-mono text-sm font-bold text-[#A294F9]">{c.reference_no}</span>
                                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${statusColor[c.status] || 'bg-gray-100 text-gray-600'}`}>
                                        {c.status?.toUpperCase()}
                                    </span>
                                    {view === 'archived' && <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">📦 ARCHIVED</span>}
                                </div>
                                <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <span className="text-xs text-gray-400 mr-1">{c.filed_at ? new Date(c.filed_at).toLocaleDateString('en-IN') : ''}</span>
                                    {view === 'active' ? (
                                        <button onClick={() => archive(c.complaint_id)} disabled={updating === c.complaint_id}
                                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition disabled:opacity-40">
                                            📦 Archive
                                        </button>
                                    ) : (
                                        <button onClick={() => unarchive(c.complaint_id)} disabled={updating === c.complaint_id}
                                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 transition disabled:opacity-40">
                                            ↩ Restore
                                        </button>
                                    )}
                                    <button onClick={() => setConfirmDel(c)} disabled={updating === c.complaint_id}
                                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 transition disabled:opacity-40">
                                        🗑️ Delete
                                    </button>
                                </div>
                            </div>

                            <div className="flex items-center justify-between mb-2">
                                <div>
                                    <p className="text-sm font-semibold text-gray-900">{c.complainant_name} · {c.complainant_phone}</p>
                                    {c.complainant_email && <p className="text-xs text-gray-500">{c.complainant_email}</p>}
                                </div>
                                <button onClick={() => setNotifyTarget(c)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-semibold hover:bg-indigo-100 transition flex-shrink-0">
                                    📨 Notify
                                </button>
                            </div>

                            <p className="text-sm text-gray-700 mb-1"><b>Location:</b> {c.incident_location}</p>
                            <p className="text-sm text-gray-700 mb-3"><b>Details:</b> {c.complaint_details}</p>
                            {c.authority_notes && <p className="text-sm text-blue-700 bg-blue-50 rounded-lg p-2 mb-3"><b>Authority Notes:</b> {c.authority_notes}</p>}
                            {view === 'active' && (
                                <div className="flex gap-2 flex-wrap">
                                    {['reviewed', 'resolved', 'rejected'].map(s => (
                                        <button key={s} disabled={c.status === s || updating === c.complaint_id}
                                            onClick={() => updateStatus(c.complaint_id, s, c.authority_notes || '')}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition disabled:opacity-40 ${s === 'resolved' ? 'bg-green-100 text-green-700 hover:bg-green-200 border border-green-200' :
                                                s === 'rejected' ? 'bg-red-100 text-red-700 hover:bg-red-200 border border-red-200' :
                                                    'bg-yellow-100 text-yellow-700 hover:bg-yellow-200 border border-yellow-200'
                                                }`}>
                                            Mark {s}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}


/* ─── Tab: Reward Management ────────────────────────────────────────────── */
function RewardManagement({ token }) {
    const [cases, setCases] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modal, setModal] = useState(null);
    const [sightings, setSightings] = useState([]);
    const [sightingsLoading, setSightingsLoading] = useState(false);
    const [form, setForm] = useState({ finder_name: '', finder_phone: '' });
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState({ text: '', ok: true });
    const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

    const load = async () => {
        setLoading(true);
        try {
            const r = await fetch(`${API}/missing`, { headers: { 'x-access-token': token } });
            const d = await r.json();
            if (d.success) setCases((d.missing || []).filter(p => p.reward_amount));
        } catch { /* ignore */ }
        finally { setLoading(false); }
    };

    useEffect(() => { load(); }, []);

    const openModal = async (person) => {
        setModal(person);
        setForm({ finder_name: '', finder_phone: '' });
        setMsg({ text: '', ok: true });
        setSightings([]);
        setSightingsLoading(true);
        try {
            const r = await fetch(`${API}/sightings/${person.missingid}`, { headers: { 'x-access-token': token } });
            const d = await r.json();
            const list = d.sightings || [];
            setSightings(list);
            if (list.length > 0) {
                setForm({
                    finder_name: list[0].lastseen_person_name || '',
                    finder_phone: list[0].lastseen_person_contact || '',
                });
            }
        } catch { /* ignore */ }
        finally { setSightingsLoading(false); }
    };

    const pickSighter = (s) => setForm({
        finder_name: s.lastseen_person_name || '',
        finder_phone: s.lastseen_person_contact || '',
    });

    const allocate = async () => {
        if (!form.finder_name.trim()) { setMsg({ text: 'Finder name is required.', ok: false }); return; }
        setSaving(true); setMsg({ text: '', ok: true });
        try {
            const r = await fetch(`${API}/admin/reward/${modal.missingid}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-access-token': token },
                body: JSON.stringify(form),
            });
            const d = await r.json();
            if (d.success) {
                setMsg({ text: `✅ Reward allocated to ${form.finder_name}!`, ok: true });
                setTimeout(() => { setModal(null); load(); }, 1500);
            } else setMsg({ text: d.message || 'Failed to allocate.', ok: false });
        } catch { setMsg({ text: 'Network error.', ok: false }); }
        finally { setSaving(false); }
    };

    const STATUS = {
        unclaimed: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', badge: '🟡 Unclaimed' },
        allocated: { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', badge: '✅ Allocated' },
    };

    if (loading) return <div className="text-center py-16 text-gray-400 text-lg">⏳ Loading reward cases…</div>;
    if (cases.length === 0) return (
        <div className="text-center py-16">
            <div className="text-5xl mb-3">🏆</div>
            <p className="text-gray-500 font-semibold">No cases with rewards posted yet.</p>
            <p className="text-gray-400 text-sm mt-1">Rewards appear here when reporters add them while filing a missing person report.</p>
        </div>
    );

    return (
        <>
            <div className="mb-5 flex items-center justify-between">
                <div>
                    <h2 className="text-xl font-bold text-gray-800">🏆 Reward Management</h2>
                    <p className="text-sm text-gray-500 mt-0.5">
                        {cases.length} case{cases.length !== 1 ? 's' : ''} with rewards · Only admin can allocate
                    </p>
                </div>
                <button onClick={load} className="text-xs px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg transition">🔄 Refresh</button>
            </div>

            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 text-sm text-indigo-700 mb-5 flex items-start gap-2">
                <span className="text-lg">ℹ️</span>
                <span>Family-offered rewards. Click <strong>Allocate Reward</strong> — the sighter's name and phone are <strong>auto-filled</strong> from their sighting report.</span>
            </div>

            <div className="space-y-4">
                {cases.map(p => {
                    const s = STATUS[p.reward_status] || STATUS.unclaimed;
                    const missingDate = p.missing_date ? new Date(p.missing_date).toLocaleDateString('en-IN') : 'N/A';
                    return (
                        <div key={p.missingid} className={`rounded-2xl border-2 p-5 ${s.bg} ${s.border}`}>
                            <div className="flex gap-4 items-start">
                                {p.missingphoto
                                    ? <img src={`http://127.0.0.1:5000/${p.missingphoto}`} alt={p.name}
                                        className="w-20 h-20 rounded-xl object-cover border-2 border-white shadow flex-shrink-0" />
                                    : <div className="w-20 h-20 rounded-xl bg-white border-2 border-gray-200 flex items-center justify-center text-3xl flex-shrink-0">👤</div>
                                }
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-3 flex-wrap mb-2">
                                        <h3 className="font-bold text-gray-900 text-lg">{p.name}</h3>
                                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${s.bg} ${s.text} ${s.border}`}>{s.badge}</span>
                                        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${p.status === 'missing' ? 'bg-red-100 text-red-600' :
                                            p.status === 'found' ? 'bg-green-100 text-green-600' : 'bg-yellow-100 text-yellow-600'
                                            }`}>{p.status?.toUpperCase()}</span>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-1 text-sm text-gray-700 mb-3">
                                        <span>📅 {missingDate}</span>
                                        <span>📍 {p.missing_place || 'N/A'}</span>
                                        <span>📞 <strong>{p.contact_number || 'N/A'}</strong></span>
                                        {p.reporter_email && <span className="col-span-2">✉️ {p.reporter_email}</span>}
                                    </div>
                                    <div className="flex items-center gap-4 flex-wrap">
                                        <div className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-lg border-2 bg-white ${s.border} ${s.text}`}>
                                            🏆 ₹{Number(p.reward_amount).toLocaleString('en-IN')}
                                        </div>
                                        {p.reward_status === 'allocated' ? (
                                            <div className="text-sm text-green-700 bg-white border border-green-200 px-3 py-2 rounded-xl">
                                                ✅ <strong>{p.reward_finder_name}</strong>
                                                {p.reward_finder_phone && <span className="ml-2">📞 {p.reward_finder_phone}</span>}
                                            </div>
                                        ) : (
                                            <button onClick={() => openModal(p)}
                                                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-semibold text-sm hover:bg-indigo-700 transition shadow">
                                                🏅 Allocate Reward
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Allocation Modal */}
            {modal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 border border-indigo-100 max-h-[90vh] overflow-y-auto">
                        <h3 className="text-lg font-bold text-gray-800 mb-1">🏅 Allocate Reward</h3>
                        <p className="text-sm text-gray-500 mb-5">
                            Allocating <strong className="text-amber-600">₹{Number(modal.reward_amount).toLocaleString('en-IN')}</strong> from
                            the family of <strong>{modal.name}</strong>.
                        </p>

                        <p className="text-sm font-bold text-gray-700 mb-2">
                            👁️ People who reported sightings
                            <span className="text-xs font-normal text-gray-400 ml-2">(click to select)</span>
                        </p>

                        {sightingsLoading ? (
                            <div className="flex items-center gap-2 text-indigo-600 text-sm py-3 bg-indigo-50 rounded-xl px-4 mb-4">
                                <span className="animate-spin">⏳</span> Fetching sighting reporters…
                            </div>
                        ) : sightings.length === 0 ? (
                            <div className="bg-gray-50 border border-dashed border-gray-300 rounded-xl p-3 text-sm text-gray-500 mb-4">
                                No sightings yet. Fill in finder details manually below.
                            </div>
                        ) : (
                            <div className="space-y-2 mb-4 max-h-48 overflow-y-auto">
                                {sightings.map((s, i) => {
                                    const sel = form.finder_name === s.lastseen_person_name &&
                                        form.finder_phone === s.lastseen_person_contact;
                                    return (
                                        <button key={i} onClick={() => pickSighter(s)} type="button"
                                            className={`w-full text-left p-3 rounded-xl border-2 transition ${sel ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 bg-white hover:border-indigo-300'}`}>
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <p className="font-bold text-gray-800 text-sm">
                                                        {sel && <span className="text-indigo-600 mr-1">✓</span>}
                                                        {s.lastseen_person_name || 'Anonymous'}
                                                    </p>
                                                    {s.lastseen_person_contact && <p className="text-xs text-gray-500 mt-0.5">📞 {s.lastseen_person_contact}</p>}
                                                    {s.location && <p className="text-xs text-gray-400 mt-0.5">📍 {s.location}</p>}
                                                </div>
                                                <div className="text-right ml-2">
                                                    <p className="text-[10px] text-gray-400">{s.timestamp ? new Date(s.timestamp).toLocaleDateString('en-IN') : ''}</p>
                                                    {i === 0 && <span className="text-[10px] bg-indigo-100 text-indigo-600 px-1.5 py-0.5 rounded font-semibold">Latest</span>}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <hr className="border-gray-100 mb-4" />
                        <p className="text-xs text-gray-400 mb-3">✏️ Review and edit if needed:</p>

                        <div className="space-y-3">
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1">👤 Finder's Full Name <span className="text-red-500">*</span></label>
                                <input value={form.finder_name}
                                    onChange={e => setForm(f => ({ ...f, finder_name: e.target.value }))}
                                    placeholder="Auto-filled from sighting report"
                                    className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1">📞 Finder's Phone</label>
                                <input value={form.finder_phone}
                                    onChange={e => setForm(f => ({ ...f, finder_phone: e.target.value }))}
                                    placeholder="Auto-filled from sighting report"
                                    className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400" />
                            </div>
                        </div>

                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-700 mt-4">
                            ⚠️ This action is <strong>irreversible</strong>. Verify the finder's identity before proceeding.
                        </div>

                        {msg.text && (
                            <div className={`mt-3 p-3 rounded-xl text-sm font-semibold ${msg.ok ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-600 border border-red-200'}`}>
                                {msg.text}
                            </div>
                        )}

                        <div className="flex gap-3 mt-5">
                            <button onClick={() => setModal(null)} disabled={saving}
                                className="flex-1 py-2.5 rounded-xl border border-gray-300 text-gray-600 font-semibold hover:bg-gray-50 transition">
                                Cancel
                            </button>
                            <button onClick={allocate} disabled={saving || !form.finder_name.trim()}
                                className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition disabled:opacity-50">
                                {saving ? '⏳ Saving…' : '🏅 Confirm Allocation'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}


/* ─── Main Admin Panel ─────────────────────────────────────────────────── */
const TABS = [
    { id: 'analytics', icon: '📊', label: 'Analytics' },
    { id: 'add', icon: '➕', label: 'Add Suspect' },
    { id: 'manage', icon: '👮', label: 'Manage Suspects' },
    { id: 'complaints', icon: '📋', label: 'Complaints' },
    { id: 'rewards', icon: '🏆', label: 'Rewards' },
];

const AdminPanel = () => {
    const { user } = useStore();
    const navigate = useNavigate();
    const [tab, setTab] = useState('analytics');
    const token = localStorage.getItem('tracex_token') || '';

    useEffect(() => {
        if (!user || user.role !== 'admin') navigate('/login');
    }, [user]);

    if (!user || user.role !== 'admin') return null;

    return (
        <div className="h-screen flex flex-col bg-gray-50 overflow-hidden">
            <div className="bg-[#1F1F2E] text-white px-6 py-3 flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-3">
                    <span className="text-xl">👮</span>
                    <div>
                        <h1 className="font-bold text-base leading-tight">TraceX Admin Panel</h1>
                        <p className="text-[10px] text-gray-400">Logged in as: {user.name} · Government Authority</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <span className="text-xs bg-green-500 text-white px-2 py-0.5 rounded-full">● LIVE</span>
                    <button onClick={() => navigate('/')} className="text-xs text-gray-400 hover:text-white transition">← Back to Site</button>
                </div>
            </div>

            <div className="flex gap-2 px-5 py-2 bg-white border-b border-gray-100 flex-shrink-0">
                {TABS.map(t => (
                    <button key={t.id} onClick={() => setTab(t.id)}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-sm transition ${tab === t.id ? 'bg-indigo-600 text-white shadow' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                        {t.icon} {t.label}
                    </button>
                ))}
            </div>

            <div className={`flex-1 min-h-0 ${tab === 'analytics' ? 'p-4' : 'overflow-y-auto p-5'}`}>
                {tab === 'analytics' && <div className="h-full"><AnalyticsDashboard token={token} /></div>}
                {tab === 'add' && (
                    <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow p-6 border border-gray-100">
                        <AddSuspect token={token} onAdded={() => setTab('manage')} />
                    </div>
                )}
                {tab === 'manage' && (
                    <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow p-6 border border-gray-100">
                        <ManageSuspects token={token} />
                    </div>
                )}
                {tab === 'complaints' && (
                    <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow p-6 border border-gray-100">
                        <ViewComplaints token={token} />
                    </div>
                )}
                {tab === 'rewards' && (
                    <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow p-6 border border-gray-100">
                        <RewardManagement token={token} />
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminPanel;
