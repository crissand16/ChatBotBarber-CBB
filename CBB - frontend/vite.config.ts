import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  // Un frontend desplegado sin la URL del backend apuntaría a localhost y
  // parecería "que no carga". Es mejor fallar el build con un mensaje claro.
  if (mode === 'production' && !env.VITE_API_URL) {
    throw new Error(
      'Falta VITE_API_URL: configura la URL pública del backend antes de compilar para producción.'
    )
  }

  return {
    plugins: [react()],
  }
})
