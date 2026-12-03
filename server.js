const express = require('express');
const { Pool } = require('pg');
const { configure } = require('./src/routes');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set. See the README.');
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
pool.on('error', (err) => console.error('Database connection error:', err.message));

const app = configure(express(), pool);
module.exports = app; // Vercel uses this export.

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Study Tracker running at http://localhost:${port}`));
}
