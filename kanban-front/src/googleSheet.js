// src/googleSheet.js

/**
 * Универсальная обёртка для POST-запросов к вашему Express‑бэку
 */
async function postToApi(path, payload) {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${localStorage.getItem('kanban-token')}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${path} error ${res.status}: ${text}`);
  }
  return res.json();
}

/** Добавить новую задачу */
export function addTaskToSheet(task) {
  return postToApi('addTask', task);
}

/** Обновить существующую задачу */
export function updateTaskInSheet(task) {
  return postToApi('updateTask', task);
}

/** Удалить задачу по ID */
export function deleteTaskFromSheet(id) {
  return postToApi('deleteTask', { id });
}

/** Получить список задач */
export async function fetchTasks() {
  const res = await fetch('/api/board', {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${localStorage.getItem('kanban-token')}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Board fetch error ${res.status}`);
  }
  const { tasks } = await res.json();
  // Убедимся, что labels и tasks — всегда массивы
  return tasks.map(t => ({
    ...t,
    labels: Array.isArray(t.labels) ? t.labels : [],
    tasks:  Array.isArray(t.tasks)  ? t.tasks  : [],
  }));
}

