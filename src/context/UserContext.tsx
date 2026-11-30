import { createContext, useContext, useState, type ReactNode } from "react";
import { jwtDecode } from "jwt-decode";

interface JwtPayload {
  userId: number;
  sub: string;
  role: string[];
  iat: number;
  exp: number;
}

interface User {
  userId: number;
  username: string;
}

interface UserContextType {
  user: User | null;
  refreshUser: () => void;
  clearUser: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

const getUserFromToken = (): User | null => {
  const token = localStorage.getItem("accessToken");

  if (!token) return null;

  try {
    const decoded = jwtDecode<JwtPayload>(token);

    // Kiểm tra token hết hạn
    if (decoded.exp * 1000 <= Date.now()) {
      return null;
    }

    return {
      userId: decoded.userId,
      username: decoded.sub,
    };
  } catch (error) {
    console.error("Decode token error:", error);
    return null;
  }
};

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(getUserFromToken);

  const refreshUser = () => {
    setUser(getUserFromToken());
  };

  const clearUser = () => {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");

    setUser(null);
  };

  return (
    <UserContext.Provider
      value={{
        user,
        refreshUser,
        clearUser,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);

  if (!context) {
    throw new Error("useUser must be used within UserProvider");
  }

  return context;
};
