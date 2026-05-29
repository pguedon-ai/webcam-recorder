const express = require('express');
const multer = require('multer');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;
const DATA_DIR = '/app/data';
const VIDEOS_DIR = path.join(DATA_DIR, 'videos');
const DB_PATH = path.join(DATA_DIR, 'videos.db');

// Ensure directories exist
if (!fs.existsSync(VIDEOS_DIR)) fs.mkdirSync(VIDEOS_DIR, { recursive: true });

// Database setup
const db = new Database(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    original_name TEXT,
    title TEXT,
    size INTEGER,
    duration REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Multer storage config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, VIDEOS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.webm';
    cb(null, `video_${Date.now()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB max
});

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Serve video files
app.use('/videos', express.static(VIDEOS_DIR));

// GET /api/videos - list all videos
app.get('/api/videos', (req, res) => {
  const videos = db.prepare('SELECT * FROM videos ORDER BY created_at DESC').all();
  res.json(videos);
});

// POST /api/upload - upload a video
app.post('/api/upload', upload.single('video'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const title = req.body.title || `Vidéo du ${new Date().toLocaleDateString('fr-FR')}`;
  const duration = parseFloat(req.body.duration) || null;

  const stmt = db.prepare(
    'INSERT INTO videos (filename, original_name, title, size, duration) VALUES (?, ?, ?, ?, ?)'
  );
  const result = stmt.run(req.file.filename, req.file.originalname, title, req.file.size, duration);

  res.json({
    id: result.lastInsertRowid,
    filename: req.file.filename,
    title,
    size: req.file.size
  });
});

// DELETE /api/videos/:id - delete a video
app.delete('/api/videos/:id', (req, res) => {
  const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(req.params.id);
  if (!video) return res.status(404).json({ error: 'Video not found' });

  const filePath = path.join(VIDEOS_DIR, video.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

  db.prepare('DELETE FROM videos WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(500).json({ error: err.message });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Webcam Recorder running on port ${PORT}`);
});
