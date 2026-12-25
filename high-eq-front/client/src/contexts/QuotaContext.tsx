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
  refresh: () => Promise<void>;
}

const QuotaContext = createContext<QuotaContextType | undefined>(undefined);

export function QuotaProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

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
      } else {
        setError(response.message || '获取配额失败');
      }
    } catch (err: any) {
      console.error('Failed to load quota:', err);
      setError(err.message || '获取配额失败');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthLoading) {
      return;
    }

    if (!isAuthenticated) {
      hasLoadedRef.current = false;
      setQuota(null);
      setError(null);
      setIsLoading(false);
      return;
    }

    loadQuota();
  }, [isAuthenticated, isAuthLoading, loadQuota]);

  const tier: SubscriptionTier = (quota?.tier as SubscriptionTier) || 'free';
  const remainingQuota = quota?.remainingQuota ?? 0;
  const isUnlimited = quota?.isUnlimited ?? false;
  const freeVisionTrialRemaining =
    tier === 'free' ? (quota?.freeVisionTrialRemaining ?? 0) : -1;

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
