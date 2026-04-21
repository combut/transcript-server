const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'TruthLens API running' });
});

// Transcript endpoint
app.get('/transcript/:videoId', async (req, res) => {
  const { videoId } = req.params;

  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return res.status(400).json({ error: 'Invalid video ID' });
  }

  try {
    const transcript = await getTranscript(videoId);
    if (!transcript) {
      return res.status(404).json({ error: 'No captions found for this video. Try a video that has captions enabled.' });
    }
    res.json({ transcript });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function getTranscript(videoId) {
  // Fetch the YouTube watch page
  const pageRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    }
  });

  const html = await pageRes.text();

  // Extract caption tracks
  const captionMatch = html.match(/"captionTracks":(\[.*?\])/);
  if (!captionMatch) return null;

  let tracks;
  try {
    tracks = JSON.parse(captionMatch[1]);
  } catch(e) {
    return null;
  }

  if (!tracks.length) return null;

  // Prefer English, fallback to first available
  const track = tracks.find(t => t.languageCode === 'en' && !t.kind) ||
                tracks.find(t => t.languageCode === 'en') ||
                tracks.find(t => !t.kind) ||
                tracks[0];

  if (!track?.baseUrl) return null;

  // Fetch the actual captions
  const capRes = await fetch(track.baseUrl + '&fmt=json3');
  const capData = await capRes.json();

  if (!capData.events) return null;

  const text = capData.events
    .filter(e => e.segs)
    .map(e => e.segs.map(s => s.utf8 || '').join(''))
    .join(' ')
    .replace(/\[.*?\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return text.length > 50 ? text : null;
}

app.listen(PORT, () => {
  console.log(`TruthLens API running on port ${PORT}`);
});
