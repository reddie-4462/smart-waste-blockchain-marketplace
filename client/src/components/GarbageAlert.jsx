import React, { useState, useEffect } from 'react';
import styles from './Dashboard.module.css';
import { API_URL } from '../config';

const GarbageAlert = () => {
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [wasteDetails, setWasteDetails] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [aggregatorEmail, setAggregatorEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [myRequests, setMyRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);

  const formatPickupDate = (scheduledTime) => {
    if (!scheduledTime) return null;
    try {
      const d = new Date(scheduledTime);
      if (isNaN(d.getTime())) return scheduledTime;
      return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return scheduledTime;
    }
  };

  const fetchMyRequests = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    setRequestsLoading(true);
    try {
      const resp = await fetch(`${API_URL}/pickup-requests`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        setMyRequests(data.requests || []);
      }
    } catch {
      setMyRequests([]);
    } finally {
      setRequestsLoading(false);
    }
  };

  useEffect(() => {
    fetchMyRequests();
  }, [message]);

  const [locationLoading, setLocationLoading] = useState(false);

  const handleUseCurrentLocation = () => {
    setError('');
    setLocationLoading(true);
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      setLocationLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setLatitude(lat.toString());
        setLongitude(lng.toString());
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
            { headers: { 'Accept-Language': 'en' } }
          );
          const data = await resp.json();
          setAddress(data?.display_name || `${lat}, ${lng}`);
        } catch {
          setAddress(`${lat}, ${lng}`);
        } finally {
          setLocationLoading(false);
        }
      },
      (err) => {
        setError('Could not get location. Please enable location access and try again.');
        setLocationLoading(false);
      }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!aggregatorEmail?.trim() || !aggregatorEmail.includes('@')) {
      setError('Please enter a valid aggregator email.');
      return;
    }
    if (!address.trim() || !latitude || !longitude) {
      setError('Please use "Use Current Location" to set your pickup location.');
      return;
    }
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const googleUserRaw = localStorage.getItem('googleUser');
      const googleEmail = googleUserRaw ? JSON.parse(googleUserRaw).email : null;
      const payload = {
        address,
        note: note || undefined,
        email: googleEmail || undefined,
        recipient_email: aggregatorEmail.trim(),
        waste_details: wasteDetails?.trim() || undefined,
        latitude: latitude ? parseFloat(latitude) : undefined,
        longitude: longitude ? parseFloat(longitude) : undefined,
      };
      const resp = await fetch(`${API_URL}/alerts/garbage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.detail || 'Failed to send alert');
      }
      setMessage('Pickup request created. Aggregators will be notified.');
      setAddress('');
      setNote('');
      setWasteDetails('');
      setLatitude('');
      setLongitude('');
      setAggregatorEmail('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.sectionContent}>
      <h2>Garbage Alert</h2>
      <p>Use your current location and send a pickup alert to your aggregator.</p>
      {error && <div className={styles.logoutBtn} style={{ background: 'rgba(255,87,87,0.2)', color: '#ff5f5f' }}>{error}</div>}
      {message && <div className={styles.welcomeCard} style={{ color: '#22c55e' }}>{message}</div>}

      <form onSubmit={handleSubmit} className={styles.settingsGroup}>
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', color: '#cbd5e1', marginBottom: '0.5rem' }}>Aggregator Email <span style={{ color: '#ef4444' }}>*</span></label>
          <input
            type="email"
            value={aggregatorEmail}
            onChange={(e) => setAggregatorEmail(e.target.value)}
            placeholder="aggregator@example.com"
            required
            style={{
              width: '100%',
              padding: '0.75rem',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(15,23,42,0.6)',
              color: '#fff'
            }}
          />
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', color: '#cbd5e1', marginBottom: '0.5rem' }}>Pickup Location</label>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={handleUseCurrentLocation}
            disabled={locationLoading}
            style={{ marginBottom: '0.5rem' }}
          >
            {locationLoading ? 'Getting location...' : '📍 Use Current Location'}
          </button>
          {address && (
            <div style={{
              padding: '0.75rem',
              borderRadius: '8px',
              border: '1px solid rgba(34, 197, 94, 0.3)',
              background: 'rgba(34, 197, 94, 0.1)',
              color: '#22c55e',
              fontSize: '0.9rem'
            }}>
              {address}
              {latitude && longitude && (
                <p style={{ margin: '0.25rem 0 0', color: '#94a3b8', fontSize: '0.85rem' }}>
                  Coordinates: {latitude}, {longitude}
                </p>
              )}
            </div>
          )}
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', color: '#cbd5e1', marginBottom: '0.5rem' }}>Waste Details (optional)</label>
          <input
            type="text"
            value={wasteDetails}
            onChange={(e) => setWasteDetails(e.target.value)}
            placeholder="e.g., Paper, Plastic, Mixed (2 bags)"
            style={{
              width: '100%',
              padding: '0.75rem',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(15,23,42,0.6)',
              color: '#fff'
            }}
          />
        </div>
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', color: '#cbd5e1', marginBottom: '0.5rem' }}>Note (optional)</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Any additional info (e.g., preferred time, access instructions)..."
            style={{
              width: '100%',
              padding: '0.75rem',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(15,23,42,0.6)',
              color: '#fff'
            }}
          />
        </div>
        <button
          type="submit"
          className={styles.primaryBtn}
          disabled={loading}
        >
          {loading ? 'Sending...' : 'Create Pickup Request'}
        </button>
      </form>

      <h3 style={{ marginTop: '2rem', color: '#cbd5e1' }}>My Pickup Requests</h3>
      <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginTop: '0.25rem' }}>
        View status and pickup date for each request. Once the aggregator schedules, the pickup date will appear here.
      </p>
      {requestsLoading && <p style={{ color: '#94a3b8' }}>Loading...</p>}
      {!requestsLoading && myRequests.length === 0 && (
        <p style={{ color: '#94a3b8' }}>No pickup requests yet.</p>
      )}
      {!requestsLoading && myRequests.length > 0 && (
        <div className={styles.statsGrid} style={{ marginTop: '1rem' }}>
          {myRequests.map((r) => (
            <div key={r.id} className={styles.statCard}>
              <p style={{ color: '#94a3b8', margin: 0 }}>{r.address}</p>
              {r.waste_details && <p style={{ color: '#cbd5e1', fontSize: '0.9rem' }}>{r.waste_details}</p>}
              <p style={{ color: r.status === 'Completed' ? '#22c55e' : r.status === 'Rejected' ? '#ef4444' : '#fbbf24', fontWeight: 600 }}>
                Status: {r.status}
              </p>
              {r.scheduled_time && (
                <p style={{ color: '#22c55e', fontSize: '0.95rem', fontWeight: 500 }}>
                  Pickup date: {formatPickupDate(r.scheduled_time)}
                </p>
              )}
              {r.aggregator_email && (
                <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>Aggregator: {r.aggregator_email}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default GarbageAlert;
