import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MdDashboard, MdShoppingCart, MdHistory, MdSettings, MdLogout } from 'react-icons/md';
import { QRCodeSVG } from 'qrcode.react';
import styles from './Dashboard.module.css';
import { API_URL } from '../config';

const AGGREGATOR_WALLET = '3MMTLWC3UNNNX73E3OJQQ47SFSFTF3UYUDVAYE2WSQVW6Z7ENZHOAG72VA';

const DashboardBuyer = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeSection, setActiveSection] = useState('overview');
  const [listings, setListings] = useState([]);
  const [listingsLoading, setListingsLoading] = useState(false);
  const [profile, setProfile] = useState({
    org_name: '',
    phone: '',
    address: '',
    preferred_materials: '',
    budget_range: ''
  });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [myBids, setMyBids] = useState([]);
  const [myBidsLoading, setMyBidsLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [paymentOrder, setPaymentOrder] = useState(null); // { orderId, totalCostAlgo }
  const [paymentTxId, setPaymentTxId] = useState('');
  const [paymentVerifying, setPaymentVerifying] = useState(false);
  const [paymentError, setPaymentError] = useState('');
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
        if (me.role !== 'buyer') {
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
    const fetchListings = async () => {
      if (activeSection !== 'browse') return;
      setListingsLoading(true);
      try {
        const resp = await fetch(`${API_URL}/market/listings`);
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.detail || 'Failed to load listings');
        setListings(data.listings || []);
      } catch {
        setListings([]);
      } finally {
        setListingsLoading(false);
      }
    };
    fetchListings();
  }, [activeSection]);

  useEffect(() => {
    const fetchProfile = async () => {
      if (activeSection !== 'settings') return;
      setProfileLoading(true);
      try {
        const token = localStorage.getItem('token');
        const resp = await fetch(`${API_URL}/buyers/profile`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (resp.ok) {
          const data = await resp.json();
          setProfile({
            org_name: data.org_name || '',
            phone: data.phone || '',
            address: data.address || '',
            preferred_materials: (data.preferred_materials || []).join(', '),
            budget_range: data.budget_range || ''
          });
        }
      } catch (err) {
        console.error("Failed to load profile", err);
      } finally {
        setProfileLoading(false);
      }
    };
    fetchProfile();
  }, [activeSection]);

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    setProfileMessage('');
    try {
      const token = localStorage.getItem('token');
      const payload = {
        ...profile,
        preferred_materials: profile.preferred_materials.split(',').map(s => s.trim()).filter(Boolean)
      };
      const resp = await fetch(`${API_URL}/buyers/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      if (resp.ok) {
        setProfileMessage('Profile updated successfully!');
        setTimeout(() => setProfileMessage(''), 3000);
      } else {
        setProfileMessage('Failed to update profile.');
      }
    } catch (err) {
      console.error(err);
      setProfileMessage('Error updating profile.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('googleUser');
    navigate('/login');
  };

  const menuItems = [
    { id: 'overview', label: 'Overview', icon: <MdDashboard /> },
    { id: 'browse', label: 'Browse Materials', icon: <MdShoppingCart /> },
    { id: 'my-bids', label: 'My Bids', icon: <MdHistory /> },
    { id: 'history', label: 'Purchase History', icon: <MdHistory /> },
    { id: 'settings', label: 'Settings', icon: <MdSettings /> },
  ];

  const handleBuy = async (listingId, quantity) => {
    if (!confirm(`Are you sure you want to buy ${quantity} items?`)) return;
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/buyers/purchase`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ listing_id: listingId, quantity: quantity }) // Buying all for now
      });
      const data = await resp.json();
      if (resp.ok) {
        alert(`Purchase successful! Cost: ₹${data.total_cost}`);
        // Refresh listings
        const listResp = await fetch(`${API_URL}/market/listings`);
        const listData = await listResp.json();
        setListings(listData.listings || []);
        if (activeSection === 'history' || activeSection === 'overview') {
          fetchTransactions();
        }
      } else {
        alert(data.detail || 'Purchase failed');
      }
    } catch (err) {
      console.error(err);
      alert('Error processing purchase');
    }
  };

  const handleBid = async (listingId) => {
    const amountStr = prompt("Enter your bid amount (Total for this lot):");
    if (!amountStr) return;
    const amount = parseFloat(amountStr);
    if (isNaN(amount) || amount <= 0) {
      alert("Invalid bid amount");
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/market/listings/${listingId}/bid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ amount })
      });
      if (resp.ok) {
        alert("Bid placed successfully!");
      } else {
        const data = await resp.json();
        alert(data.detail || "Failed to place bid");
      }
    } catch (err) {
      console.error(err);
      alert("Error placing bid");
    }
  };

  const fetchTransactions = async () => {
    setTransactionsLoading(true);
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/buyers/transactions`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        setTransactions(data.transactions || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTransactionsLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'history' || activeSection === 'overview') {
      fetchTransactions();
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection !== 'history') return;
    const id = setInterval(() => {
      fetchTransactions();
    }, 10000);
    return () => clearInterval(id);
  }, [activeSection]);

  const handleVerifyPayment = async (e) => {
    e.preventDefault();
    if (!paymentOrder || !paymentTxId.trim()) {
      setPaymentError('Enter transaction ID.');
      return;
    }
    setPaymentVerifying(true);
    setPaymentError('');
    try {
      const microAlgos = Math.round(paymentOrder.totalCostAlgo * 1e6);
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/verify-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          order_id: paymentOrder.orderId,
          transaction_id: paymentTxId.trim(),
          expected_amount_micro_algos: microAlgos
        })
      });
      const data = await resp.json();
      if (resp.ok) {
        setPaymentOrder(null);
        setPaymentTxId('');
        fetchTransactions();
        fetchMyBids();
        alert('Payment verified successfully.');
      } else {
        setPaymentError(data.detail || 'Verification failed');
      }
    } catch (err) {
      setPaymentError(err.message || 'Request failed');
    } finally {
      setPaymentVerifying(false);
    }
  };

  const fetchMyBids = async () => {
    setMyBidsLoading(true);
    try {
      const token = localStorage.getItem('token');
      const resp = await fetch(`${API_URL}/market/bids/mine`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        setMyBids(data.bids || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setMyBidsLoading(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'my-bids') {
      fetchMyBids();
    }
  }, [activeSection]);

  const renderContent = () => {
    switch (activeSection) {
      case 'overview':
        return (
          <>
            <div className={styles.welcomeCard}>
              <h2 className={styles.welcomeTitle}>
                Welcome, {user?.first_name} {user?.last_name} ({user?.role})
              </h2>
              <p className={styles.email}>{user?.email}</p>
            </div>
            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <h3>Saved Items</h3>
                <p className={styles.statNumber}>0</p>
              </div>
              <div className={styles.statCard}>
                <h3>Purchases</h3>
                <p className={styles.statNumber}>{transactions.length}</p>
              </div>
              <div className={styles.statCard}>
                <h3>Total Spend</h3>
                <p className={styles.statNumber}>₹{transactions.reduce((sum, t) => sum + Number(t.total_cost || 0), 0).toFixed(2)}</p>
              </div>
            </div>
          </>
        );
      case 'browse':
        return (
          <div className={styles.sectionContent}>
            <h2>Browse Materials</h2>
            {listingsLoading && <p style={{ color: '#cbd5e1' }}>Loading listings...</p>}
            {!listingsLoading && listings.length === 0 && (
              <p style={{ color: '#cbd5e1' }}>No listings available.</p>
            )}
            {!listingsLoading && listings.length > 0 && (
              <div className={styles.statsGrid}>
                {listings.map(l => {
                  const myPrevBid = myBids.find(b => b.listing_id === l.id);
                  return (
                    <div key={l.id} className={styles.statCard} style={{
                      padding: 0,
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      border: '1px solid rgba(255,255,255,0.05)',
                      transition: 'transform 0.2s',
                      cursor: 'default'
                    }}>
                      <div
                        style={{ height: '180px', overflow: 'hidden', cursor: 'pointer' }}
                        onClick={() => setSelectedItem(l)}
                      >
                        {l.photo ? (
                          <img src={l.photo} alt="item" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <div style={{ width: '100%', height: '100%', background: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>No Image</div>
                        )}
                      </div>

                      <div style={{ padding: '1.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                          <h3 style={{ textTransform: 'capitalize', margin: 0, fontSize: '1.2rem', color: '#fff' }}>{l.item_type}</h3>
                          <span className={styles.pill} style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#818cf8', border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                            ₹{Number(l.unit_price).toFixed(2)}/u
                          </span>
                        </div>

                        <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '1rem' }}>
                          Available: <strong>{l.quantity}</strong> units from <strong>{l.aggregator_email.split('@')[0]}</strong>
                        </p>

                        {l.bid_count > 0 && (
                          <div style={{
                            marginBottom: '1rem',
                            padding: '0.5rem',
                            background: 'rgba(234, 179, 8, 0.05)',
                            borderRadius: '6px',
                            border: '1px solid rgba(234, 179, 8, 0.1)'
                          }}>
                            <span style={{ color: '#eab308', fontSize: '0.85rem', fontWeight: '600' }}>
                              Current High: ₹{Number(l.highest_bid).toFixed(2)}
                            </span>
                            <span style={{ color: '#94a3b8', fontSize: '0.8rem', marginLeft: '0.5rem' }}>
                              ({l.bid_count} {l.bid_count === 1 ? 'offer' : 'offers'})
                            </span>
                          </div>
                        )}

                        {myPrevBid && (
                          <div style={{
                            marginBottom: '1rem',
                            padding: '0.5rem',
                            background: 'rgba(16, 185, 129, 0.05)',
                            borderRadius: '6px',
                            border: '1px solid rgba(16, 185, 129, 0.1)',
                            textAlign: 'center'
                          }}>
                            <span style={{ color: '#10b981', fontSize: '0.85rem', fontWeight: '600' }}>
                              ✓ Your Bid: ₹{myPrevBid.amount.toFixed(2)}
                            </span>
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            onClick={() => setSelectedItem(l)}
                            style={{
                              flex: 1,
                              padding: '0.6rem',
                              background: 'transparent',
                              border: '1px solid #4f46e5',
                              color: '#818cf8',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '0.9rem',
                              fontWeight: '600'
                            }}
                          >
                            Details
                          </button>
                          <button
                            onClick={() => handleBid(l.id)}
                            style={{
                              flex: 2,
                              padding: '0.6rem',
                              background: '#4f46e5',
                              border: 'none',
                              color: 'white',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '0.9rem',
                              fontWeight: '600'
                            }}
                          >
                            Place Bid
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      case 'my-bids':
        return (
          <div className={styles.sectionContent}>
            <h2>My Active Offers</h2>
            {myBidsLoading && <p>Loading bids...</p>}
            {!myBidsLoading && myBids.length === 0 && <p style={{ color: '#94a3b8' }}>No bids placed yet.</p>}
            {!myBidsLoading && myBids.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {myBids.map(b => (
                  <div key={b.id} className={styles.statCard} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div>
                      <h3 style={{ textTransform: 'capitalize' }}>{b.item_type}</h3>
                      <p style={{ color: '#94a3b8' }}>To Aggregator: {b.aggregator_email}</p>
                      <p style={{ fontSize: '0.9rem', color: '#64748b' }}>{new Date(b.timestamp).toLocaleString()}</p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p className={styles.statNumber} style={{ fontSize: '1.2rem' }}>₹{b.amount.toFixed(2)}</p>
                      <span style={{
                        background: b.status === 'accepted' ? '#10b981' : b.status === 'rejected' ? '#ef4444' : '#3b82f6',
                        color: 'white',
                        padding: '0.2rem 0.5rem',
                        borderRadius: '4px',
                        fontSize: '0.8rem',
                        fontWeight: 'bold'
                      }}>
                        {b.status.toUpperCase()}
                      </span>
                      {b.status === 'accepted' && b.order_id && (!b.payment_status || b.payment_status === 'Pending') && (
                        <button
                          type="button"
                          onClick={() => setPaymentOrder({ orderId: b.order_id, totalCostAlgo: b.amount })}
                          style={{
                            display: 'block',
                            marginTop: '0.5rem',
                            padding: '0.5rem 1rem',
                            background: '#4f46e5',
                            color: 'white',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '0.9rem'
                          }}
                        >
                          Pay with Pera Wallet (Prepaid)
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <button
                  onClick={fetchMyBids}
                  style={{
                    padding: '0.5rem 1rem',
                    background: '#334155',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    alignSelf: 'flex-end'
                  }}
                >
                  Refresh
                </button>
              </div>
            )}
          </div>
        );
      case 'history':
        return (
          <div className={styles.sectionContent}>
            <h2>Purchase History</h2>
            {transactionsLoading && <p>Loading history...</p>}
            {!transactionsLoading && transactions.length === 0 && <p style={{ color: '#94a3b8' }}>No purchases yet.</p>}
            {!transactionsLoading && transactions.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {transactions.map(t => (
                  <div key={t.id} className={styles.statCard} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div>
                      <h3 style={{ textTransform: 'capitalize' }}>{t.item_type}</h3>
                      <p style={{ color: '#94a3b8' }}>From: {t.aggregator_email}</p>
                      <p style={{ fontSize: '0.9rem', color: '#64748b' }}>{new Date(t.timestamp).toLocaleString()}</p>
                      <span style={{
                        padding: '0.2rem 0.5rem',
                        borderRadius: '4px',
                        fontSize: '0.8rem',
                        background: t.payment_status === 'Paid' ? 'rgba(34,197,94,0.2)' : t.payment_status === 'Failed' ? 'rgba(239,68,68,0.2)' : 'rgba(251,191,36,0.2)',
                        color: t.payment_status === 'Paid' ? '#22c55e' : t.payment_status === 'Failed' ? '#ef4444' : '#fbbf24'
                      }}>
                        Payment: {t.payment_status || 'Pending'}
                      </span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p className={styles.statNumber} style={{ fontSize: '1.2rem' }}>₹{t.total_cost.toFixed(2)}</p>
                      <p style={{ color: '#94a3b8' }}>Qty: {t.quantity}</p>
                      {(t.payment_status === 'Pending' || !t.payment_status) && (
                        <button
                          type="button"
                          onClick={() => setPaymentOrder({ orderId: t.id, totalCostAlgo: t.total_cost })}
                          style={{
                            marginTop: '0.5rem',
                            padding: '0.5rem 1rem',
                            background: '#4f46e5',
                            color: 'white',
                            border: 'none',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '0.9rem'
                          }}
                        >
                          Pay with Pera Wallet (Prepaid)
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <button
                  onClick={fetchTransactions}
                  style={{
                    padding: '0.5rem 1rem',
                    background: '#334155',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    alignSelf: 'flex-end'
                  }}
                >
                  Refresh
                </button>
              </div>
            )}
          </div>
        );
      case 'settings':
        return (
          <div className={styles.sectionContent}>
            <h2>Settings</h2>
            <p style={{ color: '#94a3b8', marginBottom: '1rem' }}>Update your buyer profile details.</p>
            {profileLoading ? (
              <p>Loading profile...</p>
            ) : (
              <form onSubmit={handleProfileUpdate} style={{ maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: '#cbd5e1' }}>Organization Name</label>
                  <input
                    type="text"
                    value={profile.org_name}
                    onChange={e => setProfile({ ...profile, org_name: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: 'white' }}
                    placeholder="Company or Organization Name"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: '#cbd5e1' }}>Phone Number</label>
                  <input
                    type="text"
                    value={profile.phone}
                    onChange={e => setProfile({ ...profile, phone: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: 'white' }}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: '#cbd5e1' }}>Address</label>
                  <textarea
                    value={profile.address}
                    onChange={e => setProfile({ ...profile, address: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: 'white', minHeight: '80px' }}
                    placeholder="Full Address"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: '#cbd5e1' }}>Preferred Materials (comma separated)</label>
                  <input
                    type="text"
                    value={profile.preferred_materials}
                    onChange={e => setProfile({ ...profile, preferred_materials: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: 'white' }}
                    placeholder="e.g. Plastic, Glass, Metal"
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: '#cbd5e1' }}>Budget Range</label>
                  <input
                    type="text"
                    value={profile.budget_range}
                    onChange={e => setProfile({ ...profile, budget_range: e.target.value })}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)', color: 'white' }}
                    placeholder="e.g. ₹10,000 - ₹50,000"
                  />
                </div>
                <button
                  type="submit"
                  style={{
                    padding: '0.75rem 1.5rem',
                    background: '#4f46e5',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontWeight: '600',
                    marginTop: '1rem',
                    alignSelf: 'flex-start'
                  }}
                >
                  Save Changes
                </button>
                {profileMessage && <p style={{ color: profileMessage.includes('success') ? '#4ade80' : '#f87171', marginTop: '0.5rem' }}>{profileMessage}</p>}
              </form>
            )}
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
            {menuItems.find(item => item.id === activeSection)?.label || 'Buyer Dashboard'}
          </h1>
        </header>
        <div className={styles.content}>
          {renderContent()}
        </div>
      </main>

      {/* Payment Modal (Pera Wallet Prepaid) */}
      {paymentOrder && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          backdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1001,
          padding: '20px'
        }} onClick={() => { setPaymentOrder(null); setPaymentError(''); }}>
          <div style={{
            background: '#0f172a',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px',
            maxWidth: '420px',
            width: '100%',
            padding: '1.5rem',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
          }} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 1rem', color: '#fff' }}>Pay with Pera Wallet (Prepaid)</h3>
            <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '0.5rem' }}>
              Amount: <strong style={{ color: '#eab308' }}>{paymentOrder.totalCostAlgo} ALGO</strong> ({Math.round(paymentOrder.totalCostAlgo * 1e6).toLocaleString()} microAlgos)
            </p>
            <p style={{ color: '#94a3b8', fontSize: '0.85rem', marginBottom: '1rem' }}>
              Scan with Pera Wallet (Testnet), confirm & sign, then paste the transaction ID below.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem', padding: '1rem', background: '#fff', borderRadius: '8px' }}>
              <QRCodeSVG
                value={`algorand://${AGGREGATOR_WALLET}?amount=${Math.round(paymentOrder.totalCostAlgo * 1e6)}&note=${paymentOrder.orderId}`}
                size={200}
                level="M"
              />
            </div>
            <form onSubmit={handleVerifyPayment} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', color: '#cbd5e1', fontSize: '0.85rem', marginBottom: '0.25rem' }}>Transaction ID</label>
                <input
                  type="text"
                  value={paymentTxId}
                  onChange={e => setPaymentTxId(e.target.value)}
                  placeholder="Paste transaction ID from Pera Wallet"
                  style={{
                    width: '100%',
                    padding: '0.6rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: 'rgba(15,23,42,0.8)',
                    color: '#fff',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
              {paymentError && <p style={{ color: '#ef4444', fontSize: '0.85rem', margin: 0 }}>{paymentError}</p>}
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => { setPaymentOrder(null); setPaymentError(''); }}
                  style={{ flex: 1, padding: '0.6rem', background: '#334155', border: 'none', color: '#94a3b8', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentVerifying}
                  style={{ flex: 1, padding: '0.6rem', background: '#4f46e5', border: 'none', color: '#fff', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}
                >
                  {paymentVerifying ? 'Verifying...' : 'Verify Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedItem && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          backdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }} onClick={() => setSelectedItem(null)}>
          <div style={{
            background: '#0f172a',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px',
            maxWidth: '600px',
            width: '100%',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
          }} onClick={e => e.stopPropagation()}>
            <div style={{ height: '300px', width: '100%', background: '#1e293b' }}>
              {selectedItem.photo ? (
                <img src={selectedItem.photo} alt="product" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>No image available</div>
              )}
            </div>
            <div style={{ padding: '2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h2 style={{ margin: 0, textTransform: 'capitalize', color: '#fff' }}>{selectedItem.item_type}</h2>
                <span className={styles.pill} style={{ background: '#4f46e5', padding: '0.4rem 0.8rem', fontSize: '1rem' }}>₹{Number(selectedItem.unit_price).toFixed(2)}/u</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px' }}>
                  <p style={{ color: '#94a3b8', margin: '0 0 0.25rem 0', fontSize: '0.8rem' }}>Quantity</p>
                  <p style={{ color: '#fff', margin: 0, fontSize: '1.2rem', fontWeight: 'bold' }}>{selectedItem.quantity} units</p>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px' }}>
                  <p style={{ color: '#94a3b8', margin: '0 0 0.25rem 0', fontSize: '0.8rem' }}>High Bid</p>
                  <p style={{ color: '#eab308', margin: 0, fontSize: '1.2rem', fontWeight: 'bold' }}>₹{Number(selectedItem.highest_bid || 0).toFixed(2)}</p>
                </div>
              </div>

              <p style={{ color: '#94a3b8', marginBottom: '0.5rem' }}>Description</p>
              <p style={{ color: '#cbd5e1', lineHeight: '1.6', marginBottom: '2rem' }}>
                {selectedItem.description || "No description provided for this listing."}
              </p>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <button
                  onClick={() => setSelectedItem(null)}
                  style={{ flex: 1, padding: '0.8rem', background: 'transparent', border: '1px solid #334155', color: '#94a3b8', borderRadius: '8px', cursor: 'pointer' }}
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    handleBid(selectedItem.id);
                    setSelectedItem(null);
                  }}
                  style={{ flex: 2, padding: '0.8rem', background: '#4f46e5', border: 'none', color: '#fff', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  Place Offer Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardBuyer;
