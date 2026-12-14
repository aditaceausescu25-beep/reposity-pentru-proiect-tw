import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import * as api from "../api.js";

const AuthContext = createContext(null);

// Ține utilizatorul curent și îl face disponibil în toată aplicația
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [verificare, setVerificare] = useState(Boolean(api.getToken()));

  const logout = useCallback(() => {
    api.setToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback((partial) => {
    setUser((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  // La pornire: dacă există token salvat, se verifică dacă mai este valid
  useEffect(() => {
    api.setUnauthorizedHandler(logout);
    const tokenInitial = api.getToken();
    if (!tokenInitial) return;
    let ignore = false;
    api
      .fetchMe()
      .then((u) => {
        if (ignore || api.getToken() !== tokenInitial) return;
        setUser(u);
      })
      .catch((err) => {
        if (ignore || api.getToken() !== tokenInitial) return;
        if (err?.status === 401) {
          logout();
        }
      })
      .finally(() => {
        if (ignore || api.getToken() !== tokenInitial) return;
        setVerificare(false);
      });
    return () => {
      ignore = true;
    };
  }, [logout]);

  async function login(email, parola) {
    const { token, user: loggedUser } = await api.login(email, parola);
    api.setToken(token);
    setUser(loggedUser);
    setVerificare(false);
  }

  async function register(nume, email, parola) {
    const { token, user: createdUser } = await api.register(
      nume,
      email,
      parola
    );
    api.setToken(token);
    setUser(createdUser);
    setVerificare(false);
  }

  return (
    <AuthContext.Provider
      value={{ user, verificare, login, register, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Hook-ul stă lângă context; regula de lint privește doar Fast Refresh
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth trebuie folosit în interiorul <AuthProvider>");
  }
  return ctx;
}
