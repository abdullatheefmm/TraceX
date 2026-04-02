import React, { useEffect, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";
import { ChevronDown, ChevronUp, Clock, MapPin, User, Phone, Mail } from "lucide-react";
import PosterButton from "./PosterButton";
import { QRCodeSVG } from 'qrcode.react';
import { useNavigate } from 'react-router-dom';

const MissingPerson = () => {
  const [missingPersons, setMissingPersons] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    const fetchMissingPersons = async () => {
      try {
        const response = await axios.get(`${API_BASE_URL}/missing`);
        setMissingPersons(response.data.missing);
      } catch (err) {
        console.error("Error fetching missing persons:", err.message);
      }
    };
    fetchMissingPersons();
  }, []);

  // ── Filter logic ──────────────────────────────────────────────────
  const filtered = missingPersons.filter(p => {
    const q = search.toLowerCase();
    const matchSearch = !q ||
      p.name?.toLowerCase().includes(q) ||
      p.missing_place?.toLowerCase().includes(q) ||
      p.characteristics?.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const STATUS_TABS = [
    { id: 'all', label: '🔍 All', color: 'bg-gray-700 text-white' },
    { id: 'missing', label: '🔴 Missing', color: 'bg-red-500 text-white' },
    { id: 'sighted', label: '🟡 Sighted', color: 'bg-yellow-500 text-white' },
    { id: 'found', label: '🟢 Found', color: 'bg-green-500 text-white' },
  ];

  return (
    <div>
      {/* ── Search & Filter Bar ── */}
      <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-md border-b border-gray-100 px-4 py-3 mb-6 shadow-sm rounded-xl">
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          {/* Search */}
          <div className="relative flex-1 w-full">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">🔍</span>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, place, characteristics…"
              className="w-full pl-8 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#A294F9] bg-white"
            />
            {search && (
              <button onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-lg leading-none">✕</button>
            )}
          </div>
          {/* Status filter pills */}
          <div className="flex gap-1.5 flex-shrink-0">
            {STATUS_TABS.map(t => (
              <button key={t.id} onClick={() => setStatusFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${statusFilter === t.id ? t.color + ' shadow' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        {/* Result count */}
        <p className="text-xs text-gray-400 mt-2 ml-1">
          Showing <strong className="text-gray-600">{filtered.length}</strong> of {missingPersons.length} cases
          {search && <span className="ml-1">· matching "<em>{search}</em>"</span>}
        </p>
      </div>

      {/* ── Cards ── */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <div className="text-5xl mb-3">🔍</div>
          <p className="font-semibold">No cases match your search.</p>
          <button onClick={() => { setSearch(''); setStatusFilter('all'); }}
            className="mt-3 text-sm text-indigo-600 underline">Clear filters</button>
        </div>
      ) : (
        <div className="space-y-6">
          {filtered.map((person) => (
            <PersonCard key={person.missingid} person={person} />
          ))}
        </div>
      )}
    </div>
  );
};


const PersonCard = ({ person }) => {
  const [showHistory, setShowHistory] = useState(false);
  const [sightings, setSightings] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [copied, setCopied] = useState(false);

  // ── Report Sighting state ──────────────────────────────────────────
  const [showSightingForm, setShowSightingForm] = useState(false);
  const [sightingForm, setSightingForm] = useState({
    location: '', latitude: '', longitude: '',
    lastseen_person_name: '', lastseen_person_contact: '', details: '',
  });
  const [sightingLoading, setSightingLoading] = useState(false);
  const [sightingMsg, setSightingMsg] = useState({ text: '', ok: true });

  const navigate = useNavigate();

  const profileUrl = `${window.location.origin}/missing/${person.missingid}`;

  const copyLink = () => {
    navigator.clipboard.writeText(profileUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const fetchSightings = async () => {
    if (sightings.length > 0) {
      setShowHistory(!showHistory);
      return;
    }

    setLoadingHistory(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/sightings/${person.missingid}`);
      setSightings(response.data.sightings || []);
      setShowHistory(true);
    } catch (err) {
      console.error("Error fetching sightings:", err.message);
    } finally {
      setLoadingHistory(false);
    }
  };

  // ── Get user's GPS location for sighting ──────────────────────────
  const getLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos => {
      setSightingForm(f => ({
        ...f,
        latitude: pos.coords.latitude.toString(),
        longitude: pos.coords.longitude.toString(),
      }));
    });
  };

  // ── Submit sighting report ─────────────────────────────────────────
  const submitSighting = async (e) => {
    e.preventDefault();
    setSightingLoading(true);
    setSightingMsg({ text: '', ok: true });
    try {
      const payload = {
        missing_id: person.missingid,
        location: sightingForm.location,
        latitude: parseFloat(sightingForm.latitude) || 0,
        longitude: parseFloat(sightingForm.longitude) || 0,
        lastseen_person_name: sightingForm.lastseen_person_name,
        lastseen_person_contact: sightingForm.lastseen_person_contact,
        details: sightingForm.details,
      };
      const token = localStorage.getItem('tracex_token') || localStorage.getItem('token') || '';
      const res = await axios.post(`${API_BASE_URL}/report_sighting`, payload, {
        headers: { 'Content-Type': 'application/json', 'x-access-token': token }
      });
      if (res.data.success) {
        setSightingMsg({ text: '✅ Sighting reported! Opening WhatsApp to notify the reporter…', ok: true });
        setSightingForm({ location: '', latitude: '', longitude: '', lastseen_person_name: '', lastseen_person_contact: '', details: '' });
        // Open WhatsApp to notify reporter (opens in new tab)
        const phone = person.contact_number ? person.contact_number.replace(/\D/g, '') : '';
        if (phone) {
          const wa_msg = encodeURIComponent(
            `🚨 TraceX Alert — Sighting Reported!\n\nHello, someone has reported seeing ${person.name}.\n📍 Location: ${sightingForm.location}\n👤 Reported by: ${sightingForm.lastseen_person_name}\n📞 Their contact: ${sightingForm.lastseen_person_contact}\n\nPlease login to TraceX for full details.`
          );
          const cleaned = phone.startsWith('91') ? phone : '91' + phone;
          setTimeout(() => window.open(`https://wa.me/${cleaned}?text=${wa_msg}`, '_blank'), 300);
        }
        // Refresh sightings list
        setTimeout(async () => {
          const r = await axios.get(`${API_BASE_URL}/sightings/${person.missingid}`);
          setSightings(r.data.sightings || []);
          setShowHistory(true);
          setShowSightingForm(false);
          setSightingMsg({ text: '', ok: true });
        }, 2000);
      } else {
        setSightingMsg({ text: res.data.message || 'Failed to submit.', ok: false });
      }
    } catch (err) {
      const serverMsg = err.response?.data?.errors?.join(', ') || err.response?.data?.message || 'Network error.';
      setSightingMsg({ text: serverMsg, ok: false });
    } finally {
      setSightingLoading(false);
    }
  };


  return (
    <div className="border-2 border-gray-300 p-6 rounded-lg shadow-lg w-100% mx-auto bg-gradient-to-b from-[#CDC1FF]">
      <h2 className="text-xl font-bold text-center mb-4 text-[#A294F9]">
        Missing Person Details
      </h2>

      <div className="flex gap-6 items-center rounded-xl shadow-sm bg-gray-50 p-4">
        {/* Image Containers */}
        <div className="w-80 h-40 aspect-square border-2 border-gray-300 rounded-lg overflow-hidden flex items-center justify-center bg-gray-100">
          {person.missingphoto ? (
            <img
              src={`${API_BASE_URL}/image?img=${person.missingphoto}`}
              alt="Missing Person"
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-gray-400">No Image</span>
          )}
        </div>

        {/* <div className="w-80 h-40 aspect-square border-2 border-gray-300 rounded-lg overflow-hidden flex items-center justify-center bg-gray-100">
          {person.aadhaarphoto ? (
            <img 
              src={`${API_BASE_URL}/image?img=${person.aadhaarphoto}`}
              alt="Aadhaar"
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-gray-400">No Image</span>
          )}
        </div> */}

        {/* Details Section */}
        <div className="flex-grow grid grid-cols-3 gap-6 p-4">
          <div className="p-4 rounded-lg">
            <strong className="block text-gray-700">Name:</strong>
            {person.name || 'Unknown'}
            <br />
            <strong className="block text-gray-700">Age:</strong>
            {person.age || 'N/A'}
            <br />
            <strong className="block text-gray-700">Aadhaar Number:</strong>
            <span className={person.contact_masked ? 'font-mono text-gray-500 tracking-widest' : ''}>
              {person.missing_aadhaar || 'Unknown'}
            </span>
            {person.contact_masked && (
              <span className="ml-1 text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">🔒 Masked</span>
            )}
          </div>

          <div className="p-4 rounded-lg">
            <strong className="block text-gray-700">Characteristics:</strong>
            {person.characteristics || 'N/A'}
            <br />
            <strong className="block text-gray-700">Missing Date:</strong>
            {person.missing_date ? new Date(person.missing_date).toLocaleDateString() : 'N/A'}
            <br />
            <strong className="block text-gray-700">Missing Place:</strong>
            {person.missing_place || 'N/A'}
          </div>

          <div className="p-4 rounded-lg">
            {/* Reward Badge */}
            {person.reward_amount && (
              <div className={`mb-3 px-3 py-2 rounded-xl border font-bold text-sm flex items-center gap-2
                ${person.reward_status === 'allocated'
                  ? 'bg-green-50 border-green-200 text-green-700'
                  : 'bg-amber-50 border-amber-200 text-amber-700'}`}>
                <span className="text-lg">🏆</span>
                <span>Reward: ₹{Number(person.reward_amount).toLocaleString('en-IN')}</span>
                <span className="text-xs font-normal ml-auto">{person.reward_status === 'allocated' ? '✅ Claimed' : '🟡 Unclaimed'}</span>
              </div>
            )}

            {/* FIR Verification Badge */}
            {person.fir_status === 'fir_verified' && (
              <div className="mb-3 px-3 py-2 rounded-xl border bg-green-50 border-green-300 text-green-700 text-xs font-bold flex items-center gap-2">
                <span className="text-base">🏛️</span>
                <span>FIR Verified</span>
                {person.fir_id && <span className="ml-auto font-mono text-green-500">#{person.fir_id}</span>}
              </div>
            )}
            {person.fir_status === 'to_be_verified' && (
              <div className="mb-3 px-3 py-2 rounded-xl border bg-yellow-50 border-yellow-300 text-yellow-700 text-xs font-bold flex items-center gap-2">
                <span className="text-base">⚠️</span>
                <span>FIR: To Be Verified</span>
                {person.fir_id && <span className="ml-auto font-mono text-yellow-500">#{person.fir_id}</span>}
              </div>
            )}

            <strong className="block text-gray-700">Contact Number:</strong>
            {person.contact_masked
              ? <span className="text-indigo-600 text-sm font-semibold">🔒 Contact via TraceX only</span>
              : (person.contact_number || 'N/A')}
            {person.alt_contact && !person.contact_masked && (
              <div className="mt-1">
                <strong className="block text-gray-700 text-sm">Alt. Contact:</strong>
                <span className="text-gray-700">{person.alt_contact}</span>
              </div>
            )}
            <br />
            <strong className="block text-gray-700">Reporter Email:</strong>
            {person.contact_masked
              ? <span className="text-indigo-600 text-sm font-semibold">🔒 Hidden from public</span>
              : (person.reporter_email || 'N/A')}
          </div>
        </div>

        {/* Status Button, PDF Download and History Toggle */}
        <div className="flex flex-col gap-2">
          <button
            className={`px-6 py-3 rounded-lg text-white font-bold shadow-md transition-all ${person.status === 'missing'
              ? 'bg-red-500 hover:bg-red-600'
              : person.status === 'sighted'
                ? 'bg-yellow-500 hover:bg-yellow-600'
                : 'bg-green-500 hover:bg-green-600'
              }`}
          >
            {person.status === 'missing' ? 'Missing' : person.status === 'sighted' ? 'Sighted' : 'Found'}
          </button>

          {/* 📄 PDF Poster Download */}
          <PosterButton person={person} profileUrl={profileUrl} />

          {/* 📱 QR Code Toggle */}
          <button
            onClick={() => setShowQR(q => !q)}
            className={`px-4 py-2 rounded-xl font-semibold text-sm border transition ${showQR
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
              }`}>
            📱 {showQR ? 'Hide QR' : 'Show QR'}
          </button>

          {/* 👁️ Report Sighting Button — always visible */}
          <button
            onClick={() => { setShowSightingForm(s => !s); setSightingMsg({ text: '', ok: true }); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm border transition ${showSightingForm
              ? 'bg-orange-500 text-white border-orange-500'
              : 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
              }`}>
            👁️ {showSightingForm ? 'Cancel Report' : 'Report Sighting'}
          </button>

          {(person.status === 'sighted' || person.status === 'found') && (
            <button
              onClick={fetchSightings}
              className="flex items-center justify-center gap-2 px-4 py-2 bg-[#A294F9] text-white rounded-lg hover:bg-indigo-700 transition-colors"
            >
              {loadingHistory ? (
                'Loading...'
              ) : (
                <>
                  {showHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  Sighting History
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ── Report Sighting Inline Form ── */}
      {showSightingForm && (
        <form onSubmit={submitSighting} className="mt-4 bg-orange-50 border-2 border-orange-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-bold text-orange-800 text-base">👁️ Report a Sighting for <span className="text-orange-600">{person.name}</span></h3>
            <span className="text-xs text-orange-500 bg-orange-100 px-2 py-1 rounded-lg">All fields required</span>
          </div>

          {/* Location row */}
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-bold text-orange-800 mb-1">📍 Location where you saw them</label>
              <input required value={sightingForm.location}
                onChange={e => setSightingForm(f => ({ ...f, location: e.target.value }))}
                placeholder="e.g. Anna Nagar, Chennai near bus stop"
                className="w-full border border-orange-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
            </div>
            <button type="button" onClick={getLocation}
              className="mt-5 flex items-center gap-1 px-3 py-2 bg-orange-100 border border-orange-300 text-orange-700 rounded-xl text-xs font-semibold hover:bg-orange-200 transition flex-shrink-0">
              🎯 GPS
            </button>
          </div>

          {sightingForm.latitude && (
            <p className="text-xs text-green-600 font-semibold -mt-2">
              ✅ GPS captured: {parseFloat(sightingForm.latitude).toFixed(4)}, {parseFloat(sightingForm.longitude).toFixed(4)}
            </p>
          )}

          {/* Reporter details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-orange-800 mb-1">👤 Your Name</label>
              <input required value={sightingForm.lastseen_person_name}
                onChange={e => setSightingForm(f => ({ ...f, lastseen_person_name: e.target.value }))}
                placeholder="Your full name"
                minLength={2}
                className="w-full border border-orange-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
            </div>
            <div>
              <label className="block text-xs font-bold text-orange-800 mb-1">📞 Your Contact (Phone/Email)</label>
              <input required value={sightingForm.lastseen_person_contact}
                onChange={e => setSightingForm(f => ({ ...f, lastseen_person_contact: e.target.value }))}
                placeholder="Phone number or email"
                minLength={5}
                className="w-full border border-orange-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400" />
            </div>
          </div>

          {/* Details */}
          <div>
            <label className="block text-xs font-bold text-orange-800 mb-1">📝 What did you see? (details)</label>
            <textarea value={sightingForm.details}
              onChange={e => setSightingForm(f => ({ ...f, details: e.target.value }))}
              rows={3} placeholder="Describe what you saw — clothing, direction they went, who they were with..."
              className="w-full border border-orange-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none" />
          </div>

          {/* Privacy note */}
          <p className="text-xs text-orange-600 bg-orange-100 rounded-lg px-3 py-2">
            🔒 Your contact details will only be visible to authorized admins. They may reach out to you for verification.
          </p>

          {/* Result message */}
          {sightingMsg.text && (
            <div className={`p-3 rounded-xl text-sm font-semibold ${sightingMsg.ok ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-600 border border-red-200'}`}>
              {sightingMsg.text}
            </div>
          )}

          {/* Submit */}
          <div className="flex gap-3">
            <button type="button" onClick={() => setShowSightingForm(false)}
              className="flex-1 py-2.5 rounded-xl border border-orange-300 text-orange-700 font-semibold hover:bg-orange-100 transition text-sm">
              Cancel
            </button>
            <button type="submit" disabled={sightingLoading}
              className="flex-1 py-2.5 rounded-xl bg-orange-500 text-white font-bold hover:bg-orange-600 transition disabled:opacity-50 text-sm">
              {sightingLoading ? '⏳ Submitting…' : '👁️ Submit Sighting Report'}
            </button>
          </div>
        </form>
      )}


      {/* ── QR Code Panel ── */}
      {showQR && (
        <div className="mt-4 p-4 bg-indigo-50 border border-indigo-200 rounded-2xl flex flex-col sm:flex-row items-center gap-6">
          <div className="flex flex-col items-center gap-2 flex-shrink-0">
            <p className="text-xs font-bold text-indigo-700 tracking-widest">SCAN TO SHARE CASE</p>
            <div className="bg-white p-3 rounded-xl border-2 border-indigo-200 shadow-sm">
              <QRCodeSVG
                value={profileUrl}
                size={150}
                fgColor="#4f46e5"
                bgColor="#ffffff"
                level="H"
              />
            </div>
            <p className="text-[10px] text-gray-400 text-center max-w-[160px]">
              Scan with any phone camera to open this case
            </p>
          </div>
          <div className="flex flex-col gap-3 w-full sm:w-auto">
            <p className="text-sm font-bold text-gray-700">📤 Share this Case</p>
            <button onClick={copyLink}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition
                ${copied
                  ? 'bg-green-50 text-green-700 border-green-200'
                  : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-100'}`}>
              {copied ? '✅ Link Copied!' : '🔗 Copy Case Link'}
            </button>
            <a href={`https://wa.me/?text=🚨 MISSING PERSON: ${person.name}, Last seen: ${person.missing_place || 'unknown'}. View case: ${profileUrl}`}
              target="_blank" rel="noreferrer"
              className="flex items-center gap-2 px-4 py-2.5 bg-green-500 text-white rounded-xl text-sm font-semibold hover:bg-green-600 transition">
              🟢 Share via WhatsApp
            </a>
            <button onClick={() => navigate(`/missing/${person.missingid}`)}
              className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition">
              👁️ View Full Profile Page
            </button>
          </div>
        </div>
      )}

      {/* Sighting History Section */}
      {showHistory && (
        <div className="mt-4 p-4 bg-white rounded-lg border border-gray-200">
          <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <Clock size={18} /> Sighting History
          </h3>

          {sightings.length > 0 ? (
            <div className="space-y-4">
              {sightings.map((sighting, index) => (
                <div key={index} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <p className="flex items-center gap-2">
                        <Clock size={16} className="text-gray-500" />
                        <strong>Date & Time:</strong>
                        {sighting.timestamp ? new Date(sighting.timestamp).toLocaleString() : 'Unknown'}
                      </p>
                      <p className="flex items-center gap-2 mt-2">
                        <MapPin size={16} className="text-gray-500" />
                        <strong>Location:</strong> {sighting.location || 'Not specified'}
                      </p>
                    </div>

                    <div>
                      <p className="flex items-center gap-2">
                        <User size={16} className="text-gray-500" />
                        <strong>Reported By:</strong> {sighting.lastseen_person_name || 'Anonymous'}
                      </p>
                      <p className="flex items-center gap-2 mt-2">
                        <Phone size={16} className="text-gray-500" />
                        <strong>Contact:</strong> {sighting.lastseen_person_contact || 'Not provided'}
                      </p>
                    </div>

                    <div>
                      <p><strong>Details:</strong></p>
                      <p className="text-gray-700 mt-1">
                        {sighting.details || 'No additional details provided'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-4 text-gray-500">
              {loadingHistory ? 'Loading history...' : 'No sighting history available'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MissingPerson;