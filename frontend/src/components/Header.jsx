import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store/index';

const Header = () => {
    const [menuOpen, setMenuOpen] = useState(false);
    const navigate = useNavigate();
    const { user, setUser } = useStore();

    const handleLogout = () => {
        setUser(null);
        localStorage.removeItem('tracex_token');
        navigate('/');
    };

    return (
        <header className="bg-white shadow-md sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between items-center h-16">
                    {/* Logo */}
                    <Link to="/" className="flex items-center gap-2">
                        <span className="text-2xl font-bold text-[#A294F9]">TraceX</span>
                    </Link>

                    {/* Desktop Nav */}
                    <nav className="hidden md:flex items-center gap-5">
                        <Link to="/" className="text-gray-600 hover:text-[#A294F9] font-medium transition-colors">Home</Link>
                        <Link to="/search" className="text-gray-600 hover:text-[#A294F9] font-medium transition-colors">Search</Link>
                        <Link to="/report" className="text-gray-600 hover:text-[#A294F9] font-medium transition-colors">Report</Link>
                        <Link to="/map" className="text-gray-600 hover:text-[#A294F9] font-medium transition-colors">Map</Link>
                        <Link to="/missing" className="text-gray-600 hover:text-[#A294F9] font-medium transition-colors">Missing</Link>
                        <Link to="/suspect" className="bg-red-50 text-red-600 border border-red-200 px-3 py-1 rounded-lg hover:bg-red-100 font-medium transition-colors text-sm">🚨 Suspects</Link>
                        {user?.role === 'admin' && (
                            <Link to="/admin" className="bg-[#1F1F2E] text-white px-3 py-1.5 rounded-lg hover:bg-[#3a3a55] font-semibold transition-colors text-sm flex items-center gap-1">
                                👮 Admin Panel
                            </Link>
                        )}
                    </nav>

                    {/* Auth Buttons */}
                    <div className="hidden md:flex items-center gap-3">
                        {user ? (
                            <div className="flex items-center gap-3">
                                <div className="text-right">
                                    <p className="text-sm font-medium text-gray-800">{user.name}</p>
                                    <p className="text-xs text-gray-400">
                                        {user.role === 'admin'
                                            ? <span className="text-[#A294F9] font-semibold">● Admin</span>
                                            : <span className="text-green-500">● User</span>
                                        }
                                    </p>
                                </div>
                                <button onClick={handleLogout}
                                    className="bg-[#A294F9] text-white px-4 py-2 rounded-lg hover:bg-[#8b7de8] transition-colors font-medium">
                                    Logout
                                </button>
                            </div>
                        ) : (
                            <>
                                <Link to="/login"
                                    className="text-[#A294F9] border border-[#A294F9] px-4 py-2 rounded-lg hover:bg-[#E5D9F2] transition-colors font-medium">
                                    Login
                                </Link>
                                <Link to="/register"
                                    className="bg-[#A294F9] text-white px-4 py-2 rounded-lg hover:bg-[#8b7de8] transition-colors font-medium">
                                    Register
                                </Link>
                            </>
                        )}
                    </div>

                    {/* Mobile Menu Button */}
                    <button className="md:hidden text-gray-600" onClick={() => setMenuOpen(!menuOpen)}>
                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            {menuOpen
                                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                            }
                        </svg>
                    </button>
                </div>

                {/* Mobile Menu */}
                {menuOpen && (
                    <div className="md:hidden py-4 space-y-2 border-t">
                        <Link to="/" className="block px-4 py-2 text-gray-600 hover:bg-[#E5D9F2] rounded-lg" onClick={() => setMenuOpen(false)}>Home</Link>
                        <Link to="/search" className="block px-4 py-2 text-gray-600 hover:bg-[#E5D9F2] rounded-lg" onClick={() => setMenuOpen(false)}>Search</Link>
                        <Link to="/report" className="block px-4 py-2 text-gray-600 hover:bg-[#E5D9F2] rounded-lg" onClick={() => setMenuOpen(false)}>Report</Link>
                        <Link to="/map" className="block px-4 py-2 text-gray-600 hover:bg-[#E5D9F2] rounded-lg" onClick={() => setMenuOpen(false)}>Map</Link>
                        <Link to="/missing" className="block px-4 py-2 text-gray-600 hover:bg-[#E5D9F2] rounded-lg" onClick={() => setMenuOpen(false)}>Missing</Link>
                        <Link to="/suspect" className="block px-4 py-2 text-red-600 bg-red-50 rounded-lg font-semibold" onClick={() => setMenuOpen(false)}>🚨 Suspects</Link>
                        {user?.role === 'admin' && (
                            <Link to="/admin" className="block px-4 py-2 text-white bg-[#1F1F2E] rounded-lg font-bold" onClick={() => setMenuOpen(false)}>👮 Admin Panel</Link>
                        )}
                        {user ? (
                            <button onClick={handleLogout} className="w-full text-left px-4 py-2 text-red-500 hover:bg-red-50 rounded-lg">Logout</button>
                        ) : (
                            <>
                                <Link to="/login" className="block px-4 py-2 text-[#A294F9] hover:bg-[#E5D9F2] rounded-lg" onClick={() => setMenuOpen(false)}>Login</Link>
                                <Link to="/register" className="block px-4 py-2 text-[#A294F9] hover:bg-[#E5D9F2] rounded-lg" onClick={() => setMenuOpen(false)}>Register</Link>
                            </>
                        )}
                    </div>
                )}
            </div>
        </header>
    );
};

export default Header;
