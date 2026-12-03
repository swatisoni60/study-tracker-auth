// Runs against PGlite, an in-process Postgres, so no database account is needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { PGlite } = require('@electric-sql/pglite');
const { configure } = require('../src/routes');

test('auth, validation and per-user data', async (t) => {
  const db = new PGlite();
  await db.exec(fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8'));
  const server = configure(express(), db).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => { server.closeAllConnections(); server.close(); await db.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;

  // Each client keeps its own cookie, like a separate browser.
  function client() {
    let cookie = '';
    const call = async (url, method = 'GET', body) => {
      const res = await fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: body && JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: res.status, set, data: res.status === 204 ? null : await res.json() };
    };
    call.cookie = () => cookie;
    return call;
  }

  const asha = client();
  const ravi = client();
  const guest = client();
  const login = { email: 'asha@example.com', password: 'correct-horse' };

  await t.test('signed-out requests are refused', async () => {
    for (const [url, method] of [['/api/me'], ['/api/tasks'], ['/api/subjects'],
      ['/api/subjects', 'POST'], ['/api/tasks', 'POST'], ['/api/tasks/1', 'PATCH'],
      ['/api/tasks/1', 'DELETE'], ['/api/subjects/1', 'DELETE']]) {
      assert.equal((await guest(url, method)).status, 401, `${method} ${url}`);
    }
  });

  await t.test('register stores a hash, not the password', async () => {
    assert.equal((await asha('/api/register', 'POST', { email: 'bad', password: 'longenough' })).status, 400);
    assert.equal((await asha('/api/register', 'POST', { ...login, password: 'short' })).status, 400);
    const res = await asha('/api/register', 'POST', login);
    assert.equal(res.status, 201);
    assert.match(res.set, /HttpOnly/);
    assert.match(res.set, /SameSite=Lax/);
    const { rows } = await db.query('SELECT password_hash FROM users');
    assert.match(rows[0].password_hash, /^\$2[aby]\$12\$/);
    assert.equal((await guest('/api/register', 'POST', { ...login, email: 'ASHA@example.com' })).status, 409);
    assert.equal((await ravi('/api/register', 'POST', { email: 'ravi@example.com', password: 'battery-staple' })).status, 201);
  });

  await t.test('users only see and change their own data', async () => {
    const subject = (await asha('/api/subjects', 'POST', { name: 'Databases' })).data;
    const task = (await asha('/api/tasks', 'POST', { title: 'ER diagram', subject_id: subject.id, due_date: '2026-12-10' })).data;
    assert.equal(task.due_date, '2026-12-10');
    assert.equal((await asha('/api/subjects', 'POST', { name: 'databases' })).status, 409);

    assert.deepEqual((await ravi('/api/subjects')).data, []);
    assert.deepEqual((await ravi('/api/tasks')).data, []);
    assert.equal((await ravi('/api/tasks', 'POST', { title: 'x', subject_id: subject.id })).status, 400);
    assert.equal((await ravi(`/api/tasks/${task.id}`, 'PATCH', { done: true })).status, 404);
    assert.equal((await ravi(`/api/tasks/${task.id}`, 'DELETE')).status, 404);
    assert.equal((await ravi(`/api/subjects/${subject.id}`, 'DELETE')).status, 404);
    // The same name is fine for a different user.
    assert.equal((await ravi('/api/subjects', 'POST', { name: 'Databases' })).status, 201);

    const [mine] = (await asha('/api/tasks')).data;
    assert.equal(mine.done, false);
    assert.equal((await asha(`/api/tasks/${task.id}`, 'PATCH', { done: true })).data.done, true);
    assert.equal((await asha('/api/tasks/99999999999', 'DELETE')).status, 404);
  });

  await t.test('logout ends the session and login restores access', async () => {
    const oldCookie = asha.cookie();
    assert.equal((await asha('/api/logout', 'POST')).status, 204);
    const replay = await fetch(`${base}/api/tasks`, { headers: { Cookie: oldCookie } });
    assert.equal(replay.status, 401);
    assert.equal((await asha('/api/login', 'POST', { ...login, password: 'wrong-password' })).status, 401);
    assert.equal((await asha('/api/login', 'POST', { email: 'no@example.com', password: 'wrong-password' })).status, 401);
    assert.equal((await asha('/api/login', 'POST', login)).status, 200);
    assert.equal((await asha('/api/tasks')).data.length, 1);
  });
});
