import React, { useState, useRef } from 'react';
import styles from './ExpiredFood.module.css';
import { MdEco, MdUpload, MdAutorenew, MdLink, MdCheckCircle } from 'react-icons/md';
import { API_URL } from '../config';

// Markdown-to-JSX renderer: ## headings, - bullets, **bold**, plain text
function RenderMarkdown({ text }) {
    if (!text) return null;
    const lines = text.split('\n');
    const elements = [];
    lines.forEach((line, i) => {
        if (line.startsWith('## ')) {
            elements.push(
                <h3 key={i} style={{
                    color: '#96c93d', marginTop: '1.4rem', marginBottom: '0.5rem',
                    borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '0.35rem'
                }}>
                    {line.replace('## ', '')}
                </h3>
            );
        } else if (line.startsWith('- ')) {
            const content = line.replace('- ', '');
            const parts = content.split(/\*\*(.*?)\*\*/g);
            elements.push(
                <div key={i} className={styles.listItem}>
                    {parts.map((p, idx) =>
                        idx % 2 === 1
                            ? <strong key={idx} style={{ color: '#00b09b' }}>{p}</strong>
                            : p
                    )}
                </div>
            );
        } else if (line.trim() !== '') {
            const parts = line.split(/\*\*(.*?)\*\*/g);
            elements.push(
                <p key={i} style={{ color: '#cbd5e1', marginBottom: '0.4rem', lineHeight: '1.7' }}>
                    {parts.map((p, idx) =>
                        idx % 2 === 1
                            ? <strong key={idx} style={{ color: '#e2e8f0' }}>{p}</strong>
                            : p
                    )}
                </p>
            );
        }
    });
    return <div className={styles.aiContent}>{elements}</div>;
}

const ExpiredFood = () => {
    const [image, setImage] = useState(null);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const inputRef = useRef();

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setImage(file);
        setPreview(URL.createObjectURL(file));
        setResult(null);
        setError('');
    };

    const handleAnalyze = async () => {
        if (!image) {
            setError('Please upload an image first.');
            return;
        }
        setError('');
        setLoading(true);
        setResult(null);

        try {
            const formData = new FormData();
            formData.append('image', image);

            const response = await fetch(`${API_URL}/analyze-item`, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.detail || `Server error: ${response.status}`);
            }

            const data = await response.json();
            setResult(data);
        } catch (err) {
            setError(err.message || 'Analysis failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleReset = () => {
        setImage(null);
        setPreview(null);
        setResult(null);
        setError('');
        if (inputRef.current) inputRef.current.value = '';
    };

    return (
        <div className={styles.container}>
            <div className={styles.glassCard}>

                {/* Header */}
                <div className={styles.header}>
                    <MdEco className={styles.icon} />
                    <h2>Sustainable Reuse AI</h2>
                    <p>Upload a photo of <strong style={{ color: '#00b09b' }}>any item</strong> — get Gemini-powered creative reuse &amp; sustainability suggestions.</p>
                </div>

                {/* Upload Section */}
                <div className={styles.uploadSection}>
                    <div
                        className={styles.uploadBox}
                        onClick={() => inputRef.current?.click()}
                        style={{ cursor: 'pointer', height: preview ? '280px' : '220px' }}
                    >
                        <input
                            ref={inputRef}
                            type="file"
                            accept="image/*"
                            className={styles.fileInput}
                            onChange={handleImageChange}
                            id="item-image-input"
                        />
                        <label className={styles.uploadLabel} onClick={e => e.preventDefault()}>
                            {preview ? (
                                <img src={preview} alt="preview" className={styles.previewImage} />
                            ) : (
                                <div className={styles.uploadPlaceholder}>
                                    <MdUpload style={{ fontSize: '3rem', color: '#00b09b' }} />
                                    <span style={{ fontSize: '1.05rem', fontWeight: 600 }}>Click to upload any item photo</span>
                                    <span style={{ fontSize: '0.82rem', color: '#475569' }}>Clothing, electronics, furniture, food, bottles, tools — anything!</span>
                                    <span style={{ fontSize: '0.78rem', color: '#334155' }}>JPG · PNG · WEBP</span>
                                </div>
                            )}
                        </label>
                    </div>

                    {error && <div className={styles.error}>{error}</div>}

                    <div style={{ display: 'flex', gap: '1rem', marginTop: '1.2rem' }}>
                        <button
                            className={styles.analyzeBtn}
                            onClick={handleAnalyze}
                            disabled={loading || !image}
                        >
                            {loading ? (
                                <><MdAutorenew className={styles.spin} /> Analyzing with Gemini AI…</>
                            ) : (
                                <><MdEco /> Get Reuse Suggestions</>
                            )}
                        </button>

                        {(image || result) && (
                            <button
                                onClick={handleReset}
                                style={{
                                    padding: '1rem 1.4rem',
                                    background: 'rgba(255,255,255,0.05)',
                                    border: '1px solid rgba(255,255,255,0.1)',
                                    borderRadius: '12px',
                                    color: '#94a3b8',
                                    cursor: 'pointer',
                                    fontSize: '1rem',
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                Reset
                            </button>
                        )}
                    </div>
                </div>

                {/* Results */}
                {result && (
                    <div className={styles.resultSection}>
                        <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <MdCheckCircle style={{ color: '#96c93d' }} />
                            Analysis Result
                            {result.classification && result.classification !== 'AI Analyzed' && (
                                <span style={{
                                    marginLeft: '0.5rem', fontSize: '0.82rem',
                                    background: 'rgba(0,176,155,0.15)', color: '#00b09b',
                                    padding: '0.2rem 0.75rem', borderRadius: '999px', fontWeight: 600,
                                }}>
                                    {result.classification}
                                </span>
                            )}
                        </h3>

                        <RenderMarkdown text={result.result} />

                        {/* YOLO tag */}
                        {result.metadata?.yolo_detected && (
                            <div style={{ marginTop: '1.4rem', display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
                                <div style={{
                                    background: 'rgba(150,201,61,0.08)', borderRadius: '10px',
                                    padding: '0.55rem 1rem', border: '1px solid rgba(150,201,61,0.2)'
                                }}>
                                    <span style={{ color: '#64748b', fontSize: '0.75rem' }}>Object Detection</span>
                                    <p style={{ color: '#bef264', fontWeight: 600, margin: 0 }}>{result.metadata.yolo_detected}</p>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default ExpiredFood;
