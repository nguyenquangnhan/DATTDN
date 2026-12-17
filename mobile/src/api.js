import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'docugraph_access_token';
const API_URL_KEY = 'docugraph_api_url';

// Mặc định có thể ghi đè qua biến môi trường EXPO_PUBLIC_API_URL hoặc chỉnh trực tiếp trong app
const DEFAULT_API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://192.168.1.21:8000';

let cachedApiUrl = null;
let cachedToken = null;

export async function getApiUrl() {
  if (cachedApiUrl) return cachedApiUrl;
  try {
    const saved = await SecureStore.getItemAsync(API_URL_KEY);
    cachedApiUrl = (saved || DEFAULT_API_URL).replace(/\/+$/, '');
  } catch {
    cachedApiUrl = DEFAULT_API_URL.replace(/\/+$/, '');
  }
  return cachedApiUrl;
}

export async function setApiUrl(url) {
  const clean = (url || '').trim().replace(/\/+$/, '');
  cachedApiUrl = clean || DEFAULT_API_URL;
  await SecureStore.setItemAsync(API_URL_KEY, cachedApiUrl);
  return cachedApiUrl;
}

export async function getToken() {
  if (cachedToken) return cachedToken;
  try {
    cachedToken = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    cachedToken = null;
  }
  return cachedToken;
}

export async function setToken(token) {
  cachedToken = token || null;
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

async function apiRequest(path, options = {}) {
  const baseUrl = await getApiUrl();
  const token = await getToken();
  const headers = { ...(options.headers || {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const timeoutMs = options.timeoutMs ?? 20000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(
        `Hết thời gian kết nối tới ${baseUrl}. Hãy kiểm tra Wi-Fi hoặc mở cổng 8000 trên Windows Firewall.`
      );
    }
    throw new Error(`Không kết nối được tới ${baseUrl}: ${err?.message || 'Lỗi mạng'}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let errMsg = `Lỗi máy chủ (${response.status})`;
    try {
      const errData = await response.json();
      if (errData?.detail) {
        errMsg = typeof errData.detail === 'string' ? errData.detail : JSON.stringify(errData.detail);
      }
    } catch {
      // ignore non-json error body
    }
    const err = new Error(errMsg);
    err.status = response.status;
    throw err;
  }

  if (response.status === 204) return null;
  return response.json();
}

// ── Health Check ──────────────────────────────────────────────────────────────

export async function checkServerHealth(customUrl) {
  const base = (customUrl || (await getApiUrl())).trim().replace(/\/+$/, '');
  const resp = await fetch(`${base}/api/health`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export async function loginApi(email, password) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function registerApi(email, password, full_name) {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, full_name }),
  });
}

export async function getMeApi() {
  return apiRequest('/api/auth/me');
}

// ── Notebooks ─────────────────────────────────────────────────────────────────

export async function getNotebooks() {
  return apiRequest('/api/notebooks');
}

export async function getNotebook(id) {
  return apiRequest(`/api/notebooks/${id}`);
}

export async function createNotebook(title, description = '') {
  return apiRequest('/api/notebooks', {
    method: 'POST',
    body: JSON.stringify({ title, description }),
  });
}

export async function deleteNotebook(id) {
  return apiRequest(`/api/notebooks/${id}`, { method: 'DELETE' });
}

// ── Sources ───────────────────────────────────────────────────────────────────

export async function getSources(notebookId) {
  return apiRequest(`/api/notebooks/${notebookId}/sources`);
}

export async function uploadSourceFile(notebookId, file) {
  // file: { uri, name, type }
  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.type || 'application/octet-stream',
  });

  return apiRequest(`/api/notebooks/${notebookId}/sources/upload`, {
    method: 'POST',
    body: formData,
    timeoutMs: 120000,
  });
}

export async function addSourceUrl(notebookId, url) {
  return apiRequest(`/api/notebooks/${notebookId}/sources/url`, {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}

export async function deleteSource(notebookId, sourceId) {
  return apiRequest(`/api/notebooks/${notebookId}/sources/${sourceId}`, {
    method: 'DELETE',
  });
}

// ── Chat (Sync JSON — 100% ổn định trên cả Android & iOS) ────────────────────

export async function getChatHistory(notebookId) {
  return apiRequest(`/api/notebooks/${notebookId}/chat/history`);
}

export async function sendChatSync(notebookId, message) {
  return apiRequest(`/api/notebooks/${notebookId}/chat/sync`, {
    method: 'POST',
    body: JSON.stringify({ message }),
    timeoutMs: 120000,
  });
}

export async function clearChatHistory(notebookId) {
  return apiRequest(`/api/notebooks/${notebookId}/chat/history`, {
    method: 'DELETE',
  });
}

// ── Knowledge Graph ───────────────────────────────────────────────────────────

export async function getNotebookGraph(notebookId) {
  return apiRequest(`/api/notebooks/${notebookId}/graph`);
}

// ── Study Assistant (Summary & AI Quiz) ───────────────────────────────────────

export async function getNotebookSummary(notebookId) {
  return apiRequest(`/api/notebooks/${notebookId}/study/summary`);
}

export async function generateNotebookSummary(notebookId, forceRegenerate = false) {
  return apiRequest(`/api/notebooks/${notebookId}/study/summary`, {
    method: 'POST',
    body: JSON.stringify({ force_regenerate: forceRegenerate }),
    timeoutMs: 120000,
  });
}

export async function getNotebookQuiz(notebookId) {
  return apiRequest(`/api/notebooks/${notebookId}/study/quiz`);
}

export async function generateNotebookQuiz(notebookId, numQuestions = 5, forceRegenerate = false) {
  return apiRequest(`/api/notebooks/${notebookId}/study/quiz`, {
    method: 'POST',
    body: JSON.stringify({ num_questions: numQuestions, force_regenerate: forceRegenerate }),
    timeoutMs: 120000,
  });
}

// ── Study Groups ──────────────────────────────────────────────────────────────

export async function getStudyGroups() {
  return apiRequest('/api/groups');
}

export async function createStudyGroup(name, description = '') {
  return apiRequest('/api/groups', {
    method: 'POST',
    body: JSON.stringify({ name, description }),
  });
}

export async function joinStudyGroup(inviteCode) {
  return apiRequest('/api/groups/join', {
    method: 'POST',
    body: JSON.stringify({ invite_code: inviteCode }),
  });
}

export async function getStudyGroupDetail(groupId) {
  return apiRequest(`/api/groups/${groupId}`);
}

export async function shareNotebookToGroup(groupId, notebookId) {
  return apiRequest(`/api/groups/${groupId}/share`, {
    method: 'POST',
    body: JSON.stringify({ notebook_id: notebookId }),
  });
}

// ── Multiplayer Quiz Battle ───────────────────────────────────────────────────

export async function createBattleRoom(notebookId, numQuestions = 5) {
  return apiRequest('/api/battle/rooms', {
    method: 'POST',
    body: JSON.stringify({ notebook_id: notebookId, num_questions: numQuestions }),
  });
}

export async function joinBattleRoom(roomCode) {
  return apiRequest(`/api/battle/rooms/${encodeURIComponent(roomCode)}/join`, {
    method: 'POST',
  });
}

export async function startBattleRoom(roomCode) {
  return apiRequest(`/api/battle/rooms/${encodeURIComponent(roomCode)}/start`, {
    method: 'POST',
  });
}

export async function getBattleRoom(roomCode) {
  return apiRequest(`/api/battle/rooms/${encodeURIComponent(roomCode)}`);
}

export async function submitBattleAnswer(roomCode, questionIndex, optionIndex) {
  return apiRequest(`/api/battle/rooms/${encodeURIComponent(roomCode)}/answer`, {
    method: 'POST',
    body: JSON.stringify({ question_index: questionIndex, option_index: optionIndex }),
  });
}
