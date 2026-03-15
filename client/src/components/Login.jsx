
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    signInWithPopup,
    GoogleAuthProvider
} from 'firebase/auth';
import { auth } from '../firebase';
import styles from './Login.module.css';
import { API_URL } from '../config';

const Login = () => {
    const navigate = useNavigate();
    const [isSignUp, setIsSignUp] = useState(false);
    const [role, setRole] = useState('user');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            if (isSignUp) {
                // Validate password confirmation
                if (password !== confirmPassword) {
                    setError('Passwords do not match');
                    setLoading(false);
                    return;
                }

                // Register via MongoDB Backend
                const response = await fetch(`${API_URL}/register`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        first_name: firstName,
                        last_name: lastName,
                        email,
                        password,
                        role
                    }),
                });

                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.detail || 'Registration failed');
                }

                console.log("Account created successfully!", data);
                alert("Account created successfully! Please sign in.");
                setIsSignUp(false);
                setFirstName('');
                setLastName('');
                setPassword('');
                setConfirmPassword('');

            } else {
                // Login via MongoDB Backend
                const response = await fetch(`${API_URL}/login`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ email, password }),
                });

                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.detail || 'Login failed');
                }

                console.log("Login successful!", data);
                localStorage.setItem('token', data.access_token);

                // Determine role and redirect
                try {
                    const meResp = await fetch(`${API_URL}/users/me`, {
                        headers: { 'Authorization': `Bearer ${data.access_token}` }
                    });
                    if (meResp.ok) {
                        const me = await meResp.json();
                        let destination = '/dashboard';
                        if (me.role === 'aggregator') {
                            destination = '/dashboard-aggregator';
                        } else if (me.role === 'buyer') {
                            destination = '/dashboard-buyer';
                        }
                        navigate(destination);
                    } else {
                        navigate('/dashboard');
                    }
                } catch {
                    navigate('/dashboard');
                }
            }
        } catch (err) {
            console.error(err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSignIn = async () => {
        setError('');
        const provider = new GoogleAuthProvider();
        try {
            const result = await signInWithPopup(auth, provider);
            console.log("Google Sign-In successful!", result.user.email);

            // Get Firebase ID token and store it
            const token = await result.user.getIdToken();
            localStorage.setItem('token', token);
            localStorage.setItem('googleUser', JSON.stringify({
                email: result.user.email,
                first_name: result.user.displayName?.split(' ')[0] || '',
                last_name: result.user.displayName?.split(' ').slice(1).join(' ') || '',
                photoURL: result.user.photoURL
            }));

            // Determine role and redirect
            try {
                const meResp = await fetch(`${API_URL}/users/me`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (meResp.ok) {
                    const me = await meResp.json();
                    let destination = '/dashboard';
                    if (me.role === 'aggregator') {
                        destination = '/dashboard-aggregator';
                    } else if (me.role === 'buyer') {
                        destination = '/dashboard-buyer';
                    }
                    navigate(destination);
                } else {
                    throw new Error('Fetch failed');
                }
            } catch {
                let destination = '/dashboard';
                if (role === 'aggregator') {
                    destination = '/dashboard-aggregator';
                } else if (role === 'buyer') {
                    destination = '/dashboard-buyer';
                }
                navigate(destination);
            }
        } catch (err) {
            console.error(err);
            setError("Google Sign-In failed.");
        }
    };

    const toggleMode = () => {
        setIsSignUp(!isSignUp);
        setError('');
        setFirstName('');
        setLastName('');
        setEmail('');
        setPassword('');
        setConfirmPassword('');
    };

    return (
        <div className={styles.splitLayout}>
            {/* Left Side - Brand/Visual */}
            <div className={styles.brandSection}>
                <div className={styles.brandContent}>
                    <h1 className={styles.brandTitle}>Recycle Sustainability </h1>
                    <p className={styles.brandSubtitle}>Powering your digital experience</p>
                </div>
                <div className={styles.brandOverlay}></div>
            </div>

            {/* Right Side - Form */}
            <div className={styles.formSection}>
                <div className={styles.loginCard}>
                    <div className={styles.roleTabs}>
                        <button
                            type="button"
                            className={`${styles.roleTab} ${role === 'user' ? styles.roleTabActive : ''}`}
                            onClick={() => setRole('user')}
                        >
                            User
                        </button>
                        <button
                            type="button"
                            className={`${styles.roleTab} ${role === 'aggregator' ? styles.roleTabActive : ''}`}
                            onClick={() => setRole('aggregator')}
                        >
                            Resource Aggregator
                        </button>
                        <button
                            type="button"
                            className={`${styles.roleTab} ${role === 'buyer' ? styles.roleTabActive : ''}`}
                            onClick={() => setRole('buyer')}
                        >
                            Resource Buyer
                        </button>
                    </div>
                    <h1 className={styles.title}>
                        {isSignUp ? 'Create Account' : 'Welcome Back'}
                    </h1>
                    <p className={styles.subtitle}>
                        {isSignUp
                            ? `Sign up to get started (${role === 'user' ? 'User' : role === 'aggregator' ? 'Resource Aggregator' : 'Resource Buyer'})`
                            : `Enter your credentials (${role === 'user' ? 'User' : role === 'aggregator' ? 'Resource Aggregator' : 'Resource Buyer'})`}
                    </p>

                    {error && <div className={styles.errorMessage}>{error}</div>}

                    <form onSubmit={handleSubmit} className={styles.form}>
                        {isSignUp && (
                            <>
                                <div className={styles.inputGroup}>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        placeholder="First Name"
                                        value={firstName}
                                        onChange={(e) => setFirstName(e.target.value)}
                                        required
                                    />
                                </div>

                                <div className={styles.inputGroup}>
                                    <input
                                        type="text"
                                        className={styles.input}
                                        placeholder="Last Name"
                                        value={lastName}
                                        onChange={(e) => setLastName(e.target.value)}
                                        required
                                    />
                                </div>
                            </>
                        )}

                        <div className={styles.inputGroup}>
                            <input
                                type="email"
                                className={styles.input}
                                placeholder="Email Address"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>

                        <div className={styles.inputGroup}>
                            <input
                                type="password"
                                className={styles.input}
                                placeholder="Password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>

                        {isSignUp && (
                            <div className={styles.inputGroup}>
                                <input
                                    type="password"
                                    className={styles.input}
                                    placeholder="Re-enter Password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    required
                                />
                            </div>
                        )}

                        <button type="submit" className={styles.button} disabled={loading}>
                            {loading ? 'Processing...' : (isSignUp ? 'Sign Up' : 'Sign In')}
                        </button>
                    </form>

                    <button onClick={handleGoogleSignIn} className={styles.googleButton} type="button">
                        <img
                            src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
                            alt="Google logo"
                            className={styles.googleIcon}
                        />
                        Continue with Google
                    </button>

                    <div className={styles.footer}>
                        {isSignUp ? 'Already have an account?' : "Don't have an account?"}
                        <button onClick={toggleMode} className={styles.toggleBtn}>
                            {isSignUp ? 'Sign In' : 'Sign Up'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;
