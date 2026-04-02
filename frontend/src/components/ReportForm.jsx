import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';
import MapComponent from './MapComponent';

function ReportForm() {
  const [formData, setFormData] = useState({
    name: '',
    age: '',
    missing_aadhaar: '',
    missingdate: '',
    missingplace: '',
    last_found_at: '',
    missingphoto: null,
    characteristics: '',
    contactno: '',
    alt_contactno: '',
    email: '',
    reporter_name: '',
    reward_amount: '',
    fir_id: '',
    latitude: '',
    longitude: ''
  });

  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [firDuplicate, setFirDuplicate] = useState(false);
  const [firChecking, setFirChecking] = useState(false);
  const firTimer = useRef(null);
  const navigate = useNavigate();

  // Debounced duplicate FIR check
  useEffect(() => {
    if (!formData.fir_id.trim()) { setFirDuplicate(false); return; }
    clearTimeout(firTimer.current);
    setFirChecking(true);
    firTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/check_fir_duplicate?fir_id=${formData.fir_id.trim()}`);
        const d = await res.json();
        setFirDuplicate(d.duplicate === true);
      } catch { setFirDuplicate(false); }
      finally { setFirChecking(false); }
    }, 600);
  }, [formData.fir_id]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleFileChange = (e) => {
    setFormData(prev => ({
      ...prev,
      missingphoto: e.target.files[0]
    }));
  };

  const handleLocationSelect = (lat, lng, address) => {
    setFormData(prev => ({
      ...prev,
      latitude: lat.toString(),
      longitude: lng.toString(),
      last_found_at: address,
      missingplace: `${address} (Lat: ${lat}, Lng: ${lng})`
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError(null);

      const formDataToSend = new FormData();
      Object.keys(formData).forEach(key => {
        if (key !== 'missingphoto') {
          formDataToSend.append(key, formData[key]);
        }
      });

      if (formData.missingphoto) {
        formDataToSend.append('missingphoto', formData.missingphoto);
      }

      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/report_missing`, {
        method: 'POST',
        headers: {
          'x-access-token': token
        },
        body: formDataToSend,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to submit report');
      }

      navigate('/missing');
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto p-6 bg-gradient-to-b from-[#CDC1FF]">
      <div className="bg-white mx-auto rounded-lg shadow-lg p-8 w-1/2">
        <h2 className="text-2xl font-bold text-[#A294F9] mb-6">Report Missing Person</h2>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded relative mb-6">
            <span className="block sm:inline">{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Missing Person's Name</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Missing Person's Age</label>
              <input
                type="number"
                name="age"
                value={formData.age}
                onChange={handleChange}
                min="0"
                max="120"
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Missing Person's Aadhaar Number</label>
              <input
                type="text"
                name="missing_aadhaar"
                value={formData.missing_aadhaar}
                onChange={handleChange}
                pattern="[0-9]{12}"
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Missing Date</label>
              <input
                type="date"
                name="missingdate"
                value={formData.missingdate}
                onChange={handleChange}
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
                required
              />
            </div>

            <div className=''>
              <label className="block text-sm font-medium text-gray-700">Last Known Location</label>
              <MapComponent onLocationSelect={handleLocationSelect} />

            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Physical Characteristics</label>
              <textarea
                name="characteristics"
                value={formData.characteristics}
                onChange={handleChange}
                rows="3"
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
                placeholder="Height, weight, identifying marks, clothing worn when last seen, etc."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Reporter Name</label>
              <input
                type="text"
                name="reporter_name"
                value={formData.reporter_name}
                onChange={handleChange}
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Contact Number</label>
              <input
                type="tel"
                name="contactno"
                value={formData.contactno}
                onChange={handleChange}
                pattern="[0-9]{10}"
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">
                Alternative Contact Number <span className="text-gray-400 text-xs">(Optional)</span>
              </label>
              <input
                type="tel"
                name="alt_contactno"
                value={formData.alt_contactno}
                onChange={handleChange}
                pattern="[0-9]{10}"
                placeholder="e.g. 9876543210"
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Email</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className="mt-1 block w-full rounded-md border border-[#A294F9] shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] focus:border-indigo-500 focus:ring-indigo-500"
                required
              />
            </div>

            {/* Reward Section */}
            <div className="border border-amber-200 bg-amber-50 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xl">🏆</span>
                <h3 className="font-bold text-amber-800">Reward (Optional)</h3>
              </div>
              <p className="text-xs text-amber-700">
                Offering a reward can encourage more people to report sightings.
                The admin will verify and allocate the reward to the person who helps find them.
              </p>
              <div className="flex items-center gap-2">
                <span className="font-bold text-gray-600 text-lg">₹</span>
                <input
                  type="number"
                  name="reward_amount"
                  value={formData.reward_amount}
                  onChange={handleChange}
                  min="0"
                  placeholder="e.g. 10000 (leave blank if no reward)"
                  className="flex-1 rounded-md border border-amber-300 shadow-sm px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
              {formData.reward_amount && (
                <p className="text-xs text-amber-600 font-semibold">
                  ✅ A reward of ₹{Number(formData.reward_amount).toLocaleString('en-IN')} will be shown on the case listing.
                </p>
              )}
            </div>

            {/* FIR Verification Section */}
            <div className="border border-blue-200 bg-blue-50 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xl">🏛️</span>
                <h3 className="font-bold text-blue-800">FIR Cross-Verification <span className="text-xs font-normal text-blue-500">(Optional)</span></h3>
              </div>
              <p className="text-xs text-blue-700">
                If you have already filed an FIR at a police station, enter your FIR ID.
                The system will cross-verify with the official FIR database and mark this case accordingly.
              </p>
              <input
                type="text"
                name="fir_id"
                value={formData.fir_id}
                onChange={handleChange}
                placeholder="e.g. 100, 101, 105 …"
                className="w-full rounded-md border border-blue-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              {formData.fir_id && (
                <div className={`flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-lg border ${firChecking
                  ? 'bg-gray-50 border-gray-200 text-gray-500'
                  : firDuplicate
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : ['100', '101', '102', '103', '104', '105', '106', '107', '108', '109'].includes(formData.fir_id.trim())
                      ? 'bg-green-50 border-green-300 text-green-700'
                      : 'bg-yellow-50 border-yellow-300 text-yellow-700'
                  }`}>
                  {firChecking
                    ? '⏳ Checking FIR ID…'
                    : firDuplicate
                      ? '🚫 This FIR ID is already linked to another report. Use a different one.'
                      : ['100', '101', '102', '103', '104', '105', '106', '107', '108', '109'].includes(formData.fir_id.trim())
                        ? '✅ FIR ID found — case will be marked as FIR Verified'
                        : '⚠️ FIR ID not found — case will be marked as To Be Verified'
                  }
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Photo</label>
              <input
                type="file"
                name="missingphoto"
                onChange={handleFileChange}
                accept="image/*"
                className="mt-1 block w-full text-sm text-gray-500
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-md file:border-0
                  file:text-sm file:font-semibold
                  file:bg-[#A294F9] file:text-white
                  hover:file:bg-[#E5D9F2]"
                required
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading || firDuplicate || firChecking}
              title={firDuplicate ? 'FIR ID already in use — change it before submitting' : ''}
              className="bg-[#A294F9] text-white px-6 py-2 shadow-sm shadow-[0px_4px_10px_rgba(162,148,249,0.5)] rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Submitting...' : firDuplicate ? '🚫 Duplicate FIR ID' : firChecking ? '⏳ Checking…' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ReportForm;