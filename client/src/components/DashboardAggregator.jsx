import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MdDashboard, MdAssignment, MdPriceChange, MdSettings, MdLogout, MdShoppingCart, MdScanner } from 'react-icons/md';
import styles from './Dashboard.module.css';
import SellGarbage from './SellGarbage';
import { API_URL, STREAMLIT_URL } from '../config';

const PickupRequestCard = ({ request: a, apiUrl, token, onUpdate }) => {
  const [scheduledTime, setScheduledTime] = useState('');
  const [updating, setUpdating] = useState(false);
  const handleSchedule = async () => {
    if (!scheduledTime.trim()) { alert('Enter date and time'); return; }
    setUpdating(true);
    try {
      const resp = await fetch(`${apiUrl}/aggregators/alerts/${a.id}/schedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token()}` },
        body: JSON.stringify({ scheduled_time: scheduledTime })
      });
      if (!resp.ok) throw new Error((await resp.json()).detail);
      onUpdate();
    } catch (err) {
      alert(err.message);
    } finally {
      setUpdating(false);
    }
  };
  const handleStatusUpdate = async (status) => {
    setUpdating(true);
    try {
      const resp = await fetch(`${apiUrl}/aggregators/alerts/${a.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token()}` },
        body: JSON.stringify({ status })
      });
      if (!resp.ok) throw new Error((await resp.json()).detail);
      onUpdate();
    } catch (err) {
      alert(err.message);
    } finally {
      setUpdating(false);
    }
  };
  const handleComplete = async () => {
    setUpdating(true);
    try {
      const resp = await fetch(`${apiUrl}/aggregators/alerts/${a.id}/resolve`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token()}` }
      });
      if (!resp.ok) throw new Error((await resp.json()).detail);
      onUpdate();
    } catch (err) {
      alert(err.message);
    } finally {
      setUpdating(false);
    }
  };
  return (
    <div className={styles.statCard}>
      <p style={{ fontWeight: 600, color: '#cbd5e1' }}>{a.address}</p>
      {a.waste_details && <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>{a.waste_details}</p>}
      {a.note && <p style={{ color: '#94a3b8' }}>{a.note}</p>}
      <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>From: {a.email}</p>
      <p style={{ color: '#fbbf24', fontWeight: 600 }}>Status: {a.status}</p>
      {a.scheduled_time && <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>Scheduled: {a.scheduled_time}</p>}
      {a.status === 'Accepted' && (
        <div style={{ marginTop: '0.75rem' }}>
          <input
            type="datetime-local"
            value={scheduledTime}
            onChange={(e) => setScheduledTime(e.target.value)}
            style={{ padding: '0.5rem', borderRadius: '6px', marginRight: '0.5rem', background: 'rgba(15,23,42,0.6)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)' }}
          />
          <button className={styles.primaryBtn} disabled={updating} onClick={handleSchedule}>Schedule</button>
        </div>
      )}
      {['Scheduled', 'EnRoute', 'Arrived', 'Collected'].includes(a.status) && (
        <div style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {a.status !== 'EnRoute' && <button className={styles.primaryBtn} disabled={updating} onClick={() => handleStatusUpdate('EnRoute')}>En Route</button>}
          {a.status !== 'Arrived' && <button className={styles.primaryBtn} disabled={updating} onClick={() => handleStatusUpdate('Arrived')}>Arrived</button>}
          {a.status !== 'Collected' && <button className={styles.primaryBtn} disabled={updating} onClick={() => handleStatusUpdate('Collected')}>Collected</button>}
          <button className={styles.primaryBtn} disabled={updating} onClick={handleComplete}>Mark Completed</button>
        </div>
      )}
      {a.status === 'Completed' && <p style={{ color: '#22c55e' }}>✓ Completed</p>}
    </div>
  );
};

const DashboardAggregator = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeSection, setActiveSection] = useState('overview');
  const [alerts, setAlerts] = useState({ pending: [], mine: [] });
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [refreshRequests, setRefreshRequests] = useState(0);
  const [cartItems, setCartItems] = useState([]);
  const [form, setForm] = useState({ item_type: '', quantity: '', unit_price: '', description: '', photo: '' });
  const [myListings, setMyListings] = useState([]);
  const [listingBids, setListingBids] = useState({}); // listingId -> bids[]
  const [expandedListing, setExpandedListing] = useState(null); // id of listing currently viewing bids for
  const [stats, setStats] = useState({ total_revenue: 0, sold_count: 0, available_listings: 0, sold_listings: 0 });
  const navigate = useNavigate();

  useEffect(() => {
    const fetchUserData = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        navigate('/login');
        return;
      }
      try {
        const response = await fetch(`${API_URL}/users/me`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Failed to fetch user data');
        const me = await response.json();
        setUser(me);
        if (me.role !== 'aggregator') {
          navigate('/dashboard');
          return;
        }
      } catch {
        localStorage.removeItem('token');
        navigate('/login');
      } finally {
        setLoading(false);
      }
    };
    fetchUserData();
  }, [navigate]);

  useEffect(() => {
    const fetchAlerts = async () => {
      if (activeSection !== 'requests') return;
      setAlertsLoading(true);
      try {
        const token = localStorage.getItem('token');
        const [pendingResp, myResp] = await Promise.all([
          fetch(`${API_URL}/aggregators/alerts?status=Requested`, { headers: { 'Authorization': `Bearer ${token}` } }),
          fetch(`${API_URL}/aggregators/alerts?mine=1`, { headers: { 'Authorization': `Bearer ${token}` } })
        ]);
        const pendingData = await pendingResp.json();
        const myData = await myResp.json();
        if (!pendingResp.ok) throw new Error(pendingData.detail || 'Failed to load');
        setAlerts({ pending: pendingData.alerts || [], mine: myData.alerts || [] });
      } catch {
        setAlerts({ pending: [], mine: [] });
      } finally {
        setAlertsLoading(false);
      }
    };
    fetchAlerts();
  }, [activeSection, refreshRequests]);

  const fetchMyListings = async () => {
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/market/listings/mine`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        setMyListings(data.listings || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchStats = async () => {
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/aggregators/stats`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        setStats({
          total_revenue: Number(data.total_revenue || 0),
          sold_count: Number(data.sold_count || 0),
          available_listings: Number(data.available_listings || 0),
          sold_listings: Number(data.sold_listings || 0)
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchBids = async (listingId) => {
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/market/listings/${listingId}/bids`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        setListingBids(prev => ({ ...prev, [listingId]: data.bids || [] }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAcceptBid = async (listingId, bidId) => {
    if (!confirm("Are you sure you want to accept this bid? This will sell the item.")) return;
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/market/listings/${listingId}/bids/${bidId}/accept`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        alert("Bid accepted! Item sold.");
        fetchMyListings(); // Refresh listings to show sold status
        fetchBids(listingId); // Refresh bids
        fetchStats(); // Refresh revenue and collections
      } else {
        alert("Failed to accept bid");
      }
    } catch (err) {
      console.error(err);
      alert("Error accepting bid");
    }
  };

  const handleRejectBid = async (listingId, bidId) => {
    if (!confirm("Reject this bid?")) return;
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/market/listings/${listingId}/bids/${bidId}/reject`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        fetchBids(listingId); // Refresh bids
      } else {
        const data = await resp.json().catch(() => ({}));
        alert(data.detail || "Failed to reject bid");
      }
    } catch (err) {
      console.error(err);
      alert("Error rejecting bid");
    }
  };

  useEffect(() => {
    if (activeSection === 'overview') {
      fetchStats();
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection !== 'overview') return;
    const id = setInterval(() => {
      fetchStats();
    }, 10000);
    return () => clearInterval(id);
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === 'sell-cart') {
      fetchMyListings();
    }
  }, [activeSection]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('googleUser');
    navigate('/login');
  };

  const menuItems = [
    { id: 'overview', label: 'Overview', icon: <MdDashboard /> },
    { id: 'requests', label: 'Collection Requests', icon: <MdAssignment /> },
    { id: 'pricing', label: 'Pricing', icon: <MdPriceChange /> },
    { id: 'sell-cart', label: 'Selling Cart', icon: <MdShoppingCart /> },
    { id: 'segregation-ai', label: 'Segregation AI', icon: <MdScanner /> },
    { id: 'settings', label: 'Settings', icon: <MdSettings /> },
  ];

  const renderContent = () => {
    switch (activeSection) {
      case 'overview':
        return (
          <>
            <div className={styles.welcomeCard}>
              <h2 className={styles.welcomeTitle}>
                Welcome, {user?.first_name} {user?.last_name} (Aggregator)
              </h2>
              <p className={styles.email}>{user?.email}</p>
            </div>
            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <h4 style={{ color: '#94a3b8', margin: 0 }}>Available Listings</h4>
                <p className={styles.statNumber}>{stats.available_listings}</p>
              </div>
              <div className={styles.statCard}>
                <h4 style={{ color: '#94a3b8', margin: 0 }}>Sold Listings</h4>
                <p className={styles.statNumber}>{stats.sold_listings}</p>
              </div>
              <div className={styles.statCard}>
                <h4 style={{ color: '#94a3b8', margin: 0 }}>Total Revenue</h4>
                <p className={styles.statNumber}>₹{stats.total_revenue.toLocaleString('en-IN')}</p>
              </div>
            </div>
          </>
        );
      case 'requests':
        return (
          <div className={styles.sectionContent}>
            <h2>Collection Requests</h2>
            {alertsLoading && <p style={{ color: '#cbd5e1' }}>Loading...</p>}
            {!alertsLoading && (
              <>
                <h3 style={{ color: '#94a3b8', marginTop: '1.5rem' }}>Pending Requests</h3>
                {(alerts.pending || []).length === 0 && <p style={{ color: '#94a3b8' }}>No pending requests.</p>}
                {(alerts.pending || []).length > 0 && (
                  <div className={styles.statsGrid}>
                    {(alerts.pending || []).map((a) => (
                      <div key={a.id} className={styles.statCard}>
                        <p style={{ fontWeight: 600, color: '#cbd5e1' }}>{a.address}</p>
                        {a.waste_details && <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>{a.waste_details}</p>}
                        {a.note && <p style={{ color: '#94a3b8' }}>{a.note}</p>}
                        <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>From: {a.email}</p>
                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
                          <button
                            className={styles.primaryBtn}
                            style={{ flex: 1 }}
                            onClick={async () => {
                              try {
                                const token = localStorage.getItem('token');
                                const resp = await fetch(`${API_URL}/aggregators/alerts/${a.id}/accept`, {
                                  method: 'PATCH',
                                  headers: { 'Authorization': `Bearer ${token}` }
                                });
                                if (!resp.ok) throw new Error((await resp.json()).detail);
                                setRefreshRequests(r => r + 1);
                              } catch (err) {
                                alert(err.message);
                              }
                            }}
                          >
                            Accept
                          </button>
                          <button
                            className={styles.logoutBtn}
                            style={{ flex: 1 }}
                            onClick={async () => {
                              try {
                                const token = localStorage.getItem('token');
                                const resp = await fetch(`${API_URL}/aggregators/alerts/${a.id}/reject`, {
                                  method: 'PATCH',
                                  headers: { 'Authorization': `Bearer ${token}` }
                                });
                                if (!resp.ok) throw new Error((await resp.json()).detail);
                                setRefreshRequests(r => r + 1);
                              } catch (err) {
                                alert(err.message);
                              }
                            }}
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <h3 style={{ color: '#94a3b8', marginTop: '2rem' }}>My Assigned Requests</h3>
                {(alerts.mine || []).length === 0 && <p style={{ color: '#94a3b8' }}>No assigned requests.</p>}
                {(alerts.mine || []).length > 0 && (
                  <div className={styles.statsGrid}>
                    {(alerts.mine || []).map((a) => (
                      <PickupRequestCard key={a.id} request={a} apiUrl={API_URL} token={() => localStorage.getItem('token')} onUpdate={() => setRefreshRequests(r => r + 1)} />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        );
      case 'pricing':
        return (
          <div className={styles.sectionContent}>
            <h2>Pricing</h2>
            <p>Configure buy prices for different waste types.</p>
          </div>
        );
      case 'sell-cart':
        return (
          <div className={styles.sectionContent}>
            <div className={styles.welcomeCard} style={{ marginBottom: '2rem' }}>
              <h2 className={styles.welcomeTitle}>List New Product for Auction</h2>
              <p className={styles.email}>Provide details about your waste material to start receiving bids.</p>
            </div>

            <div className={styles.settingsGroup} style={{
              background: 'rgba(255, 255, 255, 0.03)',
              backdropFilter: 'blur(10px)',
              padding: '2rem',
              borderRadius: '16px',
              border: '1px solid rgba(255, 255, 255, 0.05)'
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem' }}>
                <div>
                  <label style={{ color: '#94a3b8', marginBottom: '0.5rem', display: 'block', fontWeight: '500' }}>Material Category</label>
                  <select
                    className={styles.input}
                    value={form.item_type}
                    onChange={(e) => setForm({ ...form, item_type: e.target.value })}
                    style={{ background: '#0f172a' }}
                  >
                    <option value="">Select Category</option>
                    <option value="plastic">Plastic Waste</option>
                    <option value="glass">Glass Material</option>
                    <option value="metal">Scrap Metal</option>
                    <option value="paper">Paper & Cardboard</option>
                    <option value="electronic">E-Waste</option>
                    <option value="organic">Organic Waste</option>
                  </select>
                </div>
                <div>
                  <label style={{ color: '#94a3b8', marginBottom: '0.5rem', display: 'block', fontWeight: '500' }}>Quantity (Units/KG)</label>
                  <input
                    className={styles.input}
                    type="number"
                    placeholder="e.g., 500"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ color: '#94a3b8', marginBottom: '0.5rem', display: 'block', fontWeight: '500' }}>Expected Unit Price (₹)</label>
                  <input
                    className={styles.input}
                    type="number"
                    placeholder="e.g., 15.00"
                    value={form.unit_price}
                    onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ color: '#94a3b8', marginBottom: '0.5rem', display: 'block', fontWeight: '500' }}>Estimated Total Value</label>
                  <div className={styles.input} style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', display: 'flex', alignItems: 'center', fontWeight: 'bold' }}>
                    ₹ {(Number(form.quantity || 0) * Number(form.unit_price || 0)).toLocaleString('en-IN')}
                  </div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ color: '#94a3b8', marginBottom: '0.5rem', display: 'block', fontWeight: '500' }}>Product Description</label>
                  <textarea
                    className={styles.input}
                    placeholder="Details about quality, condition, or pick-up instructions..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    style={{ minHeight: '80px', resize: 'vertical' }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ color: '#94a3b8', marginBottom: '0.5rem', display: 'block', fontWeight: '500' }}>Product Image</label>
                  <div style={{
                    border: '2px dashed rgba(255,255,255,0.1)',
                    padding: '1rem',
                    borderRadius: '8px',
                    textAlign: 'center',
                    background: 'rgba(255,255,255,0.01)'
                  }}>
                    <input
                      type="file"
                      id="product-photo"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onloadend = () => setForm({ ...form, photo: reader.result });
                        reader.readAsDataURL(file);
                      }}
                      style={{ display: 'none' }}
                    />
                    <label htmlFor="product-photo" style={{ cursor: 'pointer', color: '#6366f1', fontWeight: '600' }}>
                      {form.photo ? 'Change Photo' : 'Click to Upload Image'}
                    </label>
                    {form.photo && (
                      <div style={{ marginTop: '1rem', position: 'relative', display: 'inline-block' }}>
                        <img src={form.photo} alt="item" style={{ width: '150px', borderRadius: '8px', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
                        <button
                          onClick={() => setForm({ ...form, photo: '' })}
                          style={{ position: 'absolute', top: '-10px', right: '-10px', background: '#ef4444', color: 'white', border: 'none', borderRadius: '50%', width: '25px', height: '25px', cursor: 'pointer' }}
                        >✕</button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                <button
                  className={styles.secondaryBtn}
                  onClick={() => setForm({ item_type: '', quantity: '', unit_price: '', description: '', photo: '' })}
                  style={{ background: 'transparent', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.1)' }}
                >
                  Reset
                </button>
                <button
                  className={styles.primaryBtn}
                  onClick={() => {
                    if (!form.item_type || !form.quantity || !form.unit_price) {
                      alert("Please fill in material type, quantity and price.");
                      return;
                    }
                    setCartItems(prev => [...prev, {
                      ...form,
                      quantity: parseInt(form.quantity, 10),
                      unit_price: parseFloat(form.unit_price)
                    }]);
                    setForm({ item_type: '', quantity: '', unit_price: '', description: '', photo: '' });
                  }}
                  style={{ paddingLeft: '2rem', paddingRight: '2rem' }}
                >
                  Add to Selling List
                </button>
              </div>
            </div>
            <div className={styles.statsGrid} style={{ marginTop: '2rem' }}>
              {cartItems.map((ci, idx) => (
                <div key={idx} className={styles.statCard} style={{
                  border: '1px solid rgba(255,255,255,0.05)',
                  overflow: 'hidden',
                  padding: 0
                }}>
                  {ci.photo && <img src={ci.photo} alt="item" style={{ width: '100%', height: '150px', objectFit: 'cover' }} />}
                  <div style={{ padding: '1rem' }}>
                    <div className={styles.inlineRow} style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                      <h3 style={{ margin: 0, textTransform: 'capitalize', color: '#fff' }}>{ci.item_type}</h3>
                      <span className={styles.pill} style={{ background: '#6366f1' }}>₹{ci.unit_price}/unit</span>
                    </div>
                    <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '1rem' }}>
                      Qty: {ci.quantity} • Total: ₹{(ci.quantity * ci.unit_price).toLocaleString('en-IN')}
                    </p>
                    <div className={styles.inlineRow} style={{ justifyContent: 'flex-end' }}>
                      <button
                        className={styles.logoutBtn}
                        onClick={() => setCartItems(prev => prev.filter((_, i) => i !== idx))}
                        style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: 'none' }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {cartItems.length > 0 && (
              <div className={styles.summaryCard} style={{
                marginTop: '1.5rem',
                background: 'rgba(99, 102, 241, 0.1)',
                border: '1px solid rgba(99, 102, 241, 0.2)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <div>
                  <span style={{ color: '#94a3b8' }}>Total Items: </span>
                  <strong style={{ color: '#fff', marginLeft: '0.5rem' }}>{cartItems.length}</strong>
                </div>
                <div>
                  <span style={{ color: '#94a3b8' }}>Est. Total Valuation: </span>
                  <strong style={{ color: '#10b981', marginLeft: '0.5rem', fontSize: '1.2rem' }}>
                    ₹{cartItems.reduce((sum, ci) => sum + (ci.quantity * ci.unit_price), 0).toLocaleString('en-IN')}
                  </strong>
                </div>
                <button
                  className={styles.primaryBtn}
                  onClick={async () => {
                    try {
                      const token = localStorage.getItem('token');
                      for (const ci of cartItems) {
                        const resp = await fetch(`${API_URL}/market/listings`, {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                          },
                          body: JSON.stringify(ci)
                        });
                        if (!resp.ok) {
                          let msg = 'Failed to create listing';
                          try {
                            const data = await resp.json();
                            if (data && data.detail) {
                              msg = data.detail;
                            }
                          } catch (e) {
                            // ignore JSON parse errors and fall back to default message
                          }
                          throw new Error(msg);
                        }
                      }
                      setCartItems([]);
                      fetchMyListings();
                      alert("Products listed successfully!");
                    } catch (err) {
                      console.error(err);
                      alert(err.message || "Error listing products.");
                    }
                  }}
                  style={{ background: '#10b981', border: 'none' }}
                >
                  Confirm & List for Auction
                </button>
              </div>
            )}

            <div style={{ marginTop: '3rem', borderTop: '1px solid #334155', paddingTop: '2rem' }}>
              <h2>My Active Listings</h2>
              <div className={styles.statsGrid}>
                {myListings.map(l => (
                  <div key={l.id} className={styles.statCard}>
                    {l.photo && <img src={l.photo} alt="item" style={{ width: '100%', borderRadius: '8px', marginBottom: '1rem' }} />}
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <h3 style={{ textTransform: 'capitalize' }}>{l.item_type}</h3>
                      <span className={styles.pill} style={{ background: l.status === 'sold' ? '#ef4444' : '#10b981' }}>
                        {l.status}
                      </span>
                    </div>
                    <p className={styles.statNumber} style={{ fontSize: '1rem' }}>
                      Qty: {l.quantity} • Price: ₹{l.unit_price.toFixed(2)}
                    </p>
                    {l.description && <p style={{ color: '#94a3b8' }}>{l.description}</p>}

                    {l.bid_count > 0 && (
                      <div style={{ marginTop: '0.5rem', marginBottom: '0.5rem' }}>
                        <span style={{
                          background: '#eab308',
                          color: '#000',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.8rem',
                          fontWeight: 'bold'
                        }}>
                          {l.bid_count} {l.bid_count === 1 ? 'Bid' : 'Bids'} Received
                        </span>
                      </div>
                    )}

                    <button
                      onClick={() => {
                        if (expandedListing === l.id) {
                          setExpandedListing(null);
                        } else {
                          setExpandedListing(l.id);
                          fetchBids(l.id);
                        }
                      }}
                      style={{
                        marginTop: '0.5rem',
                        width: '100%',
                        padding: '0.5rem',
                        background: '#334155',
                        color: 'white',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer'
                      }}
                    >
                      {expandedListing === l.id ? 'Hide Bids' : 'View Bids'}
                    </button>

                    {expandedListing === l.id && (
                      <div style={{ marginTop: '1rem', background: '#0f172a', padding: '1rem', borderRadius: '6px' }}>
                        <h4 style={{ margin: '0 0 1rem 0' }}>Bids</h4>
                        {!listingBids[l.id]?.length && <p style={{ color: '#94a3b8' }}>No bids yet.</p>}
                        {listingBids[l.id]?.map(b => (
                          <div key={b.id} style={{ borderBottom: '1px solid #1e293b', paddingBottom: '0.5rem', marginBottom: '0.5rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ color: '#fff' }}>₹{b.amount.toFixed(2)}</span>
                              <span style={{ fontSize: '0.8rem', color: b.status === 'accepted' ? '#10b981' : b.status === 'rejected' ? '#ef4444' : '#94a3b8' }}>
                                {b.status}
                              </span>
                            </div>
                            <p style={{ fontSize: '0.8rem', color: '#64748b' }}>From: {b.buyer_email}</p>
                            {b.status === 'pending' && l.status === 'available' && (
                              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                                <button
                                  onClick={() => handleAcceptBid(l.id, b.id)}
                                  style={{
                                    padding: '0.25rem 0.5rem',
                                    background: '#10b981',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer'
                                  }}
                                >
                                  Accept Bid
                                </button>
                                <button
                                  onClick={() => handleRejectBid(l.id, b.id)}
                                  style={{
                                    padding: '0.25rem 0.5rem',
                                    background: '#ef4444',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer'
                                  }}
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      case 'segregation-ai':
        return (
          <div className={styles.sectionContent} style={{ height: '100%', padding: 0, overflow: 'hidden' }}>
            <iframe
              src={STREAMLIT_URL}
              style={{ width: '100%', height: 'calc(100vh - 100px)', border: 'none' }}
              title="Segregation AI"
            />
          </div>
        );
      case 'settings':
        return (
          <div className={styles.sectionContent}>
            <h2>Settings</h2>
            <p>Update your aggregator profile.</p>
          </div>
        );
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <div className={styles.loading}>Loading...</div>
      </div>
    );
  }

  return (
    <div className={styles.dashboardLayout}>
      <aside className={`${styles.sidebar} ${!sidebarOpen ? styles.sidebarClosed : ''}`}>
        <div className={styles.sidebarHeader}>
          <h2 className={styles.sidebarTitle}>VisionForensics</h2>
          <button
            className={styles.toggleBtn}
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? '◀' : '▶'}
          </button>
        </div>
        <nav className={styles.sidebarNav}>
          {menuItems.map(item => (
            <button
              key={item.id}
              className={`${styles.menuItem} ${activeSection === item.id ? styles.menuItemActive : ''}`}
              onClick={() => setActiveSection(item.id)}
            >
              <span className={styles.menuIcon}>{item.icon}</span>
              {sidebarOpen && <span className={styles.menuLabel}>{item.label}</span>}
            </button>
          ))}
        </nav>
        <div className={styles.sidebarFooter}>
          <button onClick={handleLogout} className={styles.logoutBtn}>
            <span className={styles.menuIcon}><MdLogout /></span>
            {sidebarOpen && <span>Logout</span>}
          </button>
        </div>
      </aside>

      <main className={styles.mainContent}>
        <header className={styles.header}>
          <h1 className={styles.pageTitle}>
            {menuItems.find(item => item.id === activeSection)?.label || 'Aggregator Dashboard'}
          </h1>
        </header>
        <div className={styles.content}>
          {renderContent()}
        </div>
      </main>
    </div>
  );
};

export default DashboardAggregator;
