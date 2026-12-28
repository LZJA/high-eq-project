import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { authAPI } from "@/lib/api";

/**
 * 用户信息类型
 */
export interface User {
  id: string;
  username: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  nickname?: string;
  role?: string;
  createTime?: string;
}

/**
 * 认证上下文类型
 */
interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  loginWithEmailCode: (email: string, code: string) => Promise<void>;
  register: (
    username: string,
    password: string,
    email?: string,
    phone?: string
  ) => Promise<void>;
  logout: () => void;
}

/**
 * 创建认证上下文
 */
const AuthContext = createContext<AuthContextType | undefined>(undefined);

function readCachedSession(): { hasSession: boolean; user: User | null } {
  try {
    const token = localStorage.getItem("access_token");
    const savedUser = localStorage.getItem("user");
    if (token && savedUser) {
      const parsed = JSON.parse(savedUser) as User;
      if (parsed && parsed.id) {
        return { hasSession: true, user: parsed };
      }
    }
  } catch {
    // ignore malformed storage
  }
  return { hasSession: false, user: null };
}

/**
 * 认证提供者组件
 */
export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const initialSession = readCachedSession();
  const [user, setUser] = useState<User | null>(initialSession.user);
  // 若本地已有 token + user 缓存，采用乐观首帧水合（isLoading = false）立即渲染页面，
  // 后台静默校验 token，彻底消除冷启动时的「加载中…」串行网络阻塞。
  const [isLoading, setIsLoading] = useState(
    () => !initialSession.hasSession && Boolean(localStorage.getItem("access_token")),
  );

  /**
   * 初始化认证状态
   */
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (token) {
      // 后台静默校验 token（若过期由 api.ts 拦截器自动单飞 refresh）
      authAPI.validateToken()
        .then(() => {
          const savedUser = localStorage.getItem("user");
          if (savedUser) {
            try {
              const parsed = JSON.parse(savedUser) as User;
              setUser((prev) => (prev?.id === parsed?.id ? prev : parsed));
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {
          // token 与 refreshToken 均无效，清除本地状态
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
          localStorage.removeItem("user");
          setUser(null);
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else {
      setIsLoading(false);
    }

    // 监听自定义登出事件（当 token 失效时触发）
    const handleLogout = () => {
      setUser(null);
    };

    window.addEventListener('auth_logout', handleLogout);

    return () => {
      window.removeEventListener('auth_logout', handleLogout);
    };
  }, []);

  /**
   * 登录（不触发全局 isLoading，避免登录失败时卸载游客页与原地认证弹窗）
   */
  const login = async (username: string, password: string) => {
    const response = await authAPI.login({ username, password });
    const { token, refreshToken, user: userData } = response.data;

    localStorage.setItem("access_token", token);
    localStorage.setItem("refresh_token", refreshToken);
    localStorage.setItem("user", JSON.stringify(userData));

    setUser(userData);
  };

  /**
   * 邮箱验证码快捷登录
   */
  const loginWithEmailCode = async (email: string, code: string) => {
    const response = await authAPI.loginByEmailCode({ email, code });
    const { token, refreshToken, user: userData } = response.data;

    localStorage.setItem("access_token", token);
    localStorage.setItem("refresh_token", refreshToken);
    localStorage.setItem("user", JSON.stringify(userData));

    setUser(userData);
  };

  /**
   * 注册
   */
  const register = async (
    username: string,
    password: string,
    email?: string,
    phone?: string
  ) => {
    await authAPI.register({ username, password, email, phone });
    // 注册成功后自动登录
    await login(username, password);
  };

  /**
   * 登出
   */
  const logout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    setUser(null);
  };

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    loginWithEmailCode,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/**
 * 使用认证上下文的 Hook
 */
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
