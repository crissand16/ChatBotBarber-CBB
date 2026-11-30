import AppRoutes from './routes/AppRoutes';
import { AuthProvider } from './context/AuthContext';
import { LoadingProvider } from './context/LoadingContext';

function App() {
  return (
    <LoadingProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </LoadingProvider>
  );
}

export default App;
