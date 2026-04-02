import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { API_BASE_URL } from '../../config/api';
import { useStore } from '../../store';
import Lottie from 'lottie-react';
import animationData from '../../assets/images/Animation - 1738169687563.json';

function Login() {
  const [mode, setMode] = useState('user');  // 'user' | 'admin'
  const [identifier, setIdent] = useState('');      // user: email or userid
  const [adminId, setAdminId] = useState('');      // admin: short admin_id
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const setUser = useStore((state) => state.setUser);

  const reset = () => { setIdent(''); setAdminId(''); setPassword(''); setError(null); };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const endpoint = mode === 'admin'
        ? `${API_BASE_URL}/admin/login`
        : `${API_BASE_URL}/login`;

      const body = mode === 'admin'
        ? { userid: adminId.trim(), password }
        : { identifier: identifier.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'Login failed');

      setUser(data.user);
      localStorage.setItem('tracex_token', data.token);
      navigate(data.user?.role === 'admin' ? '/admin' : '/');

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const isAdmin = mode === 'admin';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#CDC1FF] via-[#EDE9FE] to-white flex items-center justify-center p-6">
      <div className="w-full max-w-md">

        {/* Card */}
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">

          {/* Tab switcher */}
          <div className="grid grid-cols-2">
            <button
              onClick={() => { setMode('user'); reset(); }}
              className={`py-4 text-sm font-bold transition-all ${!isAdmin ? 'bg-[#A294F9] text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                }`}>
              👤 User Login
            </button>
            <button
              onClick={() => { setMode('admin'); reset(); }}
              className={`py-4 text-sm font-bold transition-all ${isAdmin ? 'bg-[#4338CA] text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                }`}>
              👮 Admin Login
            </button>
          </div>

          <div className="p-8">
            {/* Animation */}
            <div className="flex justify-center mb-2">
              <Lottie animationData={animationData} style={{ height: '130px' }} />
            </div>

            {/* Heading */}
            {isAdmin ? (
              <div className="text-center mb-6">
                <div className="inline-flex items-center gap-2 bg-[#4338CA] text-white px-4 py-1.5 rounded-full text-xs font-semibold mb-2">
                  🔐 Government / Police Access Only
                </div>
                <h2 className="text-2xl font-extrabold text-gray-900">Admin Sign In</h2>
                <p className="text-sm text-gray-400 mt-1">Use your assigned Admin ID</p>
              </div>
            ) : (
              <div className="text-center mb-6">
                <h2 className="text-2xl font-extrabold text-[#A294F9]">Sign In</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Or{' '}
                  <Link to="/register" className="text-[#A294F9] font-semibold hover:underline">
                    create a new account
                  </Link>
                </p>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl mb-4">
                ⚠️ {error}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">

              {/* ID field — different per mode */}
              {isAdmin ? (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Admin ID</label>
                  <input
                    id="adminId"
                    type="text"
                    required
                    value={adminId}
                    onChange={e => setAdminId(e.target.value)}
                    placeholder="e.g. ADMIN001"
                    className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#4338CA] transition"
                  />
                  <p className="text-xs text-gray-400 mt-1">
                    ℹ️ Admin IDs are created via the admin setup script — not on this website.
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Email or User ID</label>
                  <input
                    id="identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={e => setIdent(e.target.value)}
                    placeholder="Enter your email or User ID"
                    className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#A294F9] transition"
                  />
                </div>
              )}

              {/* Password */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Password</label>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none transition ${isAdmin ? 'focus:border-[#4338CA]' : 'focus:border-[#A294F9]'
                    }`}
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3 rounded-xl font-bold text-white text-sm transition-all disabled:opacity-60 shadow-lg ${isAdmin ? 'bg-[#4338CA] hover:bg-[#3730A3]' : 'bg-[#A294F9] hover:bg-[#7c3aed]'
                  }`}>
                {loading ? '⏳ Signing in...' : isAdmin ? '👮 Sign in as Admin' : '→ Sign In'}
              </button>
            </form>

            {isAdmin && (
              <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-xl text-xs text-yellow-700 text-center">
                ⚠️ Unauthorized access is a criminal offence under IT Act 2000.
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-4">
          {isAdmin
            ? '🔒 Admin credentials are managed by TraceX system administrators only.'
            : '🔒 Your data is encrypted and secure.'}
        </p>
      </div>
    </div>
  );
}

export default Login;
