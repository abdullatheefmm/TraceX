import { Link } from 'react-router-dom';

const Hero = () => {
    return (
        <section className="bg-gradient-to-br from-[#E5D9F2] via-white to-[#CDC1FF] min-h-[80vh] flex items-center">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
                    {/* Text Content */}
                    <div>
                        <h1 className="text-5xl font-extrabold text-gray-800 leading-tight mb-6">
                            Find Missing Persons with{' '}
                            <span className="text-[#A294F9]">AI-Powered</span> Facial Recognition
                        </h1>
                        <p className="text-gray-600 text-lg mb-8">
                            TraceX uses advanced facial verification technology to help locate and reunite
                            missing persons with their families. Report, search, and track in real-time.
                        </p>
                        <div className="flex flex-wrap gap-4">
                            <Link
                                to="/report"
                                className="bg-[#A294F9] text-white px-8 py-3 rounded-xl font-semibold hover:bg-[#8b7de8] transition-all shadow-lg hover:shadow-xl"
                            >
                                Report a Missing Person
                            </Link>
                            <Link
                                to="/search"
                                className="border-2 border-[#A294F9] text-[#A294F9] px-8 py-3 rounded-xl font-semibold hover:bg-[#E5D9F2] transition-all"
                            >
                                Search Now
                            </Link>
                        </div>

                        {/* Stats */}
                        <div className="flex gap-8 mt-10">
                            <div>
                                <p className="text-3xl font-bold text-[#A294F9]">500+</p>
                                <p className="text-gray-500 text-sm">Cases Reported</p>
                            </div>
                            <div>
                                <p className="text-3xl font-bold text-[#A294F9]">200+</p>
                                <p className="text-gray-500 text-sm">Persons Found</p>
                            </div>
                            <div>
                                <p className="text-3xl font-bold text-[#A294F9]">98%</p>
                                <p className="text-gray-500 text-sm">AI Accuracy</p>
                            </div>
                        </div>
                    </div>

                    {/* Illustration */}
                    <div className="flex justify-center">
                        <div className="relative w-80 h-80">
                            <div className="absolute inset-0 bg-[#A294F9] rounded-full opacity-10 animate-pulse"></div>
                            <div className="absolute inset-8 bg-[#A294F9] rounded-full opacity-10 animate-pulse delay-150"></div>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    className="w-48 h-48 text-[#A294F9] opacity-80"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    strokeWidth={1}
                                >
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.069A1 1 0 0121 8.87V15.13a1 1 0 01-1.447.9L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" />
                                    <circle cx="9" cy="12" r="2" strokeWidth={1.5} />
                                </svg>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default Hero;
