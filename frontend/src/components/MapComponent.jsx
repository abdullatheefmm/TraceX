// src/components/MapComponent.js
import React, { useState, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';

// Set default icon for markers
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl,
  iconUrl,
  shadowUrl,
});

const MapComponent = ({ onLocationSelect }) => {
  const [position, setPosition] = useState([19.0699797, 72.8397202]); // Default center position
  const [address, setAddress] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Function to get address from coordinates using Nominatim API
  const getAddress = async (lat, lng) => {
    setIsLoading(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
      );
      const data = await response.json();
      if (data.address) {
        const { road, suburb, city, state, country } = data.address;
        const addressParts = [road, suburb, city, state, country].filter(Boolean);
        setAddress(addressParts.join(', '));
      } else {
        setAddress('Address not found');
      }
    } catch (error) {
      console.error('Error fetching address:', error);
      setAddress('Could not fetch address');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMarkerDrag = async (e) => {
    const marker = e.target;
    const { lat, lng } = marker.getLatLng();
    setPosition([lat, lng]);
    await getAddress(lat, lng);
    onLocationSelect(lat, lng, address); // Pass address along with coordinates
  };

  useEffect(() => {
    // Get initial address for default position
    getAddress(position[0], position[1]);
  }, []);

  return (
    <div className="map-container">
      <MapContainer 
        center={position} 
        zoom={12} 
        style={{ height: '400px', width: '100%', marginBottom: '10px' }}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <Marker 
          position={position} 
          draggable 
          eventHandlers={{
            dragend: handleMarkerDrag
          }}
        >
          <Popup>
            <div>
              <strong>Location:</strong> {isLoading ? 'Loading...' : address || 'Unknown'}
              <br />
              <strong>Latitude:</strong> {position[0].toFixed(6)}
              <br />
              <strong>Longitude:</strong> {position[1].toFixed(6)}
            </div>
          </Popup>
        </Marker>
      </MapContainer>
      
      <div className="location-info bg-gray-100 p-3 rounded">
        <h4 className="font-bold text-[#A294F9] mb-2">Selected Location:</h4>
        {isLoading ? (
          <p>Loading address...</p>
        ) : (
          <>
            <p><strong>Address:</strong> {address || 'Not available'}</p>
            <p><strong>Coordinates:</strong> {position[0].toFixed(6)}, {position[1].toFixed(6)}</p>
          </>
        )}
      </div>
    </div>
  );
};

MapComponent.propTypes = {
  onLocationSelect: PropTypes.func.isRequired,
};

export default MapComponent;