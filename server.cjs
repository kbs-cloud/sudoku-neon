// Load environment variables from .env file if it exists
try {
  const fs = require('fs');
  const path = require('path');
  const envPath = path.resolve(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
} catch (e) {
  console.warn('Failed to load local environment file:', e.message);
}

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cookieParser = require('cookie-parser');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.BACKEND_PORT || 20007;

// Initialize SQLite database
const dbPath = process.env.DATABASE_PATH || path.join(__dirname, 'sudoku-neon.db');
// Ensure parent directory exists
try {
  const fs = require('fs');
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
} catch (e) {
  console.error('Failed to create database directory:', e);
}

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Database connection failed:', err.message);
  } else {
    console.log(`Connected to ${dbPath} SQLite database.`);
  }
});

// Setup database tables
db.serialize(() => {
  db.run("PRAGMA journal_mode=WAL");
  
  // Users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      email TEXT PRIMARY KEY,
      display_name TEXT,
      password_hash TEXT,
      is_google_linked INTEGER DEFAULT 0,
      games_played INTEGER DEFAULT 0,
      games_won INTEGER DEFAULT 0,
      created_at TEXT
    )
  `);

  // Sessions table
  db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      email TEXT,
      expires_at TEXT,
      csrf_token TEXT
    )
  `);

  // Matches table
  db.run(`
    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      owner_email TEXT,
      difficulty TEXT,
      board_initial TEXT,
      board_current TEXT,
      board_notes TEXT,
      board_solution TEXT,
      time_spent INTEGER,
      status TEXT,
      created_at TEXT,
      updated_at TEXT
    )
  `);
  console.log('Database tables verified/created successfully.');
});

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(cookieParser());
app.use(cors({
  origin: true,
  credentials: true
}));

// In-memory pending auth requests for Electron browser-based polling
const pendingAuths = new Map();

// Periodic cleanup of expired tokens (> 5 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [token, data] of pendingAuths.entries()) {
    if (now - data.createdAt > 5 * 60 * 1000) {
      pendingAuths.delete(token);
    }
  }
}, 60000);

// CSRF Initialisation
app.get('/api/csrf-init', (req, res) => {
  const csrfToken = crypto.randomBytes(24).toString('hex');
  res.cookie('csrf_token', csrfToken, {
    httpOnly: false,
    path: '/',
    sameSite: 'lax',
    secure: (req.secure || req.headers['x-forwarded-proto'] === 'https') && req.hostname !== 'localhost' && req.hostname !== '127.0.0.1'
  });
  res.status(200).json({ success: true, csrfToken });
});

// CSRF Validation Middleware
function validateCSRF(req, res, next) {
  if (req.headers['x-session-id']) {
    return next();
  }
  const cookieToken = req.cookies['csrf_token'];
  const headerToken = req.headers['x-csrf-token'];
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    console.warn('CSRF validation failed.');
    return res.status(403).json({ error: 'CSRF token validation failed.' });
  }
  next();
}

// Session User Retrieval Helper
function getSessionUser(req, callback) {
  const headerSessionId = req.headers['x-session-id'];
  const cookieSessionId = req.cookies['session_id'];

  if (!headerSessionId && !cookieSessionId) {
    return callback(null, null);
  }

  const now = new Date().toISOString();

  const querySession = (sid, next) => {
    db.get(
      `SELECT u.email, u.display_name, u.is_google_linked, u.games_played, u.games_won, u.password_hash 
       FROM sessions s 
       JOIN users u ON s.email = u.email 
       WHERE s.id = ? AND s.expires_at > ?`,
      [sid, now],
      (err, row) => {
        if (err || !row) return next(null);
        next({
          email: row.email,
          displayName: row.display_name,
          isGoogleLinked: row.is_google_linked === 1,
          hasPassword: row.password_hash !== null && row.password_hash !== undefined,
          stats: { gamesPlayed: row.games_played, gamesWon: row.games_won }
        });
      }
    );
  };

  if (headerSessionId) {
    querySession(headerSessionId, (user) => {
      if (user) {
        return callback(null, user);
      }
      if (cookieSessionId) {
        querySession(cookieSessionId, (cookieUser) => {
          callback(null, cookieUser);
        });
      } else {
        callback(null, null);
      }
    });
  } else {
    querySession(cookieSessionId, (user) => {
      callback(null, user);
    });
  }
}

// --- AUTHENTICATION ENDPOINTS ---

app.get('/api/auth/callback', async (req, res) => {
  const { code, state } = req.query;

  if (!code) {
    return res.status(400).send('Missing authorization code.');
  }

  const stateParams = new URLSearchParams(state || '');
  const isElectron = stateParams.get('source') === 'electron';
  const token = stateParams.get('token') || '';
  const isIframe = req.query.source === 'iframe';

  try {
    const authServerUrl = process.env.AUTH_SERVER_URL || 'http://localhost:20001';
    const tokenRes = await fetch(`${authServerUrl}/api/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, client_id: 'sudoku-neon' })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.success) {
      throw new Error(tokenData.error || 'Failed to exchange auth token.');
    }

    const { email, displayName } = tokenData.user;
    const finalDisplayName = displayName || email.split('@')[0];

    db.get('SELECT email FROM users WHERE email = ?', [email], (err, user) => {
      const finalizeLogin = () => {
        const sessionId = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const csrfToken = crypto.randomBytes(24).toString('hex');
        const oldSessionId = req.cookies['session_id'];

        const insertSession = () => db.run(
          'INSERT INTO sessions (id, email, expires_at, csrf_token) VALUES (?, ?, ?, ?)',
          [sessionId, email, expiresAt, csrfToken],
          (sessionErr) => {
            if (sessionErr) {
              if (isElectron && token) {
                pendingAuths.set(token, { error: 'session_fail', createdAt: Date.now() });
                return renderAuthResponseHtml(res, 'Session Error', 'SESSION DEPLOYMENT FAILURE', 'Failed to generate user session.', false);
              }
              if (isIframe) {
                return res.status(500).send('Session generation failed.');
              }
              return res.redirect('/?error=session_fail');
            }

            res.cookie('session_id', sessionId, {
              httpOnly: true,
              path: '/',
              sameSite: 'lax',
              secure: (req.secure || req.headers['x-forwarded-proto'] === 'https') && req.hostname !== 'localhost' && req.hostname !== '127.0.0.1',
              maxAge: 24 * 60 * 60 * 1000
            });

            res.cookie('csrf_token', csrfToken, {
              httpOnly: false,
              path: '/',
              sameSite: 'lax',
              secure: (req.secure || req.headers['x-forwarded-proto'] === 'https') && req.hostname !== 'localhost' && req.hostname !== '127.0.0.1',
              maxAge: 24 * 60 * 60 * 1000
            });

            if (isElectron && token) {
              pendingAuths.set(token, { sessionId, createdAt: Date.now() });
              return renderAuthResponseHtml(res, 'Authenticated', 'PROTOCOL ESTABLISHED', 'Authenticated successfully. You can close this tab now.', true);
            }

            if (isIframe) {
              return res.send(`
                <!DOCTYPE html>
                <html>
                  <body>
                    <script>
                      window.parent.postMessage({ type: 'SSO_LOGIN_SUCCESS' }, window.location.origin);
                    </script>
                  </body>
                </html>
              `);
            }

            res.redirect('/');
          }
        );

        if (oldSessionId) {
          db.run('DELETE FROM sessions WHERE id = ?', [oldSessionId], insertSession);
        } else {
          insertSession();
        }
      };

      if (user) {
        db.run('UPDATE users SET display_name = ? WHERE email = ?', [finalDisplayName, email], () => {
          finalizeLogin();
        });
      } else {
        const now = new Date().toISOString();
        db.run(
          'INSERT INTO users (email, display_name, password_hash, is_google_linked, created_at) VALUES (?, ?, NULL, 0, ?)',
          [email, finalDisplayName, now],
          () => {
            finalizeLogin();
          }
        );
      }
    });
  } catch (error) {
    console.error('SSO callback exchange failed:', error);
    if (isElectron && token) {
      pendingAuths.set(token, { error: 'oauth_failed', createdAt: Date.now() });
      return renderAuthResponseHtml(res, 'Auth Error', 'AUTHENTICATION FAILURE', 'Failed to link SSO session.', false);
    }
    if (isIframe) {
      return res.status(500).send('SSO exchange failed.');
    }
    res.redirect('/?error=sso_failed');
  }
});

app.get('/api/me', (req, res) => {
  getSessionUser(req, (err, user) => {
    if (err || !user) return res.status(401).json({ error: 'Unauthorized.' });
    res.status(200).json({ success: true, user });
  });
});

app.post('/api/logout', (req, res) => {
  const sessionId = req.cookies['session_id'] || req.headers['x-session-id'];
  if (sessionId) {
    db.run('DELETE FROM sessions WHERE id = ?', [sessionId]);
  }
  res.clearCookie('session_id', { path: '/' });
  res.clearCookie('csrf_token', { path: '/' });
  res.status(200).json({ success: true, message: 'Logged out successfully.' });
});

// Asymmetric JWT helper verification for SLO logout
function verifyJWT(token, publicKeyPem) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, signatureB64] = parts;
    const data = headerB64 + '.' + payloadB64;
    const signature = Buffer.from(signatureB64, 'base64url');

    const verify = crypto.createVerify('SHA256');
    verify.update(data);
    const isValid = verify.verify(publicKeyPem, signature);

    if (!isValid) return null;

    const payloadJson = Buffer.from(payloadB64, 'base64url').toString('utf8');
    return JSON.parse(payloadJson);
  } catch (e) {
    return null;
  }
}

app.post('/api/auth/backchannel-logout', async (req, res) => {
  const { logout_token } = req.body;
  if (!logout_token) {
    return res.status(400).json({ error: 'Missing logout_token.' });
  }

  try {
    const authServerUrl = process.env.AUTH_SERVER_URL || 'http://localhost:20001';
    const certsRes = await fetch(`${authServerUrl}/api/auth/certs`);
    if (!certsRes.ok) {
      throw new Error(`Failed to fetch certs from auth server: ${certsRes.status}`);
    }
    const { keys } = await certsRes.json();
    const activeKey = keys?.find(k => k.kid === 'sso-key-1');
    if (!activeKey || !activeKey.pem) {
      throw new Error('Active public key not found in auth certs.');
    }

    const payload = verifyJWT(logout_token, activeKey.pem);
    if (!payload) {
      return res.status(401).json({ error: 'Invalid logout token signature.' });
    }

    const now = Math.floor(Date.now() / 1000);
    if (payload.iss !== 'kbs-auth') {
      return res.status(401).json({ error: 'Invalid issuer.' });
    }
    if (payload.aud !== 'sudoku-neon') {
      return res.status(401).json({ error: 'Invalid audience.' });
    }
    if (payload.exp < now) {
      return res.status(401).json({ error: 'Logout token expired.' });
    }

    const email = payload.sub;
    if (!email) {
      return res.status(400).json({ error: 'Missing subject (email).' });
    }

    db.run('DELETE FROM sessions WHERE email = ?', [email], (err) => {
      if (err) {
        console.error('Error clearing sessions for email:', email, err.message);
        return res.status(500).json({ error: 'Database error clearing sessions.' });
      }
      console.log(`[Back-Channel Logout] Cleared local sudoku-neon sessions for ${email}`);
      res.status(200).json({ success: true, message: 'Sessions cleared successfully.' });
    });
  } catch (error) {
    console.error('[Back-Channel Logout] Verification failed:', error.message);
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/auth/poll', (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.status(400).json({ error: 'Missing token parameter.' });
  }

  const auth = pendingAuths.get(token);
  if (!auth) {
    return res.status(200).json({ status: 'pending' });
  }

  if (auth.error) {
    pendingAuths.delete(token);
    return res.status(200).json({ status: 'error', error: auth.error });
  }

  pendingAuths.delete(token);
  return res.status(200).json({ status: 'success', sessionId: auth.sessionId });
});

function renderAuthResponseHtml(res, title, header, message, isSuccess) {
  const primaryColor = isSuccess ? '#00f0ff' : '#ff007f';
  const shadowColor = isSuccess ? 'rgba(0, 240, 255, 0.2)' : 'rgba(255, 0, 127, 0.2)';
  res.send(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>${title}</title>
        <link href="https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap" rel="stylesheet">
        <style>
          body {
            background-color: #05030d;
            color: ${primaryColor};
            font-family: 'Share Tech Mono', monospace;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            text-align: center;
          }
          .container {
            border: 1px solid ${primaryColor};
            padding: 40px;
            background: rgba(0,0,0,0.85);
            box-shadow: 0 0 30px ${shadowColor};
            border-radius: 4px;
            max-width: 450px;
          }
          h1 {
            color: #ff00ff;
            font-size: 24px;
            margin-bottom: 20px;
          }
          p {
            font-size: 15px;
            line-height: 1.6;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>${header}</h1>
          <p>${message}</p>
        </div>
      </body>
    </html>
  `);
}

const HUB_API_URL = process.env.HUB_API_URL || 'http://localhost:20000';
const HUB_APP_TOKEN = process.env.HUB_APP_TOKEN || 'sudoku_neon_token_dev_777';

async function unlockHubAchievement(email, achievementId) {
  try {
    const res = await fetch(`${HUB_API_URL}/api/games-api/achievements/unlock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Token': HUB_APP_TOKEN
      },
      body: JSON.stringify({ email, achievementId })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      console.log(`Unlocked achievement ${achievementId} for ${email} in Hub.`);
    }
  } catch (err) {
    console.error(`Failed to connect to Hub achievements API:`, err.message);
  }
}

// --- SYNC & STATS API ENDPOINTS ---

app.post('/api/stats', validateCSRF, (req, res) => {
  const { won, difficulty, timeSpent } = req.body;
  getSessionUser(req, (err, user) => {
    if (err || !user) return res.status(401).json({ error: 'Unauthorized.' });

    const wonInc = won ? 1 : 0;
    db.run(
      'UPDATE users SET games_played = games_played + 1, games_won = games_won + ? WHERE email = ?',
      [wonInc, user.email],
      (updErr) => {
        if (updErr) return res.status(500).json({ error: 'Failed to update stats.' });
        
        // Trigger achievements
        if (won) {
          unlockHubAchievement(user.email, 'sudoku_first_victory');
          if (difficulty === 'expert') {
            unlockHubAchievement(user.email, 'sudoku_expert_solver');
          }
          if (timeSpent && timeSpent < 300) {
            unlockHubAchievement(user.email, 'sudoku_speed_demon');
          }
        }

        db.get('SELECT games_played, games_won FROM users WHERE email = ?', [user.email], (selErr, row) => {
          if (selErr || !row) return res.status(200).json({ success: true });

          res.status(200).json({
            success: true,
            stats: { gamesPlayed: row.games_played, gamesWon: row.games_won }
          });
        });
      }
    );
  });
});

// Bulk sync endpoint (Offline/Online Sync)
app.post('/api/sync', validateCSRF, (req, res) => {
  getSessionUser(req, (err, user) => {
    if (err || !user) return res.status(401).json({ error: 'Unauthorized.' });
    
    const { matches } = req.body;
    if (!Array.isArray(matches)) {
      return res.status(400).json({ error: 'Invalid matches array.' });
    }

    const email = user.email;

    // Process each client match sequentially
    const syncNextMatch = (index, callback) => {
      if (index >= matches.length) {
        return callback();
      }

      const clientMatch = matches[index];
      if (!clientMatch || !clientMatch.id) {
        return syncNextMatch(index + 1, callback);
      }

      // Check if match already exists on server
      db.get('SELECT * FROM matches WHERE id = ?', [clientMatch.id], (dbErr, serverMatch) => {
        if (dbErr) {
          console.error(`Sync select error for ${clientMatch.id}:`, dbErr.message);
          return syncNextMatch(index + 1, callback);
        }

        const initialStr = typeof clientMatch.initialGrid === 'string' ? clientMatch.initialGrid : JSON.stringify(clientMatch.initialGrid);
        const currentStr = typeof clientMatch.currentGrid === 'string' ? clientMatch.currentGrid : JSON.stringify(clientMatch.currentGrid);
        const notesStr = typeof clientMatch.notesGrid === 'string' ? clientMatch.notesGrid : JSON.stringify(clientMatch.notesGrid);
        const solutionStr = typeof clientMatch.solutionGrid === 'string' ? clientMatch.solutionGrid : JSON.stringify(clientMatch.solutionGrid);

        if (!serverMatch) {
          // 1. Match doesn't exist on server - insert it
          db.run(
            `INSERT INTO matches (
              id, owner_email, difficulty, board_initial, board_current, board_notes, board_solution, time_spent, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              clientMatch.id,
              email,
              clientMatch.difficulty,
              initialStr,
              currentStr,
              notesStr,
              solutionStr,
              clientMatch.timeSpent,
              clientMatch.status,
              clientMatch.createdAt,
              clientMatch.updatedAt
            ],
            (insErr) => {
              if (insErr) {
                console.error(`Sync insert error for ${clientMatch.id}:`, insErr.message);
              }
              syncNextMatch(index + 1, callback);
            }
          );
        } else {
          // 2. Match exists on server - compare modification times
          const clientTime = new Date(clientMatch.updatedAt).getTime();
          const serverTime = new Date(serverMatch.updated_at).getTime();

          if (clientTime > serverTime) {
            // Client version is newer - update server
            db.run(
              `UPDATE matches SET 
                board_current = ?, board_notes = ?, time_spent = ?, status = ?, updated_at = ?
               WHERE id = ?`,
              [
                currentStr,
                notesStr,
                clientMatch.timeSpent,
                clientMatch.status,
                clientMatch.updatedAt,
                clientMatch.id
              ],
              (updErr) => {
                if (updErr) {
                  console.error(`Sync update error for ${clientMatch.id}:`, updErr.message);
                }
                syncNextMatch(index + 1, callback);
              }
            );
          } else {
            // Server version is newer (or same) - server wins, skip updating DB
            syncNextMatch(index + 1, callback);
          }
        }
      });
    };

    // Begin sync loop
    syncNextMatch(0, () => {
      // Unlock Sync achievement in Hub
      unlockHubAchievement(email, 'sudoku_sync_master');

      // Fetch all matches for the owner
      db.all('SELECT * FROM matches WHERE owner_email = ?', [email], (fetchErr, rows) => {
        if (fetchErr) {
          return res.status(500).json({ error: 'Failed to fetch synced matches.' });
        }

        const consolidated = rows.map(row => {
          let initialGrid = [];
          let currentGrid = [];
          let notesGrid = [];
          let solutionGrid = [];

          try { initialGrid = JSON.parse(row.board_initial); } catch (e) {}
          try { currentGrid = JSON.parse(row.board_current); } catch (e) {}
          try { notesGrid = JSON.parse(row.board_notes); } catch (e) {}
          try { solutionGrid = JSON.parse(row.board_solution); } catch (e) {}

          return {
            id: row.id,
            difficulty: row.difficulty,
            initialGrid,
            currentGrid,
            notesGrid,
            solutionGrid,
            timeSpent: row.time_spent,
            status: row.status,
            createdAt: row.created_at,
            updatedAt: row.updated_at
          };
        });

        res.status(200).json({ success: true, matches: consolidated });
      });
    });
  });
});

// Helper to render custom 404 HTML page for missing resources
function send404Page(req, res) {
  res.status(404).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>404 - Page Not Found | Sudoku Neon</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background-color: #0b0f19;
      color: #f3f4f6;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 24px;
    }
    .card {
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 16px;
      padding: 48px 36px;
      max-width: 480px;
      width: 100%;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7);
    }
    .badge {
      display: inline-block;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #818cf8;
      background: rgba(99, 102, 241, 0.15);
      border: 1px solid rgba(99, 102, 241, 0.3);
      padding: 4px 12px;
      border-radius: 9999px;
      margin-bottom: 20px;
    }
    h1 {
      font-size: 28px;
      font-weight: 800;
      color: #ffffff;
      margin-bottom: 12px;
    }
    p {
      color: #9ca3af;
      font-size: 15px;
      line-height: 1.6;
      margin-bottom: 28px;
    }
    code {
      background: #1f2937;
      color: #f43f5e;
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 14px;
      font-family: monospace;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
      color: #ffffff;
      font-weight: 600;
      font-size: 15px;
      padding: 12px 24px;
      border-radius: 10px;
      text-decoration: none;
      box-shadow: 0 4px 14px 0 rgba(79, 70, 229, 0.4);
      transition: all 0.2s ease;
    }
    .btn:hover {
      transform: translateY(-1px);
      box-shadow: 0 6px 20px 0 rgba(79, 70, 229, 0.6);
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">404 Error</div>
    <h1>Page Not Found</h1>
    <p>The page <code>${req.path}</code> is no longer hosted or has been moved.</p>
    <a href="/" class="btn">Return to Homepage</a>
  </div>
</body>
</html>`);
}

// Serve frontend build output assets statically in production
app.use(express.static(path.join(__dirname, 'dist')));

app.get('*splat', (req, res, next) => {
  if (req.path === '/' || req.path === '/index.html') {
    return res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  }
  if (req.path.startsWith('/api')) {
    return next();
  }
  send404Page(req, res);
});

// Start Express server
app.listen(PORT, () => {
  console.log(`Backend server listening at http://localhost:${PORT}`);
});
