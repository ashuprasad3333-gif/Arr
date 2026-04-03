const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const geoip = require('geoip-lite');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Initialize SQLite database
const db = new sqlite3.Database('tracking.db');
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS visits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ip TEXT,
        userAgent TEXT,
        url TEXT,
        referrer TEXT,
        country TEXT,
        language TEXT,
        screen TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        sessionDuration INTEGER
    )`);
});

// Track visits
app.post('/api/track', (req, res) => {
    const { url, referrer, userAgent, language, screen } = req.body;
    const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress || req.socket.remoteAddress;
    const geo = geoip.lookup(ip);
    
    const stmt = db.prepare(`INSERT INTO visits (ip, userAgent, url, referrer, country, language, screen) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    stmt.run(ip, userAgent, url, referrer, geo?.country, language, screen, (err) => {
        if (err) {
            console.error('Database error:', err);
            res.status(500).json({ error: 'Failed to track visit' });
        } else {
            res.json({ success: true });
        }
        stmt.finalize();
    });
});

// Track scroll depth
app.post('/api/track-scroll', (req, res) => {
    res.json({ success: true });
});

// Get stats
app.get('/api/stats', (req, res) => {
    db.all(`
        SELECT 
            COUNT(*) as totalVisits,
            COUNT(DISTINCT ip) as uniqueVisitors,
            COUNT(*) FILTER (WHERE date(timestamp) = date('now')) as todayVisits
        FROM visits
    `, (err, rows) => {
        if (err) {
            res.status(500).json({ error: 'Database error' });
            return;
        }
        const stats = rows[0];
        stats.avgSession = 45; // Placeholder - implement proper session tracking
        res.json(stats);
    });
});

// Get recent visitors
app.get('/api/visitors', (req, res) => {
    db.all(`
        SELECT ip, userAgent, country, url, timestamp 
        FROM visits 
        ORDER BY timestamp DESC 
        LIMIT 50
    `, (err, rows) => {
        if (err) {
            res.status(500).json({ error: 'Database error' });
            return;
        }
        res.json(rows);
    });
});

// Serve the dashboard
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`🚀 Tracking server running on http://localhost:${PORT}`);
});