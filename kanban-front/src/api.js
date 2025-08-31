import axios from "axios";

// Все запросы по HTTPS/HTTP идут на тот же origin: /api/…
export const api = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json",
  },
});

// Если есть сохранённый токен — сразу добавляем его в заголовки
const token = localStorage.getItem('kanban-token');
if (token) {
  api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
}
