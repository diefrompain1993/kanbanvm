// ============================================
// server.js
// ============================================

// 1) Подхватываем .env сразу при старте
require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const axios   = require('axios');
const jwt     = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

// 2) Читаем URL веб‑приложения и секрет для JWT
const SHEET_WEBAPP_URL = process.env.SHEET_WEBAPP_URL;
const JWT_SECRET       = process.env.JWT_SECRET || 'secret';

if (!SHEET_WEBAPP_URL) {
  console.error('❌ Ошибка: переменная SHEET_WEBAPP_URL не задана');
  process.exit(1);
}
console.log(`✅ SHEET_WEBAPP_URL = ${SHEET_WEBAPP_URL}`);

// 3) Общая «обёртка» для вызова Apps Script через POST
async function callSheetAPI(body) {
  const resp = await axios.post(SHEET_WEBAPP_URL, body, {
    headers: { 'Content-Type': 'application/json' }
  });
  return resp.data;   // важно именно .data
}

// 4) Кэши для задач и пользователей
let tasksCache = [];
let usersCache = [];

// 5) Загрузка всех задач
async function refreshCache() {
  try {
    const data = await callSheetAPI({ action: 'get' });
    if (data.tasks && Array.isArray(data.tasks)) {
      tasksCache = data.tasks;
      console.log(`[${new Date().toLocaleTimeString()}] ✅ Задач: ${tasksCache.length}`);
    } else {
      throw new Error('Неверный формат данных (tasks)');
    }
  } catch (e) {
    console.error('❌ refreshCache error:', e.toString());
  }
}

// 6) Загрузка всех пользователей
async function refreshUsersCache() {
  try {
    const data = await callSheetAPI({ action: 'getUsers' });
    if (data.users && Array.isArray(data.users)) {
      usersCache = data.users;
      console.log(`[${new Date().toLocaleTimeString()}] ✅ Пользователей: ${usersCache.length}`);
    } else {
      throw new Error('Неверный формат данных (users)');
    }
  } catch (e) {
    console.error('❌ refreshUsersCache error:', e.toString());
  }
}

// 7) Первый запуск + интервал
refreshCache();
refreshUsersCache();
setInterval(refreshCache,      30 * 1000);
setInterval(refreshUsersCache, 60 * 1000);

// 8) Логин (без JWT‑проверки)
app.post('/api/login', async (req, res) => {
  const { login, password } = req.body || {};
  try {
    if (!usersCache.length) await refreshUsersCache();
    const user = usersCache.find(u =>
      String(u.login).trim()    === String(login).trim() &&
      String(u.password).trim() === String(password).trim()
    );
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ login: user.login }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token });
  } catch (e) {
    console.error('❌ Login error:', e.toString());
    res.status(500).json({ error: e.toString() });
  }
});

// 9) JWT‑мидлвар для /api/*
function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token  = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
}
app.use('/api', authMiddleware);

// 10) GET /api/board — отдаем массив задач с нормальными полями labels/tasks
app.get('/api/board', (req, res) => {
  try {
    const out = tasksCache.map(t => ({
      ...t,
      labels: (typeof t.labels === 'string')
              ? JSON.parse(t.labels || '[]')
              : (Array.isArray(t.labels) ? t.labels : []),
      tasks:  (typeof t.tasks  === 'string')
              ? JSON.parse(t.tasks  || '[]')
              : (Array.isArray(t.tasks)  ? t.tasks  : []),
    }));
    res.json({ tasks: out });
  } catch (e) {
    console.error('❌ Error in GET /api/board parsing JSON:', e);
    res.status(500).json({ error: 'Server parse error' });
  }
});

// 11) POST /api/addTask — сохраняем JSON‑строки в Google Sheets
app.post('/api/addTask', async (req, res) => {
  try {
    const card = req.body;
    const payload = {
      ...card,
      labels: JSON.stringify(card.labels || []),
      tasks:  JSON.stringify(card.tasks  || []),
    };
    await callSheetAPI({ action: 'add', payload });
    tasksCache.push(card);   // в кэше храним в «чистом» виде
    res.json({ success: true });
  } catch (e) {
    console.error('❌ addTask error:', e.toString());
    res.status(500).json({ error: e.toString() });
  }
});

// 12) POST /api/updateTask
app.post('/api/updateTask', async (req, res) => {
  try {
    const card = req.body;
    const payload = {
      ...card,
      labels: JSON.stringify(card.labels || []),
      tasks:  JSON.stringify(card.tasks  || []),
    };
    await callSheetAPI({ action: 'update', payload });
    const idx = tasksCache.findIndex(t => t.id === card.id);
    if (idx > -1) tasksCache[idx] = { ...tasksCache[idx], ...card };
    else await refreshCache();
    res.json({ success: true });
  } catch (e) {
    console.error('❌ updateTask error:', e.toString());
    res.status(500).json({ error: e.toString() });
  }
});

// 13) POST /api/deleteTask
app.post('/api/deleteTask', async (req, res) => {
  try {
    const { id } = req.body;
    await callSheetAPI({ action: 'delete', payload: { id } });
    tasksCache = tasksCache.filter(t => t.id !== id);
    res.json({ success: true });
  } catch (e) {
    console.error('❌ deleteTask error:', e.toString());
    res.status(500).json({ error: e.toString() });
  }
});

// 14) Старт сервера
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
});

