import axios, { AxiosInstance } from 'axios';
import type { TalkTypeDeepReport, TalkTypeDeepReportRequest, TalkTypeShareReport, TalkTypeShareReportPayload } from "@/data/talktype";

export interface WechatJsSdkSignature {
  appId: string;
  timestamp: number;
  nonceStr: string;
  signature: string;
  jsApiList: string[];
}

// API 基础 URL
// 开发环境：使用 Vite 代理 /api
// 生产环境：使用环境变�?VITE_API_URL 或相对路径
const API_BASE_URL = import.meta.env.MODE === 'development'
  ? '/api'
  : (import.meta.env.VITE_API_URL || '/api');

/**
 * API 客户端配置
 */
const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * 请求拦截器- 添加 JWT Token
 */
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 单飞 Token 刷新锁：多个并发请求同时 401/403 时仅发起一次 /auth/refresh，消除重连风暴
let inFlightRefreshPromise: Promise<string | null> | null = null;

async function refreshAccessTokenOnce(): Promise<string | null> {
  if (inFlightRefreshPromise) return inFlightRefreshPromise;
  const refreshToken = localStorage.getItem('refresh_token');
  if (!refreshToken) return null;

  inFlightRefreshPromise = axios
    .post(
      `${API_BASE_URL}/auth/refresh`,
      {},
      {
        headers: {
          Authorization: `Bearer ${refreshToken}`,
        },
      },
    )
    .then((response) => {
      const { token, refreshToken: newRefreshToken } = response.data.data;
      localStorage.setItem('access_token', token);
      localStorage.setItem('refresh_token', newRefreshToken);
      return token as string;
    })
    .finally(() => {
      inFlightRefreshPromise = null;
    });

  return inFlightRefreshPromise;
}

/**
 * 响应拦截器- 处理 Token 过期和权限错误
 */
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // 处理 401 (未授权) 或 403 (禁止访问) 错误
    if ((error.response?.status === 401 || error.response?.status === 403) && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const newToken = await refreshAccessTokenOnce();
        if (newToken) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(originalRequest);
        }
      } catch {
        // 刷新失败，清除所有认证信息并跳转登录页面
        clearAuthData();
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

/**
 * 清除所有认证相关的数据
 */
function clearAuthData() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user');

  // 触发自定义事件，通知 AuthContext 清除用户状态
  window.dispatchEvent(new Event('auth_logout'));

  // 延迟跳转，确保 AuthContext 先更新状态
  setTimeout(() => {
    window.location.href = '/login';
  }, 100);
}

/**
 * 认证相关 API
 */
export const authAPI = {
  /**
   * 用户注册
   */
  register: async (data: {
    username: string;
    password: string;
    email?: string;
    phone?: string;
  }) => {
    const response = await apiClient.post('/auth/register', data);
    return response.data;
  },

  /**
   * 用户登录
   */
  login: async (data: { username: string; password: string }) => {
    const response = await apiClient.post('/auth/login', data);
    return response.data;
  },

  /**
   * 刷新 Token
   */
  refreshToken: async () => {
    const refreshToken = localStorage.getItem('refresh_token');
    const response = await apiClient.post('/auth/refresh', {}, {
      headers: {
        Authorization: `Bearer ${refreshToken}`,
      },
    });
    return response.data;
  },

  /**
   * 校验 access token 是否有效
   */
  validateToken: async () => {
    const response = await apiClient.get('/auth/token/validate');
    return response.data;
  },

  sendEmailVerificationCode: async (data: {
    email: string;
    source?: string;
    deviceId?: string;
  }) => {
    const response = await apiClient.post('/auth/email-verification/send', data);
    return response.data;
  },

  verifyEmailCode: async (data: {
    email: string;
    code: string;
    source?: string;
    deviceId?: string;
  }) => {
    const response = await apiClient.post('/auth/email-verification/verify', data);
    return response.data;
  },

  sendAuthEmailCode: async (data: {
    email: string;
    purpose: 'email_login' | 'password_reset';
  }) => {
    const response = await apiClient.post('/auth/email-code/send', data);
    return response.data;
  },

  loginByEmailCode: async (data: {
    email: string;
    code: string;
  }) => {
    const response = await apiClient.post('/auth/login-by-email-code', data);
    return response.data;
  },

  resetPasswordByEmailCode: async (data: {
    email: string;
    code: string;
    newPassword: string;
  }) => {
    const response = await apiClient.post('/auth/password/reset', data);
    return response.data;
  },
};

export type MemoryCategory = "taboo" | "promise" | "preference" | "fact";
export type MemoryStatus = "active" | "done";

export interface SubtextInsight {
  emotion?: string;
  subtext?: string;
  warning?: string;
  memoryCategory?: MemoryCategory;
  memoryContent?: string;
  analysisTier?: "basic" | "advanced" | "pro" | string;
  timingAdvice?: string;
  topPickIndex?: number;
  topPickReason?: string;
  powerDynamic?: string;
  strategySteps?: string[];
  nextMoveIfCold?: string;
  nextMoveIfWarm?: string;
  contextBadges?: string[];
}

export interface RefineSuggestionResponse {
  content: string;
  reason?: string;
  styleLabel?: string;
  modelUsed?: string;
}

export interface SavedPhrase {
  folder?: string; tags?:string;
  id: string;
  sourceSuggestionId?: string | null;
  content: string;
  reason?: string | null;
  styleLabel?: string | null;
  sceneTag?: string | null;
  roleBackground?: string | null;
  isPinned: boolean;
  createTime?: string;
  updateTime?: string;
}

export interface ReplyChatSessionListItem {
  id: string;
  personProfileId?: string | null;
  title?: string | null;
  mode?: 'reply' | 'rewrite' | string;
  roleBackground?: string | null;
  initialChatContent?: string | null;
  latestMessage?: string | null;
  turnCount: number;
  maxTurnCount?: number;
  status?: string;
  createTime?: string;
  updateTime?: string;
}

export interface ReplyChatMessageItem {
  id: string;
  role: 'opponent' | 'user' | string;
  content: string;
  source?: string | null;
  turnIndex?: number;
  createTime?: string;
}

export interface ReplyChatSuggestionItem {
  id: string;
  content: string;
  reason?: string;
  styleLabel?: string;
  isAdopted?: number | boolean;
}

export interface StreamSuggestionEvent {
  index: number;
  id: string;
  content: string;
  reason?: string;
  styleLabel?: string;
  complete?: boolean;
}

export interface ReplyStreamHandlers {
  onStage?: (stage: string) => void;
  onInsight?: (insight: SubtextInsight) => void;
  onSuggestion?: (suggestion: StreamSuggestionEvent) => void;
}

async function consumeReplySseStream(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  handlers: ReplyStreamHandlers | undefined,
  signal: AbortSignal | undefined,
  fallback: () => Promise<any>,
  onUnauthorized?: () => void,
  allowMidstreamFallback = false,
) {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...headers,
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) throw err;
    handlers?.onStage?.('流式连接异常，已自动切换普通模式…');
    return fallback();
  }

  const contentType = response.headers.get('content-type') || '';
  if (response.status === 401 && onUnauthorized) {
    onUnauthorized();
    throw new Error('登录状态已失效，请重新登录');
  }
  if ([404, 405, 501, 502, 503, 504].includes(response.status)) {
    handlers?.onStage?.('流式通道不可用，已自动切换普通模式…');
    return fallback();
  }
  if (contentType.includes('application/json')) {
    const json = await response.json();
    if (!response.ok) {
      const err: any = new Error(json?.message || '生成失败，请稍后重试');
      err.response = { status: response.status, data: json };
      throw err;
    }
    return json;
  }
  if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
    handlers?.onStage?.('流式通道异常，已自动切换普通模式…');
    return fallback();
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  const streamState: {
    finalPayload: any;
    receivedContent: boolean;
    error: { code?: number; message: string } | null;
  } = { finalPayload: null, receivedContent: false, error: null };

  const dispatchBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const rawLine of lines) {
      if (rawLine.startsWith('event:')) {
        eventName = rawLine.slice(6).trim();
      } else if (rawLine.startsWith('data:')) {
        dataLines.push(rawLine.slice(5).trim());
      }
    }
    if (!dataLines.length) return;
    let parsed: any;
    try {
      parsed = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }
    if (eventName === 'stage' && parsed?.stage) {
      handlers?.onStage?.(parsed.stage);
    } else if (eventName === 'insight') {
      streamState.receivedContent = true;
      handlers?.onInsight?.(parsed);
    } else if (eventName === 'suggestion') {
      streamState.receivedContent = true;
      const idx = Number(parsed?.index ?? 0);
      handlers?.onSuggestion?.({
        index: Number.isNaN(idx) ? 0 : idx,
        id: String(parsed?.id || `stream-${idx}`),
        content: String(parsed?.content || ''),
        reason: parsed?.reason ? String(parsed.reason) : undefined,
        styleLabel: parsed?.styleLabel ? String(parsed.styleLabel) : undefined,
        complete: parsed?.complete === true || parsed?.complete === 'true',
      });
    } else if (eventName === 'done') {
      streamState.finalPayload = parsed;
    } else if (eventName === 'error') {
      streamState.error = {
        code: typeof parsed?.code === 'number' ? parsed.code : undefined,
        message: parsed?.message || '生成失败，请稍后重试',
      };
    }
  };

  let transportBroken = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        if (block.trim()) dispatchBlock(block);
      }
      if (streamState.finalPayload) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
    if (!streamState.finalPayload && buffer.trim()) dispatchBlock(buffer);
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) throw err;
    if (!streamState.finalPayload) {
      transportBroken = true;
    }
  } finally {
    reader.releaseLock();
  }

  if (streamState.finalPayload) {
    return { code: 200, message: '回复生成成功', data: streamState.finalPayload };
  }
  if (streamState.error) {
    const err: any = new Error(streamState.error.message);
    if (streamState.error.code) {
      err.response = { status: streamState.error.code, data: { message: streamState.error.message } };
    }
    throw err;
  }

  // 流在未收到 done/error 前中断
  if (allowMidstreamFallback) {
    handlers?.onStage?.('流式传输中断，已自动切换普通模式…');
    return fallback();
  }
  const err: any = new Error(transportBroken ? '流式连接中断，正在核对结果' : '回复流提前中断，正在核对结果');
  err.streamInterrupted = true;
  err.receivedContent = streamState.receivedContent;
  throw err;
}

export interface ReplyChatSessionDetail {
  lastDraft?:string; lastGoals?:string; lastIntent?:string;
  id: string;
  personProfileId?: string | null;
  title?: string | null;
  mode?: 'reply' | 'rewrite' | string;
  historyId?: string | null;
  sourceSuggestionId?: string | null;
  roleBackground?: string | null;
  initialChatContent?: string | null;
  initialUserIntent?: string | null;
  modelPreference?: string | null;
  turnCount: number;
  maxTurnCount?: number;
  warnTurnCount?: number;
  status?: string;
  latestInsight?: SubtextInsight | null;
  messages: ReplyChatMessageItem[];
  latestSuggestions: ReplyChatSuggestionItem[];
}

/**
 * 回复生成相关 API
 */
export const replyAPI = {
  /**
   * 生成高情商回复（支持帮我回消息 / 帮我润色草稿 / TalkType 风格联动）
   */
  generateReplies: async (data: {
    chatContent?: string;
    chatImage?: string | null;
    roleBackground: string;
    userIntent?: string;
    modelPreference?: string;
    personProfileId?: string;
    mode?: 'reply' | 'rewrite';
    draftReply?: string;
    rewriteGoals?: string[];
    talkTypeContext?: string;
  }) => {
    const response = await apiClient.post('/reply/generate', data, { timeout: 0 });
    return response.data;
  },

  /**
   * 单条回复原地微调
   */
  refineSuggestion: async (data: {
    originalContent: string;
    refineGoal: string;
    opponentMessage?: string;
    roleBackground?: string;
  }) => {
    const response = await apiClient.post('/reply/refine', data, { timeout: 0 });
    return response.data as { code: number; message: string; data: RefineSuggestionResponse };
  },

  regenerateReplies: async (historyId: string, data?: {
    modelPreference?: string;
    excludeSuggestionIds?: string[];
    excludeContents?: string[];
  }) => {
    const response = await apiClient.post(`/reply/history/${historyId}/regenerate`, data || {}, { timeout: 0 });
    return response.data;
  },

  /**
   * 获取历史记录列表
   */
  getHistory: async (page: number = 1, size: number = 10) => {
    const response = await apiClient.get('/reply/history', {
      params: { page, size },
    });
    return response.data;
  },

  /**
   * 获取历史记录详情
   */
  getHistoryDetail: async (historyId: string) => {
    const response = await apiClient.get(`/reply/history/${historyId}`);
    return response.data;
  },

  /**
   * 获取历史记录的回复建�?
   */
  getHistorySuggestions: async (historyId: string) => {
    const response = await apiClient.get(`/reply/history/${historyId}/suggestions`);
    return response.data;
  },

  /**
   * 删除历史记录
   */
  deleteHistory: async (historyId: string) => {
    const response = await apiClient.delete(`/reply/history/${historyId}`);
    return response.data;
  },

  /**
   * 收藏/取消收藏历史记录
   */
  toggleFavorite: async (historyId: string) => {
    const response = await apiClient.post(`/reply/history/${historyId}/favorite`);
    return response.data;
  },

  /**
   * 获取收藏的历史记�?
   */
  getFavoriteHistory: async () => {
    const response = await apiClient.get('/reply/history/favorite');
    return response.data;
  },
};

export const replyChatAPI = {
  listSessions: async (page: number = 1, size: number = 30, keyword?:string, profileId?:string) => {
    const response = await apiClient.get('/reply/chat-sessions', {
      params: { page, size, keyword, profileId },
    });
    return response.data;
  },

  createSession: async (data?: {
    historyId?: string;
    suggestionId?: string;
    sentReply?: string;
    personProfileId?: string;
    roleBackground?: string;
    title?: string;
    mode?: 'reply' | 'rewrite';
    modelPreference?: string;
  }) => {
    const response = await apiClient.post('/reply/chat-sessions', data || {});
    return response.data;
  },

  getSession: async (sessionId: string) => {
    const response = await apiClient.get(`/reply/chat-sessions/${sessionId}`);
    return response.data;
  },

  updateSession: async (
    sessionId: string,
    data: {
      title?: string;
      roleBackground?: string;
      personProfileId?: string;
      mode?: 'reply' | 'rewrite';
    }
  ) => {
    const response = await apiClient.patch(`/reply/chat-sessions/${sessionId}`, data);
    return response.data;
  },

  appendMessage: async (
    sessionId: string,
    data: {
      role: 'opponent' | 'user';
      content: string;
    }
  ) => {
    const response = await apiClient.post(`/reply/chat-sessions/${sessionId}/messages`, data);
    return response.data;
  },

  generateSuggestions: async (sessionId: string, data: {
    opponentMessage?: string;
    chatImage?: string | null;
    userIntent?: string;
    modelPreference?: string;
    excludeSuggestionIds?: string[];
    mode?: 'reply' | 'rewrite';
    draftReply?: string;
    rewriteGoals?: string[];
    talkTypeContext?: string;
    roleBackground?: string;
  }, signal?:AbortSignal) => {
    const response = await apiClient.post(`/reply/chat-sessions/${sessionId}/suggestions`, data, { timeout: 0, signal });
    return response.data;
  },

  generateSuggestionsStream: async (
    sessionId: string,
    data: {
      opponentMessage?: string;
      chatImage?: string | null;
      userIntent?: string;
      modelPreference?: string;
      excludeSuggestionIds?: string[];
      mode?: 'reply' | 'rewrite';
      draftReply?: string;
      rewriteGoals?: string[];
      talkTypeContext?: string;
      roleBackground?: string;
    },
    handlers?: ReplyStreamHandlers,
    signal?: AbortSignal,
  ) => {
    const token = localStorage.getItem('access_token');
    return consumeReplySseStream(
      `${API_BASE_URL}/reply/chat-sessions/${sessionId}/suggestions/stream`,
      token ? { Authorization: `Bearer ${token}` } : {},
      data,
      handlers,
      signal,
      () => replyChatAPI.generateSuggestions(sessionId, data, signal),
      () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
        window.dispatchEvent(new Event('auth_logout'));
      },
    );
  },

  regenerateSuggestions: async (sessionId: string, data?: {
    userIntent?: string;
    modelPreference?: string;
    excludeSuggestionIds?: string[];
    mode?: 'reply' | 'rewrite';
    draftReply?: string;
    rewriteGoals?: string[];
    talkTypeContext?: string;
    roleBackground?: string;
  }, signal?: AbortSignal) => {
    const response = await apiClient.post(`/reply/chat-sessions/${sessionId}/suggestions/regenerate`, data || {}, { timeout: 0, signal });
    return response.data;
  },

  regenerateSuggestionsStream: async (
    sessionId: string,
    data?: {
      userIntent?: string;
      modelPreference?: string;
      excludeSuggestionIds?: string[];
      mode?: 'reply' | 'rewrite';
      draftReply?: string;
      rewriteGoals?: string[];
      talkTypeContext?: string;
      roleBackground?: string;
    },
    handlers?: ReplyStreamHandlers,
    signal?: AbortSignal,
  ) => {
    const token = localStorage.getItem('access_token');
    return consumeReplySseStream(
      `${API_BASE_URL}/reply/chat-sessions/${sessionId}/suggestions/regenerate/stream`,
      token ? { Authorization: `Bearer ${token}` } : {},
      data || {},
      handlers,
      signal,
      () => replyChatAPI.regenerateSuggestions(sessionId, data, signal),
      () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
        window.dispatchEvent(new Event('auth_logout'));
      },
    );
  },

  adoptSuggestion: async (sessionId: string, data: {
    suggestionId: string;
    finalContent: string;
  }) => {
    const response = await apiClient.post(`/reply/chat-sessions/${sessionId}/adopt`, data);
    return response.data;
  },

  extractProfileDraft: async (sessionId: string) => {
    const response = await apiClient.post(
      `/reply/chat-sessions/${sessionId}/extract-profile-draft`,
      {},
      { timeout: 60000 }
    );
    return response.data as {
      code: number;
      message: string;
      data: SessionProfileDraft;
    };
  },

  convertToProfile: async (
    sessionId: string,
    data: SessionProfileDraft
  ) => {
    const response = await apiClient.post(
      `/reply/chat-sessions/${sessionId}/convert-to-profile`,
      data
    );
    return response.data;
  },

  deleteSession: async (sessionId: string) => {
    const response = await apiClient.delete(`/reply/chat-sessions/${sessionId}`);
    return response.data;
  },
};

/**
 * 个人单条高情商话术素材库 API
 */
export const savedPhraseAPI = {
  list: async (params?: { sceneTag?: string; keyword?: string }) => {
    const response = await apiClient.get('/phrases', { params });
    return response.data as { code: number; message: string; data: SavedPhrase[] };
  },

  create: async (data: {
    folder?:string; tags?:string;
    sourceSuggestionId?: string;
    content: string;
    reason?: string;
    styleLabel?: string;
    sceneTag?: string;
    roleBackground?: string;
  }) => {
    const response = await apiClient.post('/phrases', data);
    return response.data as { code: number; message: string; data: SavedPhrase };
  },

  update: async (
    id: string,
    data: {
      content?: string;
      reason?: string;
      styleLabel?: string;
      sceneTag?: string;
      roleBackground?: string;
      folder?:string; tags?:string;
      isPinned?: boolean;
    }
  ) => {
    const response = await apiClient.patch(`/phrases/${id}`, data);
    return response.data as { code: number; message: string; data: SavedPhrase };
  },

  remove: async (id: string) => {
    const response = await apiClient.delete(`/phrases/${id}`);
    return response.data;
  },
};

/**
 * 配额相关 API
 */
export const quotaAPI = {
  /**
   * 获取配额状�?
   */
  getQuotaStatus: async () => {
    const response = await apiClient.get('/quota/status');
    return response.data;
  },

};

export interface PaymentOrder {
  id: string;
  orderNo: string;
  email: string;
  tier: 'lite' | 'pro';
  amountCents: number;
  status: string;
  paymentUrl: string;
  qrImageUrl: string;
  expiresTime?: string;
  createTime?: string;
  submittedTime?: string;
  issuedTime?: string;
  mailedTime?: string;
}

export const paymentAPI = {
  createOrder: async (data: { tier: 'lite' | 'pro'; email?: string }) => (await apiClient.post('/payment/orders', data)).data,
  submitOrder: async (orderId: string) => (await apiClient.post(`/payment/orders/${orderId}/submit`)).data,
  cancelOrder: async (orderId: string) => (await apiClient.post(`/payment/orders/${orderId}/cancel`)).data,
  getMyOrders: async () => (await apiClient.get('/payment/orders')).data,
};

export const adminPaymentAPI = {
  list: async (status = 'SUBMITTED') => (await apiClient.get('/admin/payment-orders', { params: { status } })).data,
  issue: async (orderId: string) => (await apiClient.post(`/admin/payment-orders/${orderId}/issue`)).data,
  reject: async (orderId: string) => (await apiClient.post(`/admin/payment-orders/${orderId}/reject`)).data,
};

export const ossAPI = {
  getPresignedUploadUrl: async (data: { fileName: string; contentType: string }) => {
    const response = await apiClient.post('/oss/presign', data);
    return response.data;
  },
};

/**
 * 人物档案相关 API
 */
export const profileAPI = {
  /**
   * 获取人物档案列表
   */
  getProfiles: async () => {
    const response = await apiClient.get('/profile');
    return response.data;
  },

  /**
   * 获取单个人物档案
   */
  getProfile: async (profileId: string) => {
    const response = await apiClient.get(`/profile/${profileId}`);
    return response.data;
  },

  /**
   * 创建人物档案
   */
  createProfile: async (data: {
    name: string;
    gender?: string;
    age?: number;
    personality?: string;
    occupation?: string;
    zodiacSign?: string;
    chineseZodiac?: string;
    hobbies?: string;
    relationship?: string;
    notes?: string;
    avatarUrl?: string;
  }) => {
    const response = await apiClient.post('/profile', data);
    return response.data;
  },

  /**
   * 更新人物档案
   */
  updateProfile: async (profileId: string, data: Partial<{
    name: string;
    gender: string;
    age: number;
    personality: string;
    occupation: string;
    zodiacSign: string;
    chineseZodiac: string;
    hobbies: string;
    relationship: string;
    notes: string;
    avatarUrl: string;
  }>) => {
    const response = await apiClient.put(`/profile/${profileId}`, data);
    return response.data;
  },

  /**
   * 删除人物档案
   */
  deleteProfile: async (profileId: string) => {
    const response = await apiClient.delete(`/profile/${profileId}`);
    return response.data;
  },

  /**
   * 获取人物相关的历史记�?
   */
  getProfileHistory: async (profileId: string, page: number = 1, size: number = 10) => {
    const response = await apiClient.get(`/profile/${profileId}/history`, {
      params: { page, size },
    });
    return response.data;
  },

  /**
   * 获取人物档案聊天历史详情
   */
  getProfileHistoryDetail: async (profileId: string, historyId: string) => {
    const response = await apiClient.get(`/profile/${profileId}/history/${historyId}`);
    return response.data;
  },

  /**
   * 删除人物档案聊天历史
   */
  deleteProfileHistory: async (profileId: string, historyId: string) => {
    const response = await apiClient.delete(`/profile/${profileId}/history/${historyId}`);
    return response.data;
  },

  /**
   * 收藏/取消收藏人物档案聊天历史
   */
  toggleProfileHistoryFavorite: async (profileId: string, historyId: string) => {
    const response = await apiClient.post(`/profile/${profileId}/history/${historyId}/favorite`);
    return response.data;
  },

  getProfileGuide: async (profileId: string) => {
    const response = await apiClient.get(`/profile/${profileId}/guide`);
    return response.data as { code: number; message: string; data: ProfileGuideResponse };
  },

  generateProfileGuide: async (profileId: string) => {
    const response = await apiClient.post(
      `/profile/${profileId}/guide/generate`,
      {},
      { timeout: 90000 }
    );
    return response.data as { code: number; message: string; data: ProfileGuideResponse };
  },
};

export interface SessionProfileDraft {
  name: string;
  relationship: string;
  personality: string;
  notes: string;
  memories: Array<{
    category: MemoryCategory;
    content: string;
  }>;
}

export interface ProfilePlaybookData {
  summary: string;
  temperature: string;
  temperatureReason: string;
  whatWorks: string[];
  taboos: string[];
  openingTips: string[];
  nextStepAdvice: string;
}

export interface ProfileGuideResponse {
  guide: ProfilePlaybookData | null;
  updatedAt: string | null;
  tier: 'free' | 'lite' | 'pro' | string;
  canGenerate: boolean;
  pointCost: number;
}

export interface RoleplayPreset {
  id: string;
  badge: string;
  title: string;
  opponentRole: string;
  opponentPersona: string;
  userGoal: string;
  difficulty: 'normal' | 'hard';
  openingHint: string;
  aiGenerated?: boolean;
}

export interface RoleplayEntitlement {
  tier: 'free' | 'lite' | 'pro';
  emailVerified: boolean;
  requiresEmailVerification: boolean;
  periodType: 'week' | 'day';
  sessionLimit: number;
  sessionsUsed: number;
  sessionsRemaining: number;
  canStartSession: boolean;
  canUseAiGenerate: boolean;
  aiGenerateLimit: number;
  aiGenerateUsed: number;
  aiGenerateRemaining: number;
  canUseHardDifficulty: boolean;
  canBindProfile: boolean;
}

export interface RoleplayMessage {
  role: 'opponent' | 'user';
  content: string;
  mood?: string | null;
  tension?: number | null;
  coachTip?: string | null;
  suggestedAngle?: string | null;
  createdAt?: string | null;
}

export interface RoleplayHighlightMove {
  quote: string;
  why: string;
  betterVersion?: string | null;
}

export interface RoleplayCoachHint {
  label: string;
  content: string;
  tip: string;
}

export interface RoleplayReview {
  score: number;
  grade: string;
  headline: string;
  summary: string;
  bestMove: RoleplayHighlightMove;
  riskyMove: RoleplayHighlightMove;
  keyTakeaways: string[];
}

export interface RoleplaySessionSummary {
  id: string;
  personProfileId?: string | null;
  scenarioTitle: string;
  opponentRole: string;
  difficulty: 'normal' | 'hard' | string;
  turnCount: number;
  maxTurns: number;
  status: 'active' | 'completed' | string;
  score?: number;
  grade?: string;
  headline?: string;
  createTime?: string;
  updateTime?: string;
}

export interface RoleplaySessionDetail extends RoleplaySessionSummary {
  opponentPersona?: string | null;
  userGoal: string;
  messages: RoleplayMessage[];
  review: RoleplayReview | null;
  entitlement?: RoleplayEntitlement;
}

export const roleplayAPI = {
  getPresets: async () => {
    const response = await apiClient.get('/roleplay/presets');
    return response.data as {
      code: number;
      message: string;
      data: {
        categories?: string[];
        presets: RoleplayPreset[];
        sampleReview: RoleplayReview;
        entitlement?: RoleplayEntitlement;
      };
    };
  },

  generateScenarios: async (data: {
    category?: string;
    excludeTitles?: string[];
    keyword?: string;
    personProfileId?: string;
    count?: number;
  }) => {
    const response = await apiClient.post('/roleplay/scenarios/generate', data, { timeout: 60000 });
    return response.data as {
      code: number;
      message: string;
      data: { scenarios: RoleplayPreset[]; entitlement: RoleplayEntitlement };
    };
  },

  listSessions: async () => {
    const response = await apiClient.get('/roleplay/sessions');
    return response.data as { code: number; message: string; data: RoleplaySessionSummary[] };
  },

  getSession: async (sessionId: string) => {
    const response = await apiClient.get(`/roleplay/sessions/${sessionId}`);
    return response.data as { code: number; message: string; data: RoleplaySessionDetail };
  },

  startSession: async (data: {
    scenarioTitle: string;
    opponentRole: string;
    opponentPersona?: string;
    userGoal: string;
    difficulty?: 'normal' | 'hard';
    personProfileId?: string;
    maxTurns?: number;
  }) => {
    const response = await apiClient.post('/roleplay/sessions', data, { timeout: 90000 });
    return response.data as { code: number; message: string; data: RoleplaySessionDetail };
  },

  sendTurn: async (sessionId: string, message: string) => {
    const response = await apiClient.post(
      `/roleplay/sessions/${sessionId}/turn`,
      { message },
      { timeout: 90000 }
    );
    return response.data as { code: number; message: string; data: RoleplaySessionDetail };
  },

  finishSession: async (sessionId: string) => {
    const response = await apiClient.post(
      `/roleplay/sessions/${sessionId}/finish`,
      {},
      { timeout: 90000 }
    );
    return response.data as { code: number; message: string; data: RoleplaySessionDetail };
  },

  getCoachHints: async (sessionId: string) => {
    const response = await apiClient.post(
      `/roleplay/sessions/${sessionId}/hint`,
      {},
      { timeout: 60000 }
    );
    return response.data as { code: number; message: string; data: RoleplayCoachHint[] };
  },

  deleteSession: async (sessionId: string) => {
    const response = await apiClient.delete(`/roleplay/sessions/${sessionId}`);
    return response.data;
  },
};

/**
 * 游客 API（无需认证）
 */
export const getGuestId = () => {
  if (typeof window === "undefined") {
    return "server";
  }

  const storageKey = "high-eq-guest-id";
  const existingId = window.localStorage.getItem(storageKey);
  if (existingId) {
    return existingId;
  }

  const newId = window.crypto.randomUUID();
  window.localStorage.setItem(storageKey, newId);
  return newId;
};

export const guestHeaders = () => ({
  "X-Guest-Id": getGuestId(),
});

function assertTalkTypeResponse<T extends { code?: number; message?: string; data?: unknown }>(response: T): T {
  if (response.code !== undefined && response.code !== 200) {
    throw new Error(response.message || "TalkType 请求失败");
  }

  return response;
}

export const guestApi = {
  /**
   * 游客生成回复
   */
  generateReplies: async (data: {
    chatContent?: string;
    roleBackground?: string;
    userIntent?: string;
    mode?: 'reply' | 'rewrite';
    draftReply?: string;
    rewriteGoals?: string[];
    talkTypeContext?: string;
  }) => {
    const response = await axios.post(`${API_BASE_URL}/guest/reply/generate`, data, {
      headers: guestHeaders(),
    });
    return response.data;
  },

  /**
   * 游客流式生成回复（边生成边展示潜台词与 5 条回复）
   */
  generateRepliesStream: async (
    data: {
      chatContent?: string;
      roleBackground?: string;
      userIntent?: string;
      mode?: 'reply' | 'rewrite';
      draftReply?: string;
      rewriteGoals?: string[];
      talkTypeContext?: string;
    },
    handlers?: ReplyStreamHandlers,
    signal?: AbortSignal,
  ) => {
    return consumeReplySseStream(
      `${API_BASE_URL}/guest/reply/generate/stream`,
      guestHeaders(),
      data,
      handlers,
      signal,
      () => guestApi.generateReplies(data),
      undefined,
      true,
    );
  },

  /**
   * 获取游客剩余点数
   */
  getRemainingQuota: async () => {
    const response = await axios.get(`${API_BASE_URL}/guest/reply/quota`, {
      headers: guestHeaders(),
    });
    return response.data;
  },

  generateTalkTypeDeepReport: async (data: TalkTypeDeepReportRequest): Promise<{ code: number; message: string; data: TalkTypeDeepReport }> => {
    const response = await axios.post(`${API_BASE_URL}/guest/talktype/deep-report`, data, {
      headers: guestHeaders(),
      timeout: 0,
    });
    return assertTalkTypeResponse(response.data);
  },

  createTalkTypeShareReport: async (data: TalkTypeShareReportPayload): Promise<{ code: number; message: string; data: TalkTypeShareReport }> => {
    const response = await axios.post(`${API_BASE_URL}/guest/talktype/reports/share`, data, {
      headers: guestHeaders(),
    });
    return assertTalkTypeResponse(response.data);
  },

  getTalkTypeShareReport: async (shareId: string): Promise<{ code: number; message: string; data: TalkTypeShareReport }> => {
    const response = await axios.get(`${API_BASE_URL}/guest/talktype/reports/${shareId}`, {
      headers: guestHeaders(),
    });
    return assertTalkTypeResponse(response.data);
  },

  getWechatJsSdkSignature: async (url: string): Promise<{ code: number; message: string; data: WechatJsSdkSignature }> => {
    const response = await axios.get(`${API_BASE_URL}/guest/wechat/js-sdk-signature`, {
      headers: guestHeaders(),
      params: { url },
    });
    return assertTalkTypeResponse(response.data);
  },
};

export default apiClient;

export interface Memory {
  id: string;
  content: string;
  category?: MemoryCategory;
  status?: MemoryStatus;
  source?: "manual" | "auto" | "extract" | string;
  createdAt?: string;
  updatedAt?: string;
}
export interface MemoryCandidate {
  category: MemoryCategory;
  content: string;
}
export interface Usage { operation:string; points:number; model:string; createdAt:string }
function checked<T>(response:{data:{code:number;message:string;data:T}}):T {
 if(response.data.code!==200) throw new Error(response.data.message);
 return response.data.data
}
export const assistantAPI = {
 transcribe:async (audio:File):Promise<string> => {
   const formData = new FormData();
   formData.append("audio", audio);
   const data = checked<{ text: string }>(await apiClient.post("/copilot/transcribe", formData, {
     headers: { "Content-Type": "multipart/form-data" },
     timeout: 60000,
   }));
   return data.text;
 },
 analyze:async (task:"memory"|"style"|"summary"|"risk"|"read"|"sample",text:string,model?:string,images?:string[]) =>
 checked<string>(await apiClient.post("/copilot/analyze",{task,text,model,images},{timeout:120000})),
 usage:async(page:number)=>checked<Usage[]>(await apiClient.get("/copilot/usage",{params:{page}})),
 memories:async(id:string)=>checked<Memory[]>(await apiClient.get("/copilot/memory/"+id)),
 save:async(id:string,content:string,category:MemoryCategory="fact",source:"manual"|"auto"|"extract"="manual")=>
   checked<Memory[]>(await apiClient.post("/copilot/memory/"+id,{content,category,source})),
 saveBatch:async(id:string,items:Array<{content:string;category:MemoryCategory;source?:string}>)=>
   checked<Memory[]>(await apiClient.post("/copilot/memory/"+id+"/batch",items)),
 updateMemory:async(id:string,memoryId:string,patch:{content?:string;category?:MemoryCategory;status?:MemoryStatus})=>
   checked<Memory[]>(await apiClient.put("/copilot/memory/"+id+"/"+memoryId,patch)),
 extractMemories:async(id:string,source?:string)=>
   checked<MemoryCandidate[]>(await apiClient.post("/copilot/memory/"+id+"/extract",source?{source}:{}, {timeout:120000})),
 remove:async(id:string,key:string)=>checked<Memory[]>(await apiClient.delete("/copilot/memory/"+id+"/"+key))
}
