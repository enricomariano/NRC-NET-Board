const express = require('express');
const fs = require('fs');
const axios = require('axios');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

const TOKEN_FILE = './token.json';

function loadToken() {
  if (fs.existsSync(TOKEN_FILE)) {
    return JSON.parse(fs.readFileSync(TOKEN_FILE));
  }
  return null;
}

function saveToken(data) {
  const expiresAt = Math.floor(Date.now() / 1000) + data.expires_in;
  fs.writeFileSync(TOKEN_FILE, JSON.stringify({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: expiresAt
  }, null, 2));
}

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

app.get('/api/garmin/sync', async (req, res) => {
  let token = loadToken();
  if (!token) return res.status(401).send('Token mancante');

  const now = Math.floor(Date.now() / 1000);
  if (token.expires_at <= now) {
    try {
      const newAccessToken = await refreshToken(token.refresh_token);
      token.access_token = newAccessToken;
    } catch (err) {
      return res.status(500).send('Errore nel refresh token');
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
    res.status(500).send('Errore nella chiamata API');
  }
});

app.listen(PORT, () => {
  console.log(`✅ Server avviato su http://localhost:${PORT}`);
});

