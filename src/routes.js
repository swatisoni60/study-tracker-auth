const path = require('node:path');
const express = require('express');
const validate = require('./validate');
const { addAuthRoutes } = require('./auth');

const TASK_QUERY = `
  SELECT t.id, t.title, to_char(t.due_date, 'YYYY-MM-DD') AS due_date, t.done,
         t.subject_id, s.name AS subject
  FROM tasks t JOIN subjects s ON s.id = t.subject_id`;

// Every query on subjects and tasks filters by req.user.id.
function configure(app, db) {
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));
  // Used when running locally. Vercel serves public/ itself.
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  const fail = (res, status, error) => res.status(status).json({ error });
  const requireUser = addAuthRoutes(app, db);

  const paramId = (req) => {
    const value = Number(req.params.id);
    return validate.id(value) ? value : 0;
  };
  const getTask = async (taskId, userId) =>
    (await db.query(`${TASK_QUERY} WHERE t.id = $1 AND t.user_id = $2`, [taskId, userId])).rows[0];

  // --- Subjects ---
  app.get('/api/subjects', requireUser, async (req, res) => {
    const { rows } = await db.query(
      'SELECT id, name FROM subjects WHERE user_id = $1 ORDER BY lower(name)', [req.user.id]);
    res.json(rows);
  });

  app.post('/api/subjects', requireUser, async (req, res) => {
    const name = validate.text(req.body?.name, 'Subject name', 50);
    if (name.error) return fail(res, 400, name.error);
    const { rows } = await db.query(
      `INSERT INTO subjects (user_id, name) VALUES ($1, $2)
       ON CONFLICT DO NOTHING RETURNING id, name`, [req.user.id, name.value]);
    if (!rows.length) return fail(res, 409, 'That subject already exists');
    res.status(201).json(rows[0]);
  });

  app.delete('/api/subjects/:id', requireUser, async (req, res) => {
    const { rows } = await db.query(
      'DELETE FROM subjects WHERE id = $1 AND user_id = $2 RETURNING id', [paramId(req), req.user.id]);
    if (!rows.length) return fail(res, 404, 'Subject not found');
    res.status(204).end();
  });

  // --- Tasks ---
  app.get('/api/tasks', requireUser, async (req, res) => {
    const { rows } = await db.query(
      `${TASK_QUERY} WHERE t.user_id = $1 ORDER BY t.done, t.due_date NULLS LAST, t.id`, [req.user.id]);
    res.json(rows);
  });

  app.post('/api/tasks', requireUser, async (req, res) => {
    const title = validate.text(req.body?.title, 'Title', 100);
    if (title.error) return fail(res, 400, title.error);
    const due = validate.date(req.body.due_date);
    if (due.error) return fail(res, 400, due.error);
    const subjectId = req.body.subject_id;
    // The subject must exist AND belong to this user.
    const owned = validate.id(subjectId) && (await db.query(
      'SELECT 1 FROM subjects WHERE id = $1 AND user_id = $2', [subjectId, req.user.id])).rows.length;
    if (!owned) return fail(res, 400, 'Choose an existing subject');
    const { rows } = await db.query(
      'INSERT INTO tasks (user_id, subject_id, title, due_date) VALUES ($1, $2, $3, $4) RETURNING id',
      [req.user.id, subjectId, title.value, due.value]);
    res.status(201).json(await getTask(rows[0].id, req.user.id));
  });

  app.patch('/api/tasks/:id', requireUser, async (req, res) => {
    if (typeof req.body?.done !== 'boolean') return fail(res, 400, 'done must be true or false');
    const { rows } = await db.query(
      'UPDATE tasks SET done = $1 WHERE id = $2 AND user_id = $3 RETURNING id',
      [req.body.done, paramId(req), req.user.id]);
    if (!rows.length) return fail(res, 404, 'Task not found');
    res.json(await getTask(rows[0].id, req.user.id));
  });

  app.delete('/api/tasks/:id', requireUser, async (req, res) => {
    const { rows } = await db.query(
      'DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING id', [paramId(req), req.user.id]);
    if (!rows.length) return fail(res, 404, 'Task not found');
    res.status(204).end();
  });

  app.use('/api', (req, res) => fail(res, 404, 'Not found'));

  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status === 500) console.error(err);
    fail(res, status, status === 500 ? 'Something went wrong' : 'Invalid request body');
  });

  return app;
}

module.exports = { configure };
