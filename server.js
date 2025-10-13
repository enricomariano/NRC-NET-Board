const express = require('express');
const fs = require('fs');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const TOKEN_FILE = './token.json';

app.use(express.json());

// 🔧 Carica token da file
function loadToken() {
  if (fs.existsSync(TOKEN_FILE)) {
    return JSON.parse(fs.readFileSync(TOKEN_FILE));
  }
  return null;
}

// 💾 Salva token su file
function saveToken(data) {
  const expiresAt = Math.floor(Date.now() / 1000) + data.expires_in;
  fs.writeFileSync(TOKEN_FILE, JSON.stringify({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: expiresAt
  }, null, 2));
}

// 🔄 Refresh token
async function refreshToken(refresh_token) {
  const res = await axios.post('https://api.fitnesssyncer.com/api/oauth/access_token', null, {
    params: {
      grant_type: 'refresh_token',
      refresh_token,
      client_id: process.env.CLIENT_ID,
      client_secret: process.env.CLIENT_SECRET,
      redirect_uri: process.env.REDIRECT_URI
    }
  });
  saveToken(res.data);
  return res.data.access_token;
}

// 🔁 Callback OAuth2
app.get('/oauth/callback', async (req, res) => {
  const code = req.query.code;
  if (!code) return res.status(400).send('❌ Code mancante');

  try {
    const response = await axios.post('https://api.fitnesssyncer.com/api/oauth/access_token', null, {
      params: {
        grant_type: 'authorization_code',
        code,
        client_id: process.env.CLIENT_ID,
        client_secret: process.env.CLIENT_SECRET,
        redirect_uri: process.env.REDIRECT_URI
      }
    });

    saveToken(response.data);
    res.send('✅ Token ricevuto e salvato');
  } catch (err) {
    res.status(500).send('❌ Errore nello scambio del code');
  }
});

// ✅ Endpoint per sincronizzare attività Garmin
app.get('/api/garmin/sync', async (req, res) => {
  let token = loadToken();
  if (!token) return res.status(401).send('❌ Token mancante');

  const now = Math.floor(Date.now() / 1000);
  if (token.expires_at <= now) {
    try {
      const newAccessToken = await refreshToken(token.refresh_token);
      token.access_token = newAccessToken;
    } catch (err) {
      return res.status(500).send('❌ Errore nel refresh token');
    }
  }

  try {
    const response = await axios.get('https://api.fitnesssyncer.com/api/activities', {
      headers: {
        Authorization: `Bearer ${token.access_token}`
      }
    });
    res.json(response.data);
  } catch (err) {
    res.status(500).send('❌ Errore nella chiamata API');
  }
});

// 🛠️ Endpoint per caricare token manualmente
app.post('/api/token', (req, res) => {
  const { access_token, refresh_token, expires_at } = req.body;
  if (!access_token || !refresh_token || !expires_at) {
    return res.status(400).send('❌ Dati mancanti');
  }

  const tokenData = {
    access_token,
    refresh_token,
    expires_at
  };

  fs.writeFileSync(TOKEN_FILE, JSON.stringify(tokenData, null, 2));
  res.send('✅ Token salvato correttamente');
});

// 🌐 Endpoint root per test
app.get('/', (req, res) => {
  res.send('✅ FitnessSyncer Server è attivo!');
});

app.listen(PORT, () => {
  console.log(`🚀 Server avviato su http://localhost:${PORT}`);
});



