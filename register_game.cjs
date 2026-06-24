const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = '/servers/cloud/hub.db';
console.log(`Connecting to Hub database at ${dbPath}...`);

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Failed to connect to Hub database:', err.message);
    process.exit(1);
  }
  console.log('Connected successfully.');
});

db.serialize(() => {
  // 1. Register Sudoku Neon Application
  const appId = 'sudoku-neon';
  const isProd = process.env.DEPLOY_ENV === 'production';
  const devUrl = 'http://localhost:28007';
  const prodUrl = 'https://mysudoku.org';

  db.get('SELECT id, prod_url FROM apps WHERE id = ?', [appId], (err, row) => {
    if (err) {
      console.error('Error querying apps table:', err.message);
      process.exit(1);
    }

    const now = new Date().toISOString();
    const appData = {
      title: "Sudoku Neon",
      developer: "KBS Cloud Games",
      publisher: "KBS Cloud",
      release_date: "June 2026",
      description: "Solve matrix logic puzzles, decipher synthwave neon nodes, and sync your decryptions across device nodes.",
      full_description: "Welcome to Sudoku Neon, a Zen Cyberpunk logical decryption grid. Decipher the matrix values in standard easy, medium, hard, or expert difficulty modules. Features local offline play and secure backup syncing via the KBS Cloud SSO framework.",
      tags: JSON.stringify(["Puzzle", "Logic", "Singleplayer", "Synthwave", "Cyberpunk"]),
      features: JSON.stringify([
        "Canvas-rendered neon-aesthetic interactive grid",
        "Multiple difficulty levels: Easy, Medium, Hard, Expert",
        "Seamless local storage backup and cloud sync integration",
        "Google Chrome, desktop Electron, and Android Capacitor build configurations"
      ]),
      system_requirements: JSON.stringify({
        os: "Ubuntu 22.04+, Windows 10/11, Android 10+, macOS 12+",
        cpu: "Intel Core i3 / AMD Ryzen 3 or better",
        memory: "2 GB RAM",
        graphics: "Integrated Graphics",
        storage: "50 MB available space"
      }),
      dev_url: devUrl,
      github_url: "https://github.com/kbs-cloud/sudoku-neon",
      download_url: "https://github.com/kbs-cloud/sudoku-neon/releases",
      cover_image: "/sudoku_neon_cover.png",
      icon: "🧩",
      is_online: 1,
      is_multiplayer: 0,
      app_token: "sudoku_neon_token_dev_777",
      updated_at: now
    };

    if (isProd) {
      appData.prod_url = prodUrl;
    }

    if (row) {
      console.log(`Application "${appId}" is already registered in the Hub. Updating record...`);
      const setClause = Object.keys(appData).map(k => `${k} = ?`).join(', ');
      const sql = `UPDATE apps SET ${setClause} WHERE id = ?`;
      const values = [...Object.values(appData), appId];

      db.run(sql, values, (updErr) => {
        if (updErr) {
          console.error('Failed to update application:', updErr.message);
          process.exit(1);
        }
        console.log(`Application "${appId}" updated successfully.`);
      });
    } else {
      console.log(`Registering application "${appId}"...`);
      const insertData = { id: appId, ...appData, created_at: now };
      if (!isProd) {
        insertData.prod_url = null;
      }
      const fields = Object.keys(insertData);
      const placeholders = fields.map(() => '?').join(', ');
      const sql = `INSERT INTO apps (${fields.join(', ')}) VALUES (${placeholders})`;
      
      db.run(sql, Object.values(insertData), (insErr) => {
        if (insErr) {
          console.error('Failed to register application:', insErr.message);
          process.exit(1);
        }
        console.log(`Application "${appId}" registered successfully.`);
      });
    }
  });

  // 2. Register Achievements
  const achievements = [
    {
      id: 'sudoku_first_victory',
      app_id: appId,
      title: "First Matrix Decoded",
      description: "Successfully cleared your first Sudoku Neon matrix.",
      icon: "🧩",
      xp_value: 100,
      hidden: 0
    },
    {
      id: 'sudoku_expert_solver',
      app_id: appId,
      title: "Expert Decryptor",
      description: "Successfully solved an Expert difficulty Sudoku Neon matrix.",
      icon: "⚡",
      xp_value: 300,
      hidden: 0
    },
    {
      id: 'sudoku_speed_demon',
      app_id: appId,
      title: "Speed Decryption",
      description: "Cleared any Sudoku Neon matrix in under 5 minutes.",
      icon: "⏳",
      xp_value: 200,
      hidden: 0
    },
    {
      id: 'sudoku_sync_master',
      app_id: appId,
      title: "Cloud Decryption Node Link",
      description: "Synchronized your decryption matrix status online for the first time.",
      icon: "📡",
      xp_value: 100,
      hidden: 0
    }
  ];

  achievements.forEach((ach) => {
    db.get('SELECT id FROM achievements WHERE id = ?', [ach.id], (err, row) => {
      if (err) {
        console.error(`Error querying achievements for ${ach.id}:`, err.message);
        return;
      }

      if (row) {
        console.log(`Achievement "${ach.id}" is already registered.`);
      } else {
        console.log(`Registering achievement "${ach.id}"...`);
        const now = new Date().toISOString();
        db.run(
          'INSERT INTO achievements (id, app_id, title, description, icon, xp_value, hidden, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [ach.id, ach.app_id, ach.title, ach.description, ach.icon, ach.xp_value, ach.hidden, now],
          (insErr) => {
            if (insErr) {
              console.error(`Failed to register achievement "${ach.id}":`, insErr.message);
            } else {
              console.log(`Achievement "${ach.id}" registered successfully.`);
            }
          }
        );
      }
    });
  });
});
