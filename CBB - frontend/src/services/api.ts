import axios from 'axios';


const STORAGE_KEY = 'cbb_usuario';


// URL base del backend FastAPI. Todas las rutas del backend
// están montadas bajo el prefijo /api/v1 (ver app/main.py).
// En Vercel se define VITE_API_URL con la URL pública del backend.
// La validación de VITE_API_URL en producción se hace en vite.config.ts,
// así una configuración missing falla el build en vez de generar un bundle
// que se cuelga al arrancar.
const backendUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

const api = axios.create({
  baseURL: `${backendUrl.replace(/\/$/, '')}/api/v1`,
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
    const url = error.config?.url ?? '';
    // Un código OTP incorrecto devuelve 400, pero no queremos cerrar la
    // sesión ni redirigir mientras se está verificando el correo.
    const esAuthPublica =
      url.includes('/usuarios/login') || url.includes('/verificacion/');

    if (error.response?.status === 401 && !esAuthPublica) {
      localStorage.removeItem(STORAGE_KEY);
      // Avisa al AuthContext para que también limpie el usuario en memoria.
      window.dispatchEvent(new Event('storage'));
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
