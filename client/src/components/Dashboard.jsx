import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MdDashboard, MdSettings, MdLogout, MdMenu, MdClose, MdEco, MdRecycling, MdWarning } from 'react-icons/md';
import styles from './Dashboard.module.css';
import ExpiredFood from './ExpiredFood';
import SellGarbage from './SellGarbage';
import GarbageAlert from './GarbageAlert';
import { API_URL } from '../config';

const Dashboard = () => {
    const [user, setUser] = useState(null);
    const [stats, setStats] = useState({ collected_waste: 0, sold_waste: 0, economy_generated: 0.0 });
    const [loading, setLoading] = useState(true);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [activeSection, setActiveSection] = useState('overview');
    const navigate = useNavigate();

    useEffect(() => {
        const fetchUserData = async () => {
            const token = localStorage.getItem('token');
            const googleUser = localStorage.getItem('googleUser');

            if (!token) {
                navigate('/login');
                return;
            }

            try {
                if (googleUser) {
                    const userData = JSON.parse(googleUser);
                    setUser(userData);
                } else {
                    const response = await fetch(`${API_URL}/users/me`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });

                    if (!response.ok) {
                        throw new Error('Failed to fetch user data');
                    }

                    const userData = await response.json();
                    setUser(userData);
                }

                // Fetch stats
                const statsResponse = await fetch(`${API_URL}/waste/stats`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                if (statsResponse.ok) {
                    const statsData = await statsResponse.json();
                    setStats(statsData);
                }
            } catch (error) {
                console.error('Error fetching user:', error);
                localStorage.removeItem('token');
                localStorage.removeItem('googleUser');
                navigate('/login');
            } finally {
                setLoading(false);
            }
        };

        fetchUserData();
    }, [navigate]);

    useEffect(() => {
        if (activeSection === 'overview') {
            const fetchStats = async () => {
                const token = localStorage.getItem('token');
                if (!token) return;

                try {
                    const statsResponse = await fetch(`${API_URL}/waste/stats`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });

                    if (statsResponse.ok) {
                        const statsData = await statsResponse.json();
                        setStats(statsData);
                    }
                } catch (error) {
                    console.error('Error fetching stats:', error);
                }
            };
            fetchStats();
        }
    }, [activeSection]);

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('googleUser');
        navigate('/login');
    };

    const menuItems = [
        { id: 'overview', label: 'Overview', icon: <MdDashboard /> },
        { id: 'expired-food', label: 'Sustainable Reuse AI', icon: <MdEco /> },
        { id: 'sell-garbage', label: 'Sell Garbage', icon: <MdRecycling /> },
        { id: 'garbage-alert', label: 'Garbage Alert', icon: <MdWarning /> },
        { id: 'settings', label: 'Settings', icon: <MdSettings /> },
    ];

    const renderContent = () => {
        switch (activeSection) {
            case 'overview':
                return (
                    <>
                        <div className={styles.welcomeCard}>
                            <h2 className={styles.welcomeTitle}>
                                Welcome, {user?.first_name} {user?.last_name}!
                            </h2>
                            <p className={styles.email}>{user?.email}</p>
                        </div>

                        <div className={styles.statsGrid}>
                            <div className={styles.statCard}>
                                <h3>Waste Generated</h3>
                                <p className={styles.statNumber}>{stats.collected_waste}</p>
                            </div>
                            <div className={styles.statCard}>
                                <h3>Sold Waste</h3>
                                <p className={styles.statNumber}>{stats.sold_waste}</p>
                            </div>
                            <div className={styles.statCard}>
                                <h3>Economy Generated</h3>
                                <p className={styles.statNumber}>₹{stats.economy_generated.toFixed(2)}</p>
                            </div>
                        </div>
                    </>
                );
            case 'expired-food':
                return <ExpiredFood />;
            case 'sell-garbage':
                return <SellGarbage />;
            case 'garbage-alert':
                return <GarbageAlert />;
            case 'settings':
                return (
                    <div className={styles.sectionContent}>
                        <h2>Settings</h2>
                        <div className={styles.settingsGroup}>
                            <h3>Profile Settings</h3>
                            <p>Name: {user?.first_name} {user?.last_name}</p>
                            <p>Email: {user?.email}</p>
                        </div>
                        <div className={styles.settingsGroup}>
                            <h3>Preferences</h3>
                            <p>Customize your dashboard experience.</p>
                        </div>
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
            {/* Sidebar */}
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

            {/* Main Content */}
            <main className={styles.mainContent}>
                <header className={styles.header}>
                    <h1 className={styles.pageTitle}>
                        {menuItems.find(item => item.id === activeSection)?.label || 'Dashboard'}
                    </h1>
                </header>

                <div className={styles.content}>
                    {renderContent()}
                </div>
            </main>
        </div>
    );
};

export default Dashboard;
