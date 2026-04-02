import { Link } from 'react-router-dom';

const Footer = () => {
    return (
        <footer className="bg-gray-900 text-white mt-auto">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    {/* Brand */}
                    <div>
                        <h2 className="text-2xl font-bold text-[#A294F9] mb-2">TraceX</h2>
                        <p className="text-gray-400 text-sm">
                            Helping reunite missing persons with their families using advanced facial recognition technology.
                        </p>
                    </div>

                    {/* Quick Links */}
                    <div>
                        <h3 className="text-lg font-semibold mb-3 text-[#E5D9F2]">Quick Links</h3>
                        <ul className="space-y-2 text-gray-400 text-sm">
                            <li><Link to="/" className="hover:text-[#A294F9] transition-colors">Home</Link></li>
                            <li><Link to="/search" className="hover:text-[#A294F9] transition-colors">Search</Link></li>
                            <li><Link to="/report" className="hover:text-[#A294F9] transition-colors">Report a Person</Link></li>
                            <li><Link to="/map" className="hover:text-[#A294F9] transition-colors">Map View</Link></li>
                            <li><Link to="/missing" className="hover:text-[#A294F9] transition-colors">Missing Persons</Link></li>
                        </ul>
                    </div>

                    {/* Contact */}
                    <div>
                        <h3 className="text-lg font-semibold mb-3 text-[#E5D9F2]">Contact</h3>
                        <ul className="space-y-2 text-gray-400 text-sm">
                            <li>📧 support@tracex.app</li>
                            <li>🌐 www.tracex.app</li>
                            <li>🚨 Emergency: 100</li>
                        </ul>
                    </div>
                </div>

                <div className="border-t border-gray-700 mt-8 pt-6 text-center text-gray-500 text-sm">
                    <p>© {new Date().getFullYear()} TraceX. All rights reserved.</p>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
