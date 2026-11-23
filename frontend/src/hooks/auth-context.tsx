"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { server } from "@/utils/server";
import {
  AuthUser,
  ShopDetails,
} from "../../../backend/src/shared/types";

interface AuthContextValue {
  user: AuthUser | null;
  shop: ShopDetails | null;
  isAdmin: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  completeAuth: (token: string, user: AuthUser, shop: ShopDetails | null) => void;
  refreshSession: () => Promise<void>;
  updateShopState: (shop: ShopDetails) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [shop, setShop] = useState<ShopDetails | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const logout = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      sessionStorage.removeItem("navTableState");
      sessionStorage.removeItem("navComponentState");
    }
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await server.get("/userRoute/me");
      setUser(res.data.user);
      setShop(res.data.shop || null);
    } catch {
      localStorage.removeItem("token");
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = shop?.shop_name
        ? `${shop.shop_name} — RMS`
        : "Medical Store RMS";
    }
  }, [shop?.shop_name]);

  const completeAuth = useCallback(
    (token: string, nextUser: AuthUser, nextShop: ShopDetails | null) => {
      if (typeof window !== "undefined") {
        localStorage.setItem("token", token);
      }
      setUser(nextUser);
      setShop(nextShop);
    },
    []
  );

  const updateShopState = useCallback((nextShop: ShopDetails) => {
    setShop(nextShop);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        shop,
        isAdmin: user?.role === "admin",
        isAuthenticated: Boolean(user),
        isLoading,
        completeAuth,
        refreshSession,
        updateShopState,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
};
