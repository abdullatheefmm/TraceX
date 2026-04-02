import { useState, useEffect } from 'react';
import { API_BASE_URL } from '../config/api';
import {
    AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';

/* ─── helpers ────────────────────────────────────────────────────────────── */
const fmt = (n) => (n ?? 0).toLocaleString();
const timeAgo = (iso) => {
    if (!iso) return '';
    const s = Math.floor((Date.now() - new Date(iso)) / 1000);
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
};
const STATUS_CLS = {
    missing: 'bg-red-100 text-red-700', sighted: 'bg-amber-100 text-amber-700',
    found: 'bg-emerald-100 text-emerald-700', active: 'bg-red-100 text-red-700',
    history: 'bg-amber-100 text-amber-700', filed: 'bg-indigo-100 text-indigo-700',
    reviewed: 'bg-amber-100 text-amber-700', resolved: 'bg-emerald-100 text-emerald-700',
    rejected: 'bg-red-100 text-red-700',
};
const TooltipBox = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="bg-white border border-gray-100 rounded-xl shadow-lg p-2.5 text-xs">
            <p className="font-bold text-gray-500 mb-1">{label}</p>
            {payload.map(p => (
                <div key={p.name} className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
                    <span className="text-gray-600">{p.name}:</span>
                    <span className="font-bold">{p.value}</span>
                </div>
            ))}
        </div>
    );
};
const PieLbl = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
    if (percent < 0.06) return null;
    const R = Math.PI / 180;
    const r = innerRadius + (outerRadius - innerRadius) * 0.55;
    return (
        <text x={cx + r * Math.cos(-midAngle * R)} y={cy + r * Math.sin(-midAngle * R)}
            fill="white" textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight="700">
            {`${(percent * 100).toFixed(0)}%`}
        </text>
    );
};

/* ─── KPI Card ───────────────────────────────────────────────────────────── */
const KPI = ({ icon, label, value, sub, gradient, badge }) => (
    <div className={`relative overflow-hidden rounded-xl p-3 text-white shadow ${gradient} flex flex-col justify-between`}>
        <div className="absolute right-2 top-1 text-white/10 text-5xl font-black select-none">{icon}</div>
        <div>
            {badge && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/25 font-bold">{badge}</span>}
            <p className="text-2xl font-extrabold mt-1 leading-none">{fmt(value)}</p>
            <p className="text-xs font-semibold opacity-90 mt-0.5">{label}</p>
            {sub && <p className="text-[10px] opacity-60">{sub}</p>}
        </div>
    </div>
);

/* ─── Feed Row ───────────────────────────────────────────────────────────── */
const FeedRow = ({ icon, title, meta, status, time }) => (
    <div className="flex items-center gap-2 py-1.5 border-b border-gray-50 last:border-0">
        <span className="text-sm flex-shrink-0">{icon}</span>
        <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-gray-800 truncate">{title}</p>
            {meta && <p className="text-[10px] text-gray-400 truncate">{meta}</p>}
        </div>
        <div className="flex flex-col items-end flex-shrink-0 gap-0.5">
            {status && <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${STATUS_CLS[status] || 'bg-gray-100 text-gray-600'}`}>{status}</span>}
            <span className="text-[9px] text-gray-400">{timeAgo(time)}</span>
        </div>
    </div>
);

/* ─── Section Card ───────────────────────────────────────────────────────── */
const Card = ({ title, children, className = '', action }) => (
    <div className={`bg-white rounded-xl border border-gray-100 shadow-sm flex flex-col overflow-hidden ${className}`}>
        <div className="flex items-center justify-between px-3 pt-3 pb-1 flex-shrink-0">
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wide">{title}</h3>
            {action}
        </div>
        <div className="flex-1 min-h-0 px-3 pb-3">{children}</div>
    </div>
);

/* ═══════════════════════════════════════════════════════════════════════════ */
const AnalyticsDashboard = ({ token }) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [feedTab, setFeedTab] = useState('missing');
    const [trendKey, setTrendKey] = useState('all');

    const load = () => {
        setLoading(true);
        fetch(`${API_BASE_URL}/admin/analytics`, { headers: { Authorization: `Bearer ${token}` } })
            .then(r => r.json())
            .then(d => { if (d.success) setData(d); else setError(d.message); })
            .catch(() => setError('Network error'))
            .finally(() => setLoading(false));
    };
    useEffect(() => { load(); }, []);

    if (loading) return (
        <div className="flex items-center justify-center h-full">
            <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-gray-400 text-sm">Loading analytics…</p>
            </div>
        </div>
    );
    if (error) return (
        <div className="flex items-center justify-center h-full flex-col gap-3">
            <div className="text-4xl">⚠️</div>
            <p className="text-red-500 text-sm font-medium">{error}</p>
            <button onClick={load} className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold">Retry</button>
        </div>
    );

    const { stats, trend = [], charts, recent } = data;
    const trend14 = trend.slice(-14);
    const PIE_C = ['#6366F1', '#F59E0B', '#10B981', '#EF4444'];
    const PIE_M = ['#EF4444', '#F59E0B', '#10B981'];

    return (
        /*
          Full-screen grid: no outer scroll.
          Grid rows: header(auto) + kpis(auto) + [charts row fills remaining]
        */
        <div className="flex flex-col gap-3 h-full" style={{ minHeight: 0 }}>

            {/* ── Header row ─────────────────────────────────────────────── */}
            <div className="flex items-center justify-between flex-shrink-0">
                <div>
                    <h2 className="text-base font-extrabold text-gray-900">📊 Analytics Dashboard</h2>
                    <p className="text-[10px] text-gray-400 mt-0.5">Live data · TraceX database</p>
                </div>
                <button onClick={load}
                    className="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-lg hover:bg-indigo-700 transition flex items-center gap-1">
                    🔄 Refresh
                </button>
            </div>

            {/* ── KPI row ────────────────────────────────────────────────── */}
            <div className="grid grid-cols-4 gap-3 flex-shrink-0">
                <KPI icon="🔍" label="Missing Persons" value={stats.missing.total}
                    sub={`+${stats.missing.new_7d} this week`}
                    badge={stats.missing.new_7d > 0 ? `+${stats.missing.new_7d} new` : null}
                    gradient="bg-gradient-to-br from-rose-500 to-red-600" />
                <KPI icon="🕵️" label="Active Suspects" value={stats.suspects.active}
                    sub={`${stats.suspects.history} in history`}
                    gradient="bg-gradient-to-br from-orange-500 to-amber-500" />
                <KPI icon="📋" label="Complaints" value={stats.complaints.total}
                    sub={`${stats.complaints.filed} pending`}
                    badge={stats.complaints.filed > 0 ? `${stats.complaints.filed} pending` : null}
                    gradient="bg-gradient-to-br from-indigo-500 to-violet-600" />
                <KPI icon="👥" label="Registered Users" value={stats.users.total}
                    sub={`+${stats.users.new_7d} this week`}
                    gradient="bg-gradient-to-br from-teal-500 to-emerald-500" />
            </div>

            {/* ── Main content row — fills remaining height ──────────────── */}
            <div className="grid grid-cols-12 gap-3 flex-1 min-h-0">

                {/* Left column: Trend + Bar chart stacked */}
                <div className="col-span-7 flex flex-col gap-3 min-h-0">

                    {/* Area Trend */}
                    <Card title="📈 Activity Trend — last 14 days" className="flex-1"
                        action={
                            <div className="flex gap-1">
                                {['all', 'missing', 'complaints', 'suspects', 'users'].map(k => (
                                    <button key={k} onClick={() => setTrendKey(k)}
                                        className={`text-[9px] px-1.5 py-0.5 rounded font-semibold transition ${trendKey === k ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                                        {k.charAt(0).toUpperCase() + k.slice(1)}
                                    </button>
                                ))}
                            </div>
                        }>
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={trend14} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                                <defs>
                                    {[['missing', '#EF4444'], ['complaints', '#6366F1'], ['suspects', '#F59E0B'], ['users', '#10B981']].map(([k, c]) => (
                                        <linearGradient key={k} id={`g-${k}`} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="10%" stopColor={c} stopOpacity={0.3} />
                                            <stop offset="95%" stopColor={c} stopOpacity={0} />
                                        </linearGradient>
                                    ))}
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" />
                                <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                                <YAxis tick={{ fontSize: 9, fill: '#9ca3af' }} tickLine={false} axisLine={false} allowDecimals={false} />
                                <Tooltip content={<TooltipBox />} />
                                <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '4px' }} />
                                {(trendKey === 'all' || trendKey === 'missing') && <Area type="monotone" dataKey="missing" name="Missing" stroke="#EF4444" strokeWidth={1.5} fill="url(#g-missing)" dot={false} />}
                                {(trendKey === 'all' || trendKey === 'complaints') && <Area type="monotone" dataKey="complaints" name="Complaints" stroke="#6366F1" strokeWidth={1.5} fill="url(#g-complaints)" dot={false} />}
                                {(trendKey === 'all' || trendKey === 'suspects') && <Area type="monotone" dataKey="suspects" name="Suspects" stroke="#F59E0B" strokeWidth={1.5} fill="url(#g-suspects)" dot={false} />}
                                {(trendKey === 'all' || trendKey === 'users') && <Area type="monotone" dataKey="users" name="Users" stroke="#10B981" strokeWidth={1.5} fill="url(#g-users)" dot={false} />}
                            </AreaChart>
                        </ResponsiveContainer>
                    </Card>

                    {/* Bar chart */}
                    <Card title="📊 Daily Incidents" className="flex-shrink-0" >
                        <div style={{ height: '110px' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={trend14} barSize={5} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f5f5f5" vertical={false} />
                                    <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                                    <YAxis tick={{ fontSize: 9, fill: '#9ca3af' }} tickLine={false} axisLine={false} allowDecimals={false} />
                                    <Tooltip content={<TooltipBox />} />
                                    <Legend wrapperStyle={{ fontSize: '10px' }} />
                                    <Bar dataKey="missing" name="Missing" fill="#EF4444" radius={[3, 3, 0, 0]} />
                                    <Bar dataKey="complaints" name="Complaints" fill="#6366F1" radius={[3, 3, 0, 0]} />
                                    <Bar dataKey="suspects" name="Suspects" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </Card>
                </div>

                {/* Right column: 2 pie charts + quick stats + feed */}
                <div className="col-span-5 flex flex-col gap-3 min-h-0">

                    {/* Two pies side by side */}
                    <div className="grid grid-cols-2 gap-3 flex-shrink-0">
                        <Card title="📋 Complaints">
                            <div style={{ height: '120px' }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={charts?.complaint_pie || []} cx="50%" cy="50%" innerRadius={28} outerRadius={50}
                                            dataKey="value" labelLine={false} label={<PieLbl />}>
                                            {(charts?.complaint_pie || []).map((_, i) => <Cell key={i} fill={PIE_C[i % PIE_C.length]} />)}
                                        </Pie>
                                        <Tooltip formatter={(v, n) => [v, n]} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="flex flex-wrap gap-1 justify-center mt-1">
                                {[['Filed', '#6366F1'], ['Reviewed', '#F59E0B'], ['Resolved', '#10B981'], ['Rejected', '#EF4444']].map(([l, c]) => (
                                    <span key={l} className="text-[9px] flex items-center gap-0.5">
                                        <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: c }} />
                                        {l}
                                    </span>
                                ))}
                            </div>
                        </Card>
                        <Card title="🔍 Missing">
                            <div style={{ height: '120px' }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={charts?.missing_pie || []} cx="50%" cy="50%" innerRadius={28} outerRadius={50}
                                            dataKey="value" labelLine={false} label={<PieLbl />}>
                                            {(charts?.missing_pie || []).map((_, i) => <Cell key={i} fill={PIE_M[i % PIE_M.length]} />)}
                                        </Pie>
                                        <Tooltip formatter={(v, n) => [v, n]} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="flex flex-wrap gap-1 justify-center mt-1">
                                {[['Missing', '#EF4444'], ['Sighted', '#F59E0B'], ['Found', '#10B981']].map(([l, c]) => (
                                    <span key={l} className="text-[9px] flex items-center gap-0.5">
                                        <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: c }} />
                                        {l}
                                    </span>
                                ))}
                            </div>
                        </Card>
                    </div>

                    {/* Quick numbers */}
                    <div className="grid grid-cols-2 gap-2 flex-shrink-0">
                        {[
                            { l: 'Cases Found', v: stats.missing.found, c: 'text-emerald-600', bg: 'bg-emerald-50' },
                            { l: 'Suspects Released', v: stats.suspects.history, c: 'text-amber-600', bg: 'bg-amber-50' },
                            { l: 'Complaints Resolved', v: stats.complaints.resolved, c: 'text-indigo-600', bg: 'bg-indigo-50' },
                            { l: 'Total Admins', v: stats.users.admins, c: 'text-purple-600', bg: 'bg-purple-50' },
                        ].map(s => (
                            <div key={s.l} className={`${s.bg} rounded-xl px-3 py-2`}>
                                <p className={`text-xl font-extrabold ${s.c}`}>{fmt(s.v)}</p>
                                <p className="text-[10px] text-gray-500 font-medium">{s.l}</p>
                            </div>
                        ))}
                    </div>

                    {/* Recent Activity Feed — fills remaining space */}
                    <Card title="🕐 Recent Activity" className="flex-1 min-h-0"
                        action={
                            <div className="flex gap-1">
                                {[['missing', '🔍'], ['complaints', '📋'], ['suspects', '🕵️']].map(([k, ic]) => (
                                    <button key={k} onClick={() => setFeedTab(k)}
                                        className={`text-[9px] px-1.5 py-0.5 rounded font-semibold transition ${feedTab === k ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                                        {ic}
                                    </button>
                                ))}
                            </div>
                        }>
                        <div className="overflow-y-auto h-full" style={{ maxHeight: '180px' }}>
                            {feedTab === 'missing' && recent.missing.map(p => <FeedRow key={p.id} icon="🔍" title={p.name} meta={p.place} status={p.status} time={p.date} />)}
                            {feedTab === 'complaints' && recent.complaints.map(c => <FeedRow key={c.id} icon="📋" title={`${c.ref}—${c.name}`} meta={c.location} status={c.status} time={c.date} />)}
                            {feedTab === 'suspects' && recent.suspects.map(s => <FeedRow key={s.id} icon="🕵️" title={s.name} meta={s.crime_type} status={s.status} time={s.date} />)}
                            {((feedTab === 'missing' && !recent.missing.length) || (feedTab === 'complaints' && !recent.complaints.length) || (feedTab === 'suspects' && !recent.suspects.length)) && (
                                <div className="text-center py-6 text-gray-400 text-xs">No records yet.</div>
                            )}
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
};

export default AnalyticsDashboard;
