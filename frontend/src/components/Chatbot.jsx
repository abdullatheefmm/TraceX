import { useState, useRef, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';

const API_BASE_URL = 'http://localhost:5000/api';

const LANGS = {
    en: { label: 'English', flag: '🇬🇧', placeholder: 'Type your question…', thinking: 'Thinking…' },
    ta: { label: 'தமிழ்', flag: '🇮🇳', placeholder: 'உங்கள் கேள்வியை தட்டச்சு செய்யவும்…', thinking: 'யோசிக்கிறேன்…' },
    hi: { label: 'हिंदी', flag: '🇮🇳', placeholder: 'अपना प्रश्न टाइप करें…', thinking: 'सोच रहा हूँ…' },
};

const GREETINGS = {
    en: "👋 Hi! I'm TraceX AI Assistant — powered by Google Gemini.\n\nI can help you with anything about TraceX — reporting missing persons, searching suspects, filing complaints, emergency numbers, and more.\n\nWhat would you like to know? You can also ask me in **Tamil** or **Hindi**!",
    ta: "👋 வணக்கம்! நான் TraceX AI உதவியாளர் — Google Gemini மூலம் இயங்குகிறேன்.\n\nTraceX பற்றிய எந்த கேள்வியும் கேளுங்கள் — காணாமல் போனவரை புகாரளிப்பது, சந்தேகத்தினரை தேடுவது, புகார் அளிப்பது, அவசர எண்கள் மற்றும் பலவற்றை பற்றி கேளுங்கள்!",
    hi: "👋 नमस्ते! मैं TraceX AI सहायक हूँ — Google Gemini द्वारा संचालित।\n\nTraceX के बारे में कुछ भी पूछें — लापता व्यक्ति की रिपोर्ट, संदिग्ध खोज, शिकायत दर्ज करना, आपातकालीन नंबर और बहुत कुछ।\n\nआप क्या जानना चाहते हैं?",
};

const QUICK_CHIPS = {
    en: ['📝 Report Missing', '🔍 Search Person', '👮 Suspect Portal', '📋 File Complaint', '🆘 Emergency Numbers', '🗺️ View Map', '🔐 Login Help'],
    ta: ['📝 காணாமல் புகாரளி', '🔍 நபரை தேடு', '👮 சந்தேகத்தினர்', '📋 புகார் அளி', '🆘 அவசர எண்கள்', '🗺️ வரைபடம்'],
    hi: ['📝 रिपोर्ट करें', '🔍 खोजें', '👮 संदिग्ध पोर्टल', '📋 शिकायत', '🆘 आपातकाल', '🗺️ मानचित्र'],
};

/* ── Markdown renderer: bold, newlines ── */
function MsgText({ text }) {
    return (
        <div className="space-y-1 leading-relaxed">
            {text.split('\n').map((line, i) => {
                const parts = line.split(/\*\*(.*?)\*\*/g);
                return (
                    <p key={i} className={line === '' ? 'h-1' : ''}>
                        {parts.map((part, j) =>
                            j % 2 === 1 ? <strong key={j}>{part}</strong> : part
                        )}
                    </p>
                );
            })}
        </div>
    );
}

export default function Chatbot() {
    const location = useLocation();
    const [open, setOpen] = useState(false);
    const [lang, setLang] = useState('en');
    const [input, setInput] = useState('');
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [unread, setUnread] = useState(0);
    const [showLang, setShowLang] = useState(false);
    const [error, setError] = useState('');
    const bottomRef = useRef(null);
    const inputRef = useRef(null);

    // Store condition — do NOT return early before hooks (Rules of Hooks)
    const isAdminPage = location.pathname === '/admin';

    /* ── Scroll to bottom ── */
    useEffect(() => {
        if (isAdminPage) return;
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, loading, isAdminPage]);

    /* ── Show greeting on first open ── */
    useEffect(() => {
        if (isAdminPage) return;
        if (open && messages.length === 0) {
            setMessages([{ from: 'bot', text: GREETINGS[lang] }]);
        }
    }, [open, isAdminPage]);

    /* ── Unread count ── */
    useEffect(() => {
        if (isAdminPage) return;
        if (!open && messages.length > 0 && messages[messages.length - 1].from === 'bot') {
            setUnread(u => u + 1);
        }
    }, [messages, isAdminPage]);

    /* ── Call Gemini backend ── */
    const send = useCallback(async (text) => {
        const msg = (text || input).trim();
        if (!msg || loading) return;
        setInput('');
        setError('');

        const updatedHistory = [...messages, { from: 'user', text: msg }];
        setMessages(updatedHistory);
        setLoading(true);

        try {
            const res = await fetch(`${API_BASE_URL}/chatbot`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: msg,
                    language: lang,
                    history: updatedHistory,
                }),
            });
            const data = await res.json();
            if (data.success) {
                setMessages(prev => [...prev, { from: 'bot', text: data.reply }]);
            } else {
                setError(data.message || 'Something went wrong.');
            }
        } catch {
            setError('Network error. Is the Flask server running?');
        } finally {
            setLoading(false);
        }
    }, [input, messages, loading, lang]);

    /* ── Language switch ── */
    const switchLang = (l) => {
        setLang(l);
        setShowLang(false);
        setMessages([{ from: 'bot', text: GREETINGS[l] }]);
        setError('');
    };

    const openChat = () => { setOpen(true); setUnread(0); setTimeout(() => inputRef.current?.focus(), 300); };
    const langMeta = LANGS[lang];

    // Safe to return null here — all hooks already ran above
    if (isAdminPage) return null;

    return (
        <>
            {/* ── Floating bubble ── */}
            {!open && (
                <button onClick={openChat}
                    className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-2xl
                     bg-gradient-to-br from-[#6366F1] to-[#A294F9] flex items-center
                     justify-center text-2xl hover:scale-110 active:scale-95 transition-transform"
                    title="TraceX AI Assistant">
                    🤖
                    {unread > 0 && (
                        <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs
                             w-5 h-5 rounded-full flex items-center justify-center font-bold animate-bounce">
                            {unread}
                        </span>
                    )}
                </button>
            )}

            {/* ── Chat window ── */}
            {open && (
                <div className="fixed bottom-5 right-5 z-50 w-[380px] max-w-[95vw] flex flex-col
                        rounded-2xl shadow-2xl overflow-hidden border border-indigo-100 bg-white"
                    style={{ height: '560px' }}>

                    {/* Header */}
                    <div className="flex items-center justify-between px-4 py-3 flex-shrink-0
                          bg-gradient-to-r from-[#6366F1] to-[#A294F9]">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-lg">🤖</div>
                            <div>
                                <p className="text-white font-bold text-sm leading-tight">TraceX AI Assistant</p>
                                <div className="flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
                                    <p className="text-indigo-200 text-[10px]">Powered by Google Gemini · Multilingual</p>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                            {/* Language switcher */}
                            <div className="relative">
                                <button onClick={() => setShowLang(s => !s)}
                                    className="flex items-center gap-1 bg-white/20 hover:bg-white/30 px-2 py-1
                             rounded-lg text-white text-xs font-semibold transition">
                                    {langMeta.flag} {langMeta.label} ▾
                                </button>
                                {showLang && (
                                    <div className="absolute right-0 top-9 bg-white rounded-xl shadow-xl overflow-hidden z-20 min-w-[130px] border border-gray-100">
                                        {Object.entries(LANGS).map(([code, { label, flag }]) => (
                                            <button key={code} onClick={() => switchLang(code)}
                                                className={`w-full flex items-center gap-2 px-3 py-2.5 text-sm hover:bg-indigo-50
                                    ${lang === code ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-gray-700'}`}>
                                                {flag} {label}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <button onClick={() => setOpen(false)}
                                className="text-white/70 hover:text-white text-lg transition px-1">✕</button>
                        </div>
                    </div>

                    {/* Messages area */}
                    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-gray-50">
                        {messages.map((m, i) => (
                            <div key={i} className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'} items-end gap-2`}>
                                {m.from === 'bot' && (
                                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#6366F1] to-[#A294F9]
                                  flex items-center justify-center text-xs flex-shrink-0 mb-0.5">🤖</div>
                                )}
                                <div className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm shadow-sm
                  ${m.from === 'user'
                                        ? 'bg-gradient-to-br from-indigo-500 to-indigo-600 text-white rounded-br-sm'
                                        : 'bg-white text-gray-800 rounded-bl-sm border border-gray-100'}`}>
                                    <MsgText text={m.text} />
                                </div>
                            </div>
                        ))}

                        {/* Typing indicator */}
                        {loading && (
                            <div className="flex items-end gap-2">
                                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#6366F1] to-[#A294F9]
                                flex items-center justify-center text-xs flex-shrink-0">🤖</div>
                                <div className="bg-white border border-gray-100 px-4 py-3 rounded-2xl rounded-bl-sm shadow-sm">
                                    <div className="flex gap-1.5 items-center">
                                        <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                        <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '160ms' }} />
                                        <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '320ms' }} />
                                        <span className="text-xs text-gray-400 ml-1">{langMeta.thinking}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Error */}
                        {error && (
                            <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-600 text-center">
                                ⚠️ {error}
                            </div>
                        )}

                        <div ref={bottomRef} />
                    </div>

                    {/* Quick chips */}
                    <div className="flex gap-1.5 px-3 py-2 overflow-x-auto flex-shrink-0 bg-gray-50 border-t border-gray-100
                          scrollbar-none" style={{ scrollbarWidth: 'none' }}>
                        {QUICK_CHIPS[lang].map((q, i) => (
                            <button key={i} onClick={() => send(q)} disabled={loading}
                                className="flex-shrink-0 text-xs px-2.5 py-1.5 rounded-full border border-indigo-200
                           bg-white text-indigo-700 hover:bg-indigo-50 transition font-medium whitespace-nowrap
                           disabled:opacity-40">
                                {q}
                            </button>
                        ))}
                    </div>

                    {/* Input bar */}
                    <div className="flex items-center gap-2 px-3 py-2.5 bg-white border-t border-gray-200 flex-shrink-0">
                        <input
                            ref={inputRef}
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
                            placeholder={langMeta.placeholder}
                            disabled={loading}
                            className="flex-1 text-sm outline-none text-gray-700 placeholder-gray-400 bg-gray-50
                         border border-gray-200 rounded-xl px-3 py-2.5 disabled:opacity-60"
                        />
                        <button onClick={() => send()} disabled={!input.trim() || loading}
                            className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-[#A294F9] text-white
                         flex items-center justify-center hover:opacity-90 disabled:opacity-40 transition flex-shrink-0 text-lg">
                            {loading ? '⏳' : '➤'}
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}
