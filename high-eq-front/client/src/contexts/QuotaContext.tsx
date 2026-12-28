import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { quotaAPI } from '@/lib/api';
import { QuotaStatus, SubscriptionTier } from '@/types';
import { useAuth } from '@/contexts/AuthContext';

interface QuotaContextType {
  quota: QuotaStatus | null;
  isLoading: boolean;
  error: string | null;
  tier: SubscriptionTier;
  remainingQuota: number;
  isUnlimited: boolean;
  freeVisionTrialRemaining: number;
  freeProTrialRemaining: number;
  emailVerified: boolean;
  boundEmail: string | null;
  refresh: () => Promise<void>;
}

const QuotaContext = createContext<QuotaContextType | undefined>(undefined);

const QUOTA_CACHE_KEY = 'higheq_quota_cache_v1';

function readCachedQuota(userId?: string): QuotaStatus | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(QUOTA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string; data?: QuotaStatus };
    return parsed?.userId === userId && parsed.data ? parsed.data : null;
  } catch {
    return null;
  }
}

export function QuotaProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [quota, setQuota] = useState<QuotaStatus | null>(() => readCachedQuota(user?.id));
  const [isLoading, setIsLoading] = useState(() => !readCachedQuota(user?.id));
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(Boolean(quota));
  const lastFetchedAtRef = useRef(0);

  const loadQuota = useCallback(async () => {
    try {
      if (!hasLoadedRef.current) {
        setIsLoading(true);
      }
      setError(null);
      const response = await quotaAPI.getQuotaStatus();
      if (response.code === 200) {
        setQuota(response.data);
        hasLoadedRef.current = true;
        lastFetchedAtRef.current = Date.now();
        if (user?.id) {
          try {
            localStorage.setItem(
              QUOTA_CACHE_KEY,
              JSON.stringify({ userId: user.id, data: response.data }),
            );
          } catch {
            // ignore quota storage failure
          }
        }
      } else {
        setError(response.message || '获取配额失败');
      }
    } catch (err: any) {
      console.error('Failed to load quota:', err);
      setError(err.message || '获取配额失败');
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }

    if (!isAuthenticated) {
      hasLoadedRef.current = false;
      lastFetchedAtRef.current = 0;
      setQuota(null);
      setError(null);
      setIsLoading(false);
      try {
        localStorage.removeItem(QUOTA_CACHE_KEY);
      } catch {
        // ignore
      }
      return;
    }

    const cached = readCachedQuota(user?.id);
    if (cached && !hasLoadedRef.current) {
      setQuota(cached);
      hasLoadedRef.current = true;
      setIsLoading(false);
    }

    loadQuota();
  }, [isAuthenticated, isAuthLoading, loadQuota, user?.id]);

  // 切回 App / 浏览器标签页时，若距离上次拉取超过 15 秒则静默刷新一次配额，确保后台核账或跨端开通及时同步
  useEffect(() => {
    if (isAuthLoading || !isAuthenticated) return;
    const handleResume = () => {
      if (document.hidden) return;
      if (Date.now() - lastFetchedAtRef.current >= 15000) {
        void loadQuota();
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
    };
  }, [isAuthLoading, isAuthenticated, loadQuota]);

  const tier: SubscriptionTier = (quota?.tier as SubscriptionTier) || 'free';
  const remainingQuota = quota?.remainingQuota ?? 0;
  const isUnlimited = quota?.isUnlimited ?? false;
  const freeVisionTrialRemaining =
    tier === 'free' ? (quota?.freeVisionTrialRemaining ?? 0) : -1;
  const freeProTrialRemaining =
    tier !== 'pro' ? (quota?.freeProTrialRemaining ?? 0) : -1;
  const emailVerified = Boolean(quota?.emailVerified);
  const boundEmail = quota?.email || null;

  return (
    <QuotaContext.Provider
      value={{
        quota,
        isLoading,
        error,
        tier,
        remainingQuota,
        isUnlimited,
        freeVisionTrialRemaining,
        freeProTrialRemaining,
        emailVerified,
        boundEmail,
        refresh: loadQuota,
      }}
    >
      {children}
    </QuotaContext.Provider>
  );
}

export function useQuota() {
  const context = useContext(QuotaContext);
  if (context === undefined) {
    throw new Error('useQuota must be used within a QuotaProvider');
  }
  return context;
}
