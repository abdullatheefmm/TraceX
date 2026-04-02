import React, { useState, useRef, useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle } from "react-leaflet";
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default marker icon
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Reverse geocoding function to get place names
const getLocationName = async (lat, lng) => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`
    );
    const data = await response.json();
    
    if (data.error) {
      return "Unknown location";
    }
    
    // Try to get the most specific name available
    return data.display_name.split(",")[0] || 
           data.address?.neighbourhood || 
           data.address?.suburb || 
           data.address?.village || 
           data.address?.town || 
           data.address?.city || 
           "Nearby area";
  } catch (error) {
    console.error("Geocoding error:", error);
    return "Location unavailable";
  }
};

// Movement speed calculations
const calculateSpeeds = (age, gender, movementType) => {
  gender = gender.toLowerCase();
  let speed, description;

  if (movementType === "walking") {
    if (age < 13) {
      speed = gender === "male" ? 3.5 : 3.0;
      description = "Child walking pace";
    } else if (age < 20) {
      speed = gender === "male" ? 5.0 : 4.5;
      description = "Teenager walking pace";
    } else if (age < 40) {
      speed = gender === "male" ? 5.5 : 5.0;
      description = "Adult walking pace";
    } else if (age < 60) {
      speed = gender === "male" ? 5.0 : 4.5;
      description = "Middle-aged walking pace";
    } else if (age < 80) {
      speed = gender === "male" ? 4.0 : 3.5;
      description = "Senior walking pace";
    } else {
      speed = gender === "male" ? 3.5 : 3.0;
      description = "Elderly walking pace";
    }
  } 
  else if (movementType === "running") {
    const walkSpeed = calculateSpeeds(age, gender, "walking").speed;
    speed = walkSpeed * 1.8;
    description = `Running pace (based on ${walkSpeed} km/h walking speed)`;
  }
  else if (movementType === "vehicle") {
    speed = 40;
    description = "Average vehicle speed (urban/rural mix)";
  }

  return { speed, description };
};

const calculateZones = async (lat, lng, minutes, age, gender) => {
  const movementTypes = [
    { type: "walking", probability: 0.8, color: "#ff0000", label: "Walking Zone" },
    { type: "running", probability: 0.5, color: "#ffa500", label: "Running Zone" },
    { type: "vehicle", probability: 0.3, color: "#0000ff", label: "Vehicle Zone" }
  ];

  const zones = [];
  
  for (const movement of movementTypes) {
    const { speed, description } = calculateSpeeds(age, gender, movement.type);
    const hours = Math.max(minutes / 60, 0.1);
    const maxRadius = movement.type === "vehicle" ? 100000 : 50000;
    const radius = Math.min(Math.max(speed * hours * 1000, 500), maxRadius);
    const area = (Math.PI * Math.pow(radius/1000, 2)).toFixed(2);

    const boundary = {
      north: { lat: lat + (radius / 111320), lng: lng },
      south: { lat: lat - (radius / 111320), lng: lng },
      east: { lat: lat, lng: lng + (radius / (111320 * Math.cos(lat * Math.PI / 180))) },
      west: { lat: lat, lng: lng - (radius / (111320 * Math.cos(lat * Math.PI / 180))) }
    };

    // Get location names for boundaries
    const boundaryNames = {
      north: await getLocationName(boundary.north.lat, boundary.north.lng),
      south: await getLocationName(boundary.south.lat, boundary.south.lng),
      east: await getLocationName(boundary.east.lat, boundary.east.lng),
      west: await getLocationName(boundary.west.lat, boundary.west.lng)
    };

    zones.push({
      lat,
      lng,
      radius,
      probability: movement.probability,
      color: movement.color,
      label: movement.label,
      speed,
      description,
      area,
      movementType: movement.type,
      boundary,
      boundaryNames,
      boundaryDistance: (radius / 1000).toFixed(1) + " km"
    });
  }

  return zones;
};

const InfoCard = ({ title, value, description, color }) => (
  <div className={`p-4 rounded-lg border-l-4 ${color} bg-white bg-opacity-20 backdrop-blur-sm`}>
    <h4 className="font-bold text-sm uppercase tracking-wider">{title}</h4>
    <p className="text-2xl font-bold my-2">{value}</p>
    {description && <p className="text-sm opacity-80">{description}</p>}
  </div>
);

const DraggableMarker = ({ center, setPosition }) => {
  const [draggable, setDraggable] = useState(true);
  const markerRef = useRef(null);

  const eventHandlers = {
    dragend() {
      const marker = markerRef.current;
      if (marker != null) {
        const newPos = marker.getLatLng();
        setPosition([newPos.lat, newPos.lng]);
      }
    },
  };

  return (
    <Marker
      draggable={draggable}
      eventHandlers={eventHandlers}
      position={center}
      ref={markerRef}>
      <Popup minWidth={90}>
        <span>Drag me to adjust location</span>
      </Popup>
    </Marker>
  );
};

const MissingPersonMap = () => {
  const [position, setPosition] = useState([19.0760, 72.8777]);
  const [lastSeen, setLastSeen] = useState({ 
    timeElapsed: 60,
    age: 25, 
    gender: "Male",
    lastSeenTime: new Date().toISOString().slice(0, 16)
  });
  
  const [probabilityZones, setProbabilityZones] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.flyTo(position);
    }
  }, [position]);

  const handleSearch = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      if (lastSeen.timeElapsed <= 0) throw new Error("Time elapsed must be positive");
      if (lastSeen.age <= 0 || lastSeen.age > 120) throw new Error("Age must be 1-120");

      const zones = await calculateZones(
        position[0],
        position[1],
        lastSeen.timeElapsed,
        lastSeen.age,
        lastSeen.gender
      );
      
      setProbabilityZones(zones);
    } catch (error) {
      console.error("Calculation error:", error);
      setError(error.message);
      setProbabilityZones([]);
    } finally {
      setIsLoading(false);
    }
  };

  const getMapZoom = () => {
    if (probabilityZones.length === 0) return 13;
    const maxRadius = Math.max(...probabilityZones.map(z => z.radius));
    return Math.max(10, 14 - Math.log(maxRadius / 500) / Math.log(2));
  };

  const totalSearchArea = probabilityZones.reduce((sum, zone) => sum + parseFloat(zone.area), 0).toFixed(2);

  return (
    <div className="text-[#A294F9] p-6 bg-gradient-to-b from-[#CDC1FF] min-h-screen">
      <h2 className="text-3xl font-bold mb-6 text-center">Missing Person Search Zones</h2>

      <div className="bg-white bg-opacity-20 p-6 rounded-lg shadow-lg backdrop-blur-sm mb-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="font-semibold text-lg">Current Location</h3>
            
            <div className="bg-white p-4 rounded-lg shadow">
              <p className="font-medium">Drag the pin on the map to set location</p>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <div>
                  <p className="text-sm text-gray-600">Latitude:</p>
                  <p className="font-mono">{position[0].toFixed(6)}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Longitude:</p>
                  <p className="font-mono">{position[1].toFixed(6)}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col">
              <label className="font-medium mb-1">Last Seen Time:</label>
              <input 
                className="border-2 border-[#A294F9] p-2 rounded-md text-black focus:ring-2 focus:ring-[#8b7dfb]"
                type="datetime-local" 
                value={lastSeen.lastSeenTime} 
                onChange={(e) => setLastSeen(prev => ({ ...prev, lastSeenTime: e.target.value }))}
              />
            </div>

            <div className="flex flex-col">
              <label className="font-medium mb-1">Time Elapsed (minutes):</label>
              <input 
                className="border-2 border-[#A294F9] p-2 rounded-md text-black focus:ring-2 focus:ring-[#8b7dfb]"
                type="number" 
                value={lastSeen.timeElapsed} 
                onChange={(e) => setLastSeen(prev => ({ ...prev, timeElapsed: parseInt(e.target.value) || 0 }))}
                min="1"
                placeholder="Minutes since last seen"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-semibold text-lg">Person Details</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col">
                <label className="font-medium mb-1">Age:</label>
                <input 
                  className="border-2 border-[#A294F9] p-2 rounded-md text-black focus:ring-2 focus:ring-[#8b7dfb]"
                  type="number" 
                  value={lastSeen.age} 
                  onChange={(e) => setLastSeen(prev => ({ ...prev, age: parseInt(e.target.value) || 0 }))}
                  min="1"
                  max="120"
                  placeholder="Estimated age"
                />
              </div>

              <div className="flex flex-col">
                <label className="font-medium mb-1">Gender:</label>
                <select 
                  className="border-2 border-[#A294F9] p-2 rounded-md text-black focus:ring-2 focus:ring-[#8b7dfb]"
                  value={lastSeen.gender}
                  onChange={(e) => setLastSeen(prev => ({ ...prev, gender: e.target.value }))}
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center mt-6">
          <button 
            className="bg-[#A294F9] hover:bg-[#8b7dfb] text-white font-bold py-3 px-8 rounded-lg transition-all duration-300 transform hover:scale-105 disabled:opacity-50 shadow-lg"
            onClick={handleSearch}
            disabled={isLoading}
          >
            {isLoading ? (
              <span className="flex items-center">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Calculating Search Zones...
              </span>
            ) : (
              <span className="flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
                </svg>
                Calculate Search Zones
              </span>
            )}
          </button>
          
          {error && (
            <div className="mt-4 p-3 bg-red-100 border-l-4 border-red-500 text-red-700 rounded">
              <p>{error}</p>
            </div>
          )}
        </div>
      </div>

      {probabilityZones.length > 0 && (
        <div className="mb-8">
          <h3 className="text-2xl font-bold mb-4">Search Zone Analysis</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <InfoCard 
              title="Total Search Area" 
              value={`${totalSearchArea} km²`} 
              description="Combined area of all probability zones"
              color="border-blue-500"
            />
            <InfoCard 
              title="Time Elapsed" 
              value={`${lastSeen.timeElapsed} mins`} 
              description={`Since ${new Date(lastSeen.lastSeenTime).toLocaleString()}`}
              color="border-purple-500"
            />
            <InfoCard 
              title="Age/Gender" 
              value={`${lastSeen.age}/${lastSeen.gender}`} 
              description="Used for speed calculations"
              color="border-green-500"
            />
          </div>

          <div className="bg-white bg-opacity-20 p-6 rounded-lg backdrop-blur-sm mb-6">
            <h4 className="text-xl font-semibold mb-4">Zone Boundaries</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {probabilityZones[0]?.boundaryNames && (
                <>
                  <div className="bg-white p-3 rounded shadow">
                    <h5 className="font-bold mb-2">North Boundary</h5>
                    <p className="font-semibold">{probabilityZones[0].boundaryNames.north}</p>
                    <p className="text-sm text-gray-600">{probabilityZones[0].boundaryDistance} from center</p>
                  </div>
                  <div className="bg-white p-3 rounded shadow">
                    <h5 className="font-bold mb-2">South Boundary</h5>
                    <p className="font-semibold">{probabilityZones[0].boundaryNames.south}</p>
                    <p className="text-sm text-gray-600">{probabilityZones[0].boundaryDistance} from center</p>
                  </div>
                  <div className="bg-white p-3 rounded shadow">
                    <h5 className="font-bold mb-2">East Boundary</h5>
                    <p className="font-semibold">{probabilityZones[0].boundaryNames.east}</p>
                    <p className="text-sm text-gray-600">{probabilityZones[0].boundaryDistance} from center</p>
                  </div>
                  <div className="bg-white p-3 rounded shadow">
                    <h5 className="font-bold mb-2">West Boundary</h5>
                    <p className="font-semibold">{probabilityZones[0].boundaryNames.west}</p>
                    <p className="text-sm text-gray-600">{probabilityZones[0].boundaryDistance} from center</p>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="bg-white bg-opacity-20 p-6 rounded-lg backdrop-blur-sm">
            <h4 className="text-xl font-semibold mb-4">Zone Details</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {probabilityZones.map((zone, index) => (
                <div key={index} className="bg-white p-4 rounded-lg shadow">
                  <div className="flex items-center mb-3">
                    <div 
                      className="w-4 h-4 rounded-full mr-2" 
                      style={{ backgroundColor: zone.color }}
                    ></div>
                    <h5 className="font-bold text-lg">{zone.label}</h5>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-sm text-gray-600">Probability</p>
                      <p className="font-semibold">{Math.round(zone.probability * 100)}%</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Radius</p>
                      <p className="font-semibold">{zone.boundaryDistance}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Area</p>
                      <p className="font-semibold">{zone.area} km²</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Speed</p>
                      <p className="font-semibold">{zone.speed.toFixed(1)} km/h</p>
                    </div>
                  </div>
                  
                  <div className="mt-3">
                    <p className="text-sm text-gray-600">Movement Type</p>
                    <p className="font-medium capitalize">{zone.movementType}</p>
                    <p className="text-xs text-gray-500 mt-1">{zone.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="mt-8 bg-white p-4 rounded-lg shadow-xl">
        <h3 className="text-xl font-semibold mb-4">Search Zones Visualization</h3>
        
        <div className="flex justify-between items-center mb-4">
          <div>
            {probabilityZones.length > 0 && (
              <div className="flex items-center space-x-4">
                <div className="flex items-center">
                  <div className="w-3 h-3 rounded-full bg-red-500 mr-1"></div>
                  <span className="text-sm">Walking Zone</span>
                </div>
                <div className="flex items-center">
                  <div className="w-3 h-3 rounded-full bg-orange-500 mr-1"></div>
                  <span className="text-sm">Running Zone</span>
                </div>
                <div className="flex items-center">
                  <div className="w-3 h-3 rounded-full bg-blue-500 mr-1"></div>
                  <span className="text-sm">Vehicle Zone</span>
                </div>
              </div>
            )}
          </div>
          <div className="text-sm text-gray-600">
            {probabilityZones.length > 0 ? (
              <span>Total search area: {totalSearchArea} km²</span>
            ) : (
              <span>Drag the pin and click search to generate zones</span>
            )}
          </div>
        </div>

        <div className="border-2 border-gray-200 rounded-lg overflow-hidden" style={{ height: "600px", width: "100%" }}>
          <MapContainer 
            center={position}
            zoom={13}
            style={{ height: "100%", width: "100%" }}
            scrollWheelZoom={true}
            ref={mapRef}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            
            <DraggableMarker center={position} setPosition={setPosition} />
            
            {probabilityZones.map((zone, index) => (
              <Circle 
                key={index}
                center={[zone.lat, zone.lng]}
                radius={zone.radius}
                pathOptions={{
                  color: zone.color,
                  fillColor: zone.color,
                  fillOpacity: 0.25,
                  weight: 2
                }}
              >
                <Popup className="font-medium min-w-[300px]">
                  <div className="space-y-2">
                    <div className="font-bold text-lg">{zone.label}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-sm text-gray-600">Probability:</span>
                        <span className="block font-semibold">{Math.round(zone.probability * 100)}%</span>
                      </div>
                      <div>
                        <span className="text-sm text-gray-600">Radius:</span>
                        <span className="block font-semibold">{zone.boundaryDistance}</span>
                      </div>
                      <div>
                        <span className="text-sm text-gray-600">Area:</span>
                        <span className="block font-semibold">{zone.area} km²</span>
                      </div>
                      <div>
                        <span className="text-sm text-gray-600">Speed:</span>
                        <span className="block font-semibold">{zone.speed.toFixed(1)} km/h</span>
                      </div>
                    </div>
                    <div className="mt-2 text-sm">
                      <p className="font-semibold">Movement Type:</p>
                      <p className="capitalize">{zone.movementType}</p>
                      <p className="mt-1">{zone.description}</p>
                    </div>
                    <div className="mt-2 text-sm">
                      <p className="font-semibold">Boundary Locations:</p>
                      <p>North: {zone.boundaryNames?.north}</p>
                      <p>South: {zone.boundaryNames?.south}</p>
                      <p>East: {zone.boundaryNames?.east}</p>
                      <p>West: {zone.boundaryNames?.west}</p>
                    </div>
                  </div>
                </Popup>
              </Circle>
            ))}
          </MapContainer>
        </div>

        {probabilityZones.length > 0 && (
          <div className="mt-6 p-4 bg-blue-50 rounded-lg">
            <h4 className="font-semibold text-lg mb-2">Search Recommendations</h4>
            <ul className="list-disc pl-5 space-y-1">
              <li>Focus first on the <span className="font-semibold">red zone (walking)</span> as highest probability</li>
              <li>Coordinate search teams to cover approximately <span className="font-semibold">{totalSearchArea} km²</span></li>
              <li>Check major roads and highways in the <span className="font-semibold">blue vehicle zone</span></li>
              <li>Prioritize populated areas within all zones</li>
              <li>Expand search if initial efforts are unsuccessful</li>
            </ul>
          </div>
        )}
      </div>

      <div className="mt-8 text-center text-sm text-gray-600">
        <p>Note: Search zones are estimates based on movement patterns and elapsed time.</p>
        <p>Actual search should consider terrain, transportation options, and other local factors.</p>
      </div>
    </div>
  );
};

export default MissingPersonMap;