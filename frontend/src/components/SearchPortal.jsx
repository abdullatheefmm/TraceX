import React, { useState, useRef } from "react";
import { Upload, Camera, MapPin, Mail, Phone, Clock, ChevronDown, ChevronUp, Image as ImageIcon } from "lucide-react";
import Lottie from "lottie-react";
import Webcam from "react-webcam";
import { API_BASE_URL } from '../config/api';
import animationData from "./../assets/images/Animation - 1738133166117.json";
import animationData1 from "./../assets/images/Animation - 1738150811302.json";
import MapComponent from "./MapComponent";

function SearchPortal() {
  // State variables
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [aadharNumber, setAadharNumber] = useState("");
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchResults, setSearchResults] = useState(null);
  const webcamRef = useRef(null);
  const [data, setData] = useState(null);
  const [showReportForm, setShowReportForm] = useState(false);
  const [sightingDetails, setSightingDetails] = useState('');
  const [lastseenName, setLastseenName] = useState('');
  const [lastseenContact, setLastseenContact] = useState('');
  const [imageSearchMessage, setImageSearchMessage] = useState(null);
  const [imageMessageType, setImageMessageType] = useState('error');
  const [aadharSearchMessage, setAadharSearchMessage] = useState(null);
  const [aadharMessageType, setAadharMessageType] = useState('error');
  const [sightingsHistory, setSightingsHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [location, setLocation] = useState({
    latitude: '',
    longitude: '',
    address: ''
  });

  // Fetch person image from backend
  const fetchPersonImage = async (personId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/image/${personId}`);
      if (!response.ok) throw new Error('Image not found');
      const data = await response.json();
      return data.image_url || null;
    } catch (error) {
      console.error("Error fetching image:", error);
      return null;
    }
  };

  // Fetch sightings history
  const fetchSightingsHistory = async (missingId) => {
    try {
      const response = await fetch(`${API_BASE_URL}/sightings/${missingId}`);
      const result = await response.json();
      if (result.success) {
        const sortedSightings = result.sightings.sort((a, b) => 
          new Date(b.timestamp) - new Date(a.timestamp)
        );
        setSightingsHistory(sortedSightings);
      } else {
        setSightingsHistory([]);
      }
    } catch (error) {
      console.error("Error fetching sightings:", error);
      setSightingsHistory([]);
    }
  };

  // Handle location selection
  const handleLocationSelect = (lat, lng, address) => {
    setLocation({
      latitude: lat.toString(),
      longitude: lng.toString(),
      address: address || `Location at ${lat.toFixed(4)}, ${lng.toFixed(4)}`
    });
  };

  // Validate contact info
  const validateContact = (contact) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRegex = /^\+?[\d\s-]{8,}$/;
    return emailRegex.test(contact) || phoneRegex.test(contact);
  };

  // Handle image upload
  const handleImageUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setImageSearchMessage('Please upload an image file');
        setImageMessageType('error');
        return;
      }
      
      if (file.size > 5 * 1024 * 1024) {
        setImageSearchMessage('Image size should be less than 5MB');
        setImageMessageType('error');
        return;
      }

      setSelectedFile(file);
      setSelectedImage(URL.createObjectURL(file));
      setIsCameraOpen(false);
      setSearchResults(null);
      setImageSearchMessage(null);
    }
  };

  // Camera handlers
  const handleOpenCamera = () => {
    setIsCameraOpen(true);
    setSelectedImage(null);
    setSelectedFile(null);
    setImageSearchMessage(null);
    setSearchResults(null);
  };

  const handleCaptureImage = () => {
    if (webcamRef.current) {
      const imageSrc = webcamRef.current.getScreenshot();
      setSelectedImage(imageSrc);
      setIsCameraOpen(false);
      
      fetch(imageSrc)
        .then(res => res.blob())
        .then(blob => {
          const file = new File([blob], "captured-image.jpg", { type: "image/jpeg" });
          setSelectedFile(file);
          setImageSearchMessage('Image captured successfully!');
          setImageMessageType('success');
        })
        .catch(err => {
          setImageSearchMessage('Failed to process captured image');
          setImageMessageType('error');
          console.error(err);
        });
    }
  };

  // Face search using Face++ API
const handleFaceSearch = async () => {
  if (!selectedFile) {
    setImageSearchMessage('Please select an image first');
    setImageMessageType('error');
    return;
  }

  setIsLoading(true);
  setImageSearchMessage(null);
  
  try {
    const formData = new FormData();
    formData.append('image', selectedFile);

    const response = await fetch(`${API_BASE_URL}/face/search`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Face search failed');
    }

    const result = await response.json();
    
    if (result.success && result.matches && result.matches.length > 0) {
      const matchesWithImages = await Promise.all(
        result.matches.map(async (match) => {
          const imageUrl = await fetchPersonImage(match.person_id);
          return { 
            ...match,
            missingid: match.person_id,
            imageUrl,
            similarity: match.confidence ? match.confidence.toFixed(1) : 'N/A',
            reporter_email: match.reporter_email,    // Make sure these fields
            contact_number: match.contact_number     // are included in the response
          };
        })
      );
      
      setSearchResults(matchesWithImages);
      setImageSearchMessage(`Found ${matchesWithImages.length} match(es)!`);
      setImageMessageType('success');
      
      if (matchesWithImages.length > 0) {
        const firstMatch = matchesWithImages[0];
        setData({ 
          person: {
            missingid: firstMatch.missingid,
            name: firstMatch.name,
            age: firstMatch.age,
            missingdate: firstMatch.missing_since,
            status: 'missing',
            imageUrl: firstMatch.imageUrl,
            reporter_email: firstMatch.reporter_email,     // Set reporter details
            contact_number: firstMatch.contact_number      // from the match data
          },
          matches_found: true
        });
        await fetchSightingsHistory(firstMatch.missingid);
      }
    } else {
      setImageSearchMessage(result.message || 'No matches found.');
      setImageMessageType('info');
      setSearchResults(null);
    }
  } catch (error) {
    console.error('Face search error:', error);
    setImageSearchMessage(error.message || 'Failed to perform face search. Please try again.');
    setImageMessageType('error');
    setSearchResults(null);
  } finally {
    setIsLoading(false);
  }
};

  // Aadhaar search
  const handleAadhaarSearch = async () => {
    if (!aadharNumber) {
      setAadharSearchMessage('Please enter an Aadhaar number');
      setAadharMessageType('error');
      return;
    }

    setIsLoading(true);
    setAadharSearchMessage(null);
    setShowReportForm(false);

    try {
      const response = await fetch(`${API_BASE_URL}/search_by_aadhaar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ aadhaar_number: aadharNumber })
      });

      const data = await response.json();
      
      let statusMessage;
      switch(data.status) {
        case 'missing':
          statusMessage = 'Person is reported missing';
          setAadharMessageType('error');
          break;
        case 'sighted':
          statusMessage = 'Person was last sighted';
          setAadharMessageType('warning');
          break;
        case 'found':
          statusMessage = 'Person has been found';
          setAadharMessageType('success');
          break;
        case 'neverlost':
          statusMessage = 'No missing person record found';
          setAadharMessageType('info');
          break;
        default:
          statusMessage = 'Status unknown';
          setAadharMessageType('error');
      }

      setAadharSearchMessage(statusMessage);
      setData(data);

      // Fetch image if available
      if (data.person?.missingid && data.person?.has_image) {
        const imageUrl = await fetchPersonImage(data.person.missingid);
        setData(prev => ({
          ...prev,
          person: {
            ...prev.person,
            imageUrl
          }
        }));
      }

      if (data.person?.missingid) {
        await fetchSightingsHistory(data.person.missingid);
      } else {
        setSightingsHistory([]);
      }

    } catch (error) {
      console.error('Error:', error);
      setAadharSearchMessage('Failed to search. Please try again.');
      setAadharMessageType('error');
    } finally {
      setIsLoading(false);
    }
  };

  // Report sighting
  const handleReportSighting = async () => {
    if (!data || !data.person || !location.latitude) {
      setAadharSearchMessage('Missing required information');
      setAadharMessageType('error');
      return;
    }

    // Validate fields
    const errors = [];
    if (!lastseenName || lastseenName.length < 2) {
      errors.push('Your name must be at least 2 characters');
    }
    if (!lastseenContact || !validateContact(lastseenContact)) {
      errors.push('Contact must be a valid email or phone number');
    }
    if (!location.address || location.address.length < 3) {
      errors.push('Location address must be at least 3 characters');
    }
    if (!location.latitude || !location.longitude) {
      errors.push('Please select a valid location on the map');
    }

    if (errors.length > 0) {
      setAadharSearchMessage(errors.join(', '));
      setAadharMessageType('error');
      return;
    }

    setIsLoading(true);
    try {
      const requestBody = {
        missing_id: data.person.missingid,
        latitude: parseFloat(location.latitude),
        longitude: parseFloat(location.longitude),
        location: location.address,
        details: sightingDetails,
        lastseen_person_name: lastseenName,
        lastseen_person_contact: lastseenContact
      };

      const response = await fetch(`${API_BASE_URL}/report_sighting`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.message || 'Failed to report sighting');
      }

      // Update state with new sighting
      const newSighting = {
        _id: result.sighting_id,
        location: location.address,
        latitude: parseFloat(location.latitude),
        longitude: parseFloat(location.longitude),
        details: sightingDetails,
        lastseen_person_name: lastseenName,
        lastseen_person_contact: lastseenContact,
        timestamp: new Date().toISOString()
      };

      setSightingsHistory(prev => [newSighting, ...prev]);
      setAadharSearchMessage('Sighting reported successfully!');
      setAadharMessageType('success');
      setShowReportForm(false);
      setSightingDetails('');
      setLastseenName('');
      setLastseenContact('');
      setLocation({
        latitude: '',
        longitude: '',
        address: ''
      });

    } catch (error) {
      console.error('Report error:', error);
      setAadharSearchMessage(error.message || 'Failed to report sighting');
      setAadharMessageType('error');
    } finally {
      setIsLoading(false);
    }
  };

  // Helper functions
  const handleAadharInputChange = (e) => {
    setAadharNumber(e.target.value);
    setAadharSearchMessage(null);
  };

  const toggleReportForm = () => {
    setShowReportForm(!showReportForm);
    if (!showReportForm) {
      setLocation({
        latitude: '',
        longitude: '',
        address: ''
      });
    }
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="bg-gradient-to-b from-[#CDC1FF] to-white min-h-screen p-4 md:p-10">
      <div className="max-w-5xl mx-auto bg-white shadow-lg rounded-2xl p-4 md:p-6 relative">
        <h2 className="text-2xl md:text-3xl font-bold text-center text-[#A294F9] mb-6">
          Search for Missing Persons
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {/* Face Search Section */}
          <div className="p-4 md:p-6 border border-[#A294F9] rounded-xl text-center">
            {!selectedImage && !isCameraOpen && (
              <div className="flex justify-center">
                <Lottie animationData={animationData} className="w-32 h-32 md:w-34 md:h-34" />
              </div>
            )}
            
            {isCameraOpen && (
              <div className="box border-4 border-[#A294F9] p-2 rounded-lg">
                <Webcam
                  ref={webcamRef}
                  screenshotFormat="image/jpeg"
                  className="rounded-lg shadow-lg w-full"
                />
                <button
                  onClick={handleCaptureImage}
                  className="bg-[#A294F9] text-white px-4 py-2 md:px-6 md:py-3 rounded-md flex items-center gap-2 hover:bg-indigo-700 mt-4 mx-auto"
                >
                  Capture Image
                </button>
              </div>
            )}
            
            {selectedImage && !isCameraOpen && (
              <div className="mt-4">
                <div className="border-4 border-[#A294F9] p-2 rounded-lg">
                  <img
                    src={selectedImage}
                    alt="Captured or Uploaded"
                    className="rounded-lg shadow-lg max-w-xs mx-auto"
                  />
                </div>
                <button
                  onClick={handleFaceSearch}
                  disabled={isLoading}
                  className="mt-4 bg-[#A294F9] text-white px-4 py-2 md:px-6 md:py-3 rounded-md hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <span className="flex items-center gap-2 justify-center">
                      <svg className="animate-spin h-5 w-5 mr-3" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Searching...
                    </span>
                  ) : (
                    'Search for Match'
                  )}
                </button>
              </div>
            )}
            
            {!isCameraOpen && (
              <div className="flex flex-col items-center gap-3 md:gap-4 mt-4">
                <button
                  onClick={handleOpenCamera}
                  className="bg-[#A294F9] text-white px-4 py-2 md:px-6 md:py-3 rounded-md flex items-center gap-2 hover:bg-indigo-700"
                >
                  <Camera size={18} /> Open Camera
                </button>
                <label className="cursor-pointer bg-[#A294F9] text-white px-4 py-2 md:px-6 md:py-3 rounded-md flex items-center justify-center gap-2 hover:bg-indigo-700">
                  <Upload size={18} /> Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                </label>
              </div>
            )}
            
            {imageSearchMessage && (
              <div className={`mt-2 p-2 rounded ${
                imageMessageType === 'success' ? 'bg-green-50 text-green-600' : 
                imageMessageType === 'error' ? 'bg-red-50 text-red-500' :
                imageMessageType === 'warning' ? 'bg-yellow-50 text-yellow-600' :
                'bg-blue-50 text-blue-600'
              }`}>
                {imageSearchMessage}
              </div>
            )}

            {/* Face Search Results */}
            {searchResults && (
              <div className="mt-4">
                <h3 className="font-semibold mb-2">Possible Matches in Missing Persons</h3>
                <div className="space-y-3 max-h-60 overflow-y-auto">
                  {searchResults.map((result, index) => (
                    <div 
                      key={index} 
                      className="p-3 bg-gray-50 rounded-lg border border-gray-200 cursor-pointer hover:bg-blue-50"
                      onClick={() => {
                        setData({ 
                          person: {
                            missingid: result.person_id,
                            name: result.name,
                            age: result.age,
                            missingdate: result.missing_since,
                            status: 'missing',
                            reporter_email: result.reporter_email,  // Add this
                            contact_number: result.contact_number,
                            imageUrl: result.imageUrl
                          }, 
                          matches_found: true 
                        });
                        fetchSightingsHistory(result.person_id);
                      }}
                    >
                      <div className="flex items-center gap-3">
                        {result.imageUrl ? (
                          <img 
                            src={result.imageUrl} 
                            alt={result.name} 
                            className="w-12 h-12 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center">
                            <ImageIcon size={20} className="text-gray-400" />
                          </div>
                        )}
                        <div>
                          <p className="font-medium">{result.name}</p>
                          <p className="text-sm text-gray-600">Age: {result.age}</p>
                          <p className="text-sm text-gray-600">Confidence: {result.similarity}%</p>
                        </div>
                      </div>
                    </div>
                  ))}

                </div>
              </div>
            )}
            
          </div>

          {/* Aadhaar Search Section */}
          <div className="p-4 md:p-6 border border-[#A294F9] rounded-xl text-center">
            <div className="flex justify-center">
              <Lottie animationData={animationData1} className="w-32 h-32 md:w-34 md:h-34" />
            </div>
            
            <h3 className="text-xl md:text-2xl font-semibold text-[#A294F9] mb-4">
              Search by Aadhaar Number
            </h3>
            
            <input
              type="text"
              className="w-full px-3 py-2 md:px-4 md:py-3 border rounded-lg text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#A294F9]"
              placeholder="Enter Aadhaar Number"
              value={aadharNumber}
              onChange={handleAadharInputChange}
            />
            
            <button 
              onClick={handleAadhaarSearch}
              disabled={isLoading}
              className="mt-4 bg-[#A294F9] text-white px-4 py-2 md:px-6 md:py-3 rounded-md hover:bg-indigo-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <span className="flex items-center gap-2 justify-center">
                  <svg className="animate-spin h-5 w-5 mr-3" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Searching...
                </span>
              ) : (
                'Search'
              )}
            </button>

            {aadharSearchMessage && (
              <div className={`mt-2 p-2 rounded ${
                aadharMessageType === 'success' ? 'bg-green-50 text-green-600' : 
                aadharMessageType === 'error' ? 'bg-red-50 text-red-500' :
                aadharMessageType === 'warning' ? 'bg-yellow-50 text-yellow-600' :
                'bg-blue-50 text-blue-600'
              }`}>
                {aadharSearchMessage}
              </div>
            )}

            {data?.person && (
              <div className="mt-4">
                <button
                  onClick={toggleReportForm}
                  className={`px-4 py-2 md:px-6 md:py-2 rounded-md ${
                    data.person.status === 'missing' 
                      ? 'bg-[#FFA500] text-white hover:bg-[#FF8C00]' 
                      : 'bg-[#A294F9] text-white hover:bg-indigo-700'
                  }`}
                >
                  {showReportForm ? 'Cancel Report' : 
                   data.person.status === 'missing' 
                    ? 'Report Sighting' 
                    : 'Report New Sighting'}
                </button>
              </div>
            )}

            {/* Person Details */}
            {data?.person && (
              <div className="mt-4 p-3 md:p-4 bg-blue-50 rounded-lg text-left">
                <h3 className="font-semibold text-lg mb-2">Person Details</h3>
                
                <div className="flex items-center gap-4 mb-3">
                  {data.person.imageUrl ? (
                    <img 
                      src={data.person.imageUrl} 
                      alt={data.person.name} 
                      className="w-20 h-20 rounded-full object-cover border-4 border-white shadow-lg"
                      onError={() => console.error("Failed to load image")}
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-gray-200 flex items-center justify-center">
                      <ImageIcon size={24} className="text-gray-400" />
                    </div>
                  )}
                  <div>
                    <p className="font-medium">{data.person.name}</p>
                    <p className="text-sm text-gray-600">Age: {data.person.age}</p>
                  </div>
                </div>
                
                <p className="mb-2">
                  <strong>Status:</strong> 
                  <span className={`ml-2 px-2 py-1 rounded text-xs ${
                    data.person.status === 'missing' ? 'bg-red-100 text-red-800' :
                    data.person.status === 'sighted' ? 'bg-yellow-100 text-yellow-800' :
                    data.person.status === 'found' ? 'bg-green-100 text-green-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {data.person.status}
                  </span>
                </p>
                
                {data.person.missing_date && (
                  <p><strong>Missing Since:</strong> {new Date(data.person.missing_date).toLocaleDateString()}</p>
                )}
                {data.person.missing_place && (
                  <p><strong>Last Seen At:</strong> {data.person.missing_place}</p>
                )}
                {data.person.characteristics && (
                  <p><strong>Characteristics:</strong> {data.person.characteristics}</p>
                )}
                
                <div className="mt-3">
                  <button 
                    onClick={() => setShowHistory(!showHistory)}
                    className="flex items-center text-sm text-[#A294F9] hover:underline"
                  >
                    {showHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    <span className="ml-1">Sighting History ({sightingsHistory.length})</span>
                  </button>
                  
                  {showHistory && (
                    <div className="mt-2 space-y-3 max-h-96 overflow-y-auto">
                      {sightingsHistory.length > 0 ? (
                        sightingsHistory.map((sighting, index) => (
                          <div key={sighting._id || index} className="p-3 bg-white rounded-lg border border-gray-200 shadow-sm">
                            <div className="flex flex-col md:flex-row gap-4">
                              <div className="flex-1">
                                <div className="flex items-center mb-1">
                                  <Clock className="mr-2 text-gray-500" size={14} />
                                  <span className="font-medium text-gray-700">
                                    {formatTimestamp(sighting.timestamp)}
                                  </span>
                                </div>
                                
                                <div className="space-y-1">
                                  <p>
                                    <strong className="text-gray-700">Location:</strong> 
                                    <span className="ml-1">{sighting.location}</span>
                                  </p>
                                  
                                  {sighting.lastseen_person_name && (
                                    <p>
                                      <strong className="text-gray-700">Reported By:</strong> 
                                      <span className="ml-1">{sighting.lastseen_person_name}</span>
                                    </p>
                                  )}
                                  
                                  {sighting.details && (
                                    <p>
                                      <strong className="text-gray-700">Details:</strong> 
                                      <span className="ml-1">{sighting.details}</span>
                                    </p>
                                  )}
                                  
                                  {sighting.lastseen_person_contact && (
                                    <p className="flex items-center">
                                      <Phone className="mr-2 text-gray-500" size={14} />
                                      <strong className="text-gray-700">Contact:</strong> 
                                      <span className="ml-1">{sighting.lastseen_person_contact}</span>
                                    </p>
                                  )}
                                </div>
                              </div>
                              
                              <div className="w-full md:w-48 h-32 border border-gray-200 rounded overflow-hidden">
                                <MapComponent 
                                  center={{ lat: sighting.latitude, lng: sighting.longitude }} 
                                  zoom={14}
                                  interactive={false}
                                  markerPosition={{ lat: sighting.latitude, lng: sighting.longitude }}
                                />
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="p-3 text-center text-gray-500">
                          No sighting history available
                        </div>
                      )}
                    </div>
                  )}
                </div>
                
                <div className="mt-4 p-3 bg-green-50 rounded-lg border border-green-100">
                  <h4 className="font-medium text-green-800 mb-2">Original Reporter Contact</h4>
                  <div className="space-y-1">
                    {data.person.reporter_email && (
                      <p className="flex items-center">
                        <Mail className="mr-2 text-green-600" size={14} /> 
                        <span>{data.person.reporter_email}</span>
                      </p>
                    )}
                    {data.person.contact_number && (
                      <p className="flex items-center">
                        <Phone className="mr-2 text-green-600" size={14} /> 
                        <span>{data.person.contact_number}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Report Form */}
            {showReportForm && (
              <div className="mt-4 p-3 md:p-4 bg-gray-50 rounded-lg">
                <h4 className="text-lg font-semibold mb-2">Report Sighting Details</h4>
                
                <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden" style={{ height: '400px' }}>
                  <MapComponent onLocationSelect={handleLocationSelect} />
                </div>
                
                <div className="p-2 bg-gray-50 text-sm text-center">
                  {location.address ? (
                    <><strong>Selected Location:</strong> {location.address}</>
                  ) : (
                    'Click on map to select location'
                  )}
                </div>

                {location.latitude && (
                  <div className="mb-4 p-3 bg-blue-50 rounded">
                    <h4 className="font-medium mb-2">Location Details</h4>
                    <p><strong>Address:</strong> {location.address || 'Not specified'}</p>
                    <p><strong>Coordinates:</strong> 
                      {parseFloat(location.latitude).toFixed(6)}, {parseFloat(location.longitude).toFixed(6)}
                    </p>
                  </div>
                )}
                
                <div className="space-y-2 md:space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={lastseenName}
                      onChange={(e) => setLastseenName(e.target.value)}
                      className="w-full px-2 py-1 md:px-3 md:py-2 border rounded-md"
                      placeholder="Your name"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Your Contact
                    </label>
                    <input
                      type="text"
                      value={lastseenContact}
                      onChange={(e) => setLastseenContact(e.target.value)}
                      className="w-full px-2 py-1 md:px-3 md:py-2 border rounded-md"
                      placeholder="Your phone or email"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Additional Details
                    </label>
                    <textarea
                      value={sightingDetails}
                      onChange={(e) => setSightingDetails(e.target.value)}
                      className="w-full px-2 py-1 md:px-3 md:py-2 border rounded-md"
                      rows="3"
                      placeholder="Any additional details about the sighting..."
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      onClick={handleReportSighting}
                      disabled={isLoading || !lastseenName || !lastseenContact || !location.latitude}
                      className="px-3 py-1 md:px-4 md:py-2 bg-[#A294F9] text-white rounded-md hover:bg-indigo-700 disabled:bg-gray-400"
                    >
                      {isLoading ? 'Submitting...' : 'Submit Report'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default SearchPortal;