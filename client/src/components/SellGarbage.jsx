import React, { useState, useRef, useEffect } from 'react';
import styles from './Dashboard.module.css';
import { MdCloudUpload } from 'react-icons/md';
import { API_URL } from '../config';

const SellGarbage = () => {
    const [image, setImage] = useState(null);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [analysisResult, setAnalysisResult] = useState(null);
    const [detections, setDetections] = useState([]);
    const imgRef = useRef(null);
    const canvasRef = useRef(null);

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setImage(file);
            setPreview(URL.createObjectURL(file));
            setAnalysisResult(null);
            setDetections([]);
        }
    };

    const handleList = (item, count) => {
        alert(`Listed ${count} ${item}(s)`);
    };

    const handleAnalyze = async () => {
        if (!image) return;

        setLoading(true);
        const formData = new FormData();
        formData.append('image', image);

        try {
            const response = await fetch(`${API_URL}/analyze-garbage`, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                throw new Error('Analysis failed');
            }

            const data = await response.json();
            setAnalysisResult(data.counts);
            setDetections(data.raw_detections || []);
        } catch (error) {
            console.error('Error analyzing garbage:', error);
            alert('Failed to analyze image. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const imgEl = imgRef.current;
        const canvasEl = canvasRef.current;
        if (!imgEl || !canvasEl) return;
        const ctx = canvasEl.getContext('2d');
        const draw = () => {
            const w = imgEl.clientWidth || imgEl.naturalWidth || 0;
            const h = imgEl.clientHeight || imgEl.naturalHeight || 0;
            canvasEl.width = w;
            canvasEl.height = h;
            ctx.clearRect(0, 0, w, h);
            if (!detections || detections.length === 0) return;
            const scaleX = w / (imgEl.naturalWidth || w);
            const scaleY = h / (imgEl.naturalHeight || h);
            ctx.lineWidth = 2;
            ctx.font = '12px sans-serif';
            detections.forEach(det => {
                const [x, y, bw, bh] = det.box || [0, 0, 0, 0];
                const sx = x * scaleX;
                const sy = y * scaleY;
                const sw = bw * scaleX;
                const sh = bh * scaleY;
                ctx.strokeStyle = '#ff4d4f';
                ctx.fillStyle = 'rgba(255,77,79,0.2)';
                ctx.fillRect(sx, sy, sw, sh);
                ctx.strokeRect(sx, sy, sw, sh);
                const label = `${det.class} ${(det.confidence * 100).toFixed(1)}%`;
                const textX = Math.max(0, Math.min(w - 100, sx));
                const textY = Math.max(10, sy - 4);
                ctx.fillStyle = '#ff4d4f';
                ctx.fillText(label, textX, textY);
            });
        };
        draw();
        const onResize = () => draw();
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, [detections, preview]);

    return (
        <div className={styles.sectionContent}>
            <h2>Sell Your Recyclables</h2>
            <div className={styles.infoCard}>
                <p>Turn your waste into wealth! Upload a photo of your recyclables to count and list them.</p>
            </div>

            <div className={styles.uploadSection} style={{ marginTop: '20px', textAlign: 'center' }}>
                <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    style={{ display: 'none' }}
                    id="garbage-upload"
                />
                <label htmlFor="garbage-upload" style={{ cursor: 'pointer', display: 'inline-block' }}>
                    {preview ? (
                        <div style={{ position: 'relative', display: 'inline-block' }}>
                            <img
                                ref={imgRef}
                                src={preview}
                                alt="Preview"
                                style={{ maxWidth: '300px', maxHeight: '300px', borderRadius: '8px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}
                                onLoad={() => {
                                    const canvasEl = canvasRef.current;
                                    const imgEl = imgRef.current;
                                    if (canvasEl && imgEl) {
                                        canvasEl.width = imgEl.clientWidth || imgEl.naturalWidth || 0;
                                        canvasEl.height = imgEl.clientHeight || imgEl.naturalHeight || 0;
                                    }
                                }}
                            />
                            <canvas
                                ref={canvasRef}
                                style={{
                                    position: 'absolute',
                                    left: 0,
                                    top: 0,
                                    borderRadius: '8px',
                                    pointerEvents: 'none'
                                }}
                            />
                        </div>
                    ) : (
                        <div style={{ 
                            border: '2px dashed #ccc', 
                            padding: '40px', 
                            borderRadius: '8px', 
                            background: '#f8f9fa',
                            color: '#6c757d',
                            minWidth: '300px'
                        }}>
                            <MdCloudUpload size={48} />
                            <p>Click to upload an image of your garbage</p>
                        </div>
                    )}
                </label>

                {image && (
                    <div style={{ marginTop: '20px' }}>
                        <button 
                            onClick={handleAnalyze} 
                            disabled={loading}
                            style={{
                                padding: '10px 20px',
                                background: loading ? '#6c757d' : '#3498db',
                                color: 'white',
                                border: 'none',
                                borderRadius: '4px',
                                fontSize: '1rem',
                                cursor: loading ? 'not-allowed' : 'pointer'
                            }}
                        >
                            {loading ? 'Analyzing...' : 'Analyze Garbage'}
                        </button>
                    </div>
                )}
            </div>

            {analysisResult && (
                <div style={{ marginTop: '30px' }}>
                    <h3>Analysis Results</h3>
                    <div style={{ 
                        display: 'grid', 
                        gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', 
                        gap: '15px',
                        marginTop: '15px'
                    }}>
                        {Object.entries(analysisResult).map(([item, count]) => (
                            <div key={item} className={styles.welcomeCard} style={{ background: '#e8f6f3', border: '1px solid #d4efdf' }}>
                                <h4 style={{ textTransform: 'capitalize', margin: '0 0 10px 0' }}>{item}</h4>
                                <p style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#27ae60', margin: 0 }}>x {count}</p>
                                <button 
                                    onClick={() => handleList(item, count)}
                                    style={{ 
                                    marginTop: '15px', 
                                    width: '100%',
                                    padding: '8px', 
                                    background: '#2ecc71', 
                                    color: 'white', 
                                    border: 'none', 
                                    borderRadius: '4px', 
                                    cursor: 'pointer' 
                                }}>
                                    List {count} {item}(s)
                                </button>
                            </div>
                        ))}
                        {Object.keys(analysisResult).length === 0 && (
                            <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#e74c3c' }}>
                                <p>No objects detected. Try a clearer image or make sure items are separated.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default SellGarbage;
