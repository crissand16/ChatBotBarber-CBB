import axios from 'axios';


const STORAGE_KEY = 'cbb_usuario';


// URL base del backend FastAPI. Todas las rutas del backend
// están montadas bajo el prefijo /api/v1 (ver app/main.py).
const api = axios.create({
  baseURL: 'http://localhost:8000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

export default api;

// Agrega el token a todas las peticiones
api.interceptors.request.use((config) => {
  const guardado = localStorage.getItem(STORAGE_KEY);
  if (guardado) {
    try {
      const { token } = JSON.parse(guardado) as { token?: string };
      if (token) config.headers.Authorization = `Bearer ${token}`;
    } catch {
      // sesión corrupta: se ignora
    }
  }
  return config;
});

// Si el token expiró o es inválido, cierra la sesión
api.interceptors.response.use(
  (respuesta) => respuesta,
  (error) => {
    const esLogin = error.config?.url?.includes('/usuarios/login');
    if (error.response?.status === 401 && !esLogin) {
      localStorage.removeItem(STORAGE_KEY);
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
