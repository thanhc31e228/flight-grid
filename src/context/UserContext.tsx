import { createContext, useContext, useState, type ReactNode } from "react";

import { jwtDecode } from "jwt-decode";

import type { User, UserRole } from "../types/auth.type";

interface JwtPayload {
  userId: number;
  sub: string;
  role: string[];
  iat: number;
  exp: number;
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
    if (!decoded.exp || decoded.exp * 1000 <= Date.now()) {
      return null;
    }

    if (!decoded.sub || !Number.isInteger(decoded.userId)) {
      return null;
    }

    return {
      userId: decoded.userId,
      username: decoded.sub,
      roles: Array.isArray(decoded.role)
        ? decoded.role.filter(
            (role): role is UserRole => role === "user" || role === "admin",
          )
        : [],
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
