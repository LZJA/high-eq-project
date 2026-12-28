import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch, useLocation } from "wouter";
import { Suspense, lazy, useEffect } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { QuotaProvider } from "./contexts/QuotaContext";
import { PwaInstallProvider } from "./contexts/PwaInstallContext";
import { PwaInstallDialog } from "./components/PwaInstallDialog";
import { PaymentActivationWatcher } from "./components/PaymentActivationWatcher";
import { HelmetProvider } from "react-helmet-async";
import ProtectedRoute from "./components/ProtectedRoute";
import { BrandMark } from "./components/icons/BrandIcons";
import {
  loadCopilotWorkspace,
  loadFavorites,
  loadHistory,
  loadOrders,
  loadPersonProfiles,
  loadReplyChatHistory,
  loadRoleplayPractice,
  loadTalkType,
  schedulePrimaryTabPrefetch,
} from "./lib/routePrefetch";

// 若当前入口即为工作台/续聊路由，在模块顶层立即并行启动主工作台分包下载
if (typeof window !== "undefined") {
  const p = window.location.pathname;
  if (p === "/app" || p.startsWith("/reply-chat/") || /^\/profiles\/[^/]+\/chat$/.test(p)) {
    void loadCopilotWorkspace();
  }
}

const Home = lazy(() => import("./pages/Home"));

const HighEqReply = lazy(() => import("./pages/HighEqReply"));
const ScenariosIndex = lazy(() => import("./pages/ScenariosIndex"));
const ScenarioDetail = lazy(() => import("./pages/ScenarioDetail"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const CopilotWorkspace = lazy(loadCopilotWorkspace);
const ReplyChatHistory = lazy(loadReplyChatHistory);
const GuestReplyApp = lazy(() => import("./pages/GuestReplyApp"));
const GuestReplyChatSession = lazy(() => import("./pages/GuestReplyChatSession"));
const History = lazy(loadHistory);
const Favorites = lazy(loadFavorites);
const PersonProfiles = lazy(loadPersonProfiles);
const PersonProfileForm = lazy(() => import("./pages/PersonProfileForm"));
const PersonProfileDetail = lazy(() => import("./pages/PersonProfileDetail"));
const AdminStatistics = lazy(() => import("./pages/AdminStatistics"));
const Orders = lazy(loadOrders);
const TalkType = lazy(loadTalkType);
const TalkTypeSharedResult = lazy(() => import("./pages/TalkTypeSharedResult"));
const RoleplayPractice = lazy(loadRoleplayPractice);
const NotFound = lazy(() => import("./pages/NotFound"));

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen warm-canvas flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-center">
        <BrandMark className="size-10 animate-pulse" />
        <p className="text-xs text-muted-foreground">加载中...</p>
      </div>
    </div>
  );
}

function ScrollToTop() {
  const [location] = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [location]);

  return null;
}

function Router() {
  const { user, isLoading } = useAuth();
  const [location] = useLocation();

  useEffect(() => {
    if (user && !isLoading) {
      schedulePrimaryTabPrefetch(location);
    }
  }, [user, isLoading, location]);

  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteLoadingFallback />}>
        <Switch>
          <Route path={"/"} component={Home} />
          <Route path={"/high-eq-reply"} component={HighEqReply} />
          <Route path={"/scenarios/:slug"}>
            {({ slug }: { slug: string }) => <ScenarioDetail slug={slug} />}
          </Route>
          <Route path={"/scenarios"} component={ScenariosIndex} />
          <Route path={"/talktype/result/:shareId"}>
            {({ shareId }: { shareId: string }) => <TalkTypeSharedResult shareId={shareId} />}
          </Route>
          <Route path={"/talktype/result"} component={TalkType} />
          <Route path={"/talktype"} component={TalkType} />
          <Route path={"/login"} component={Login} />
          <Route path={"/register"} component={Register} />
          <Route path={"/app"}>
            {() =>
              isLoading ? <RouteLoadingFallback/> : user ? (
                <ProtectedRoute>
                  <CopilotWorkspace />
                </ProtectedRoute>
              ) : (
                <GuestReplyApp />
              )
            }
          </Route>
          <Route path={"/history"}>
            {() => (
              <ProtectedRoute>
                <History />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/reply-chat/:sessionId"}>
            {({ sessionId }: { sessionId: string }) => (
              <ProtectedRoute>
                <CopilotWorkspace key={sessionId} initialSessionId={sessionId} />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/guest-reply-chat/:sessionId"}>
            {({ sessionId }: { sessionId: string }) => (
              <GuestReplyChatSession sessionId={sessionId} />
            )}
          </Route>
          <Route path={"/reply-chat-history"}>
            {() => (
              <ProtectedRoute>
                <ReplyChatHistory />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/favorites"}>
            {() => (
              <ProtectedRoute>
                <Favorites />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/orders"}>
            {() => (
              <ProtectedRoute>
                <Orders />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/profiles"}>
            {() => (
              <ProtectedRoute>
                <PersonProfiles />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/profiles/new"}>
            {() => (
              <ProtectedRoute>
                <PersonProfileForm />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/profiles/:profileId/edit"}>
            {({ profileId }: { profileId: string }) => (
              <ProtectedRoute>
                <PersonProfileForm profileId={profileId} />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/profiles/:profileId/chat"}>
            {({ profileId }: { profileId: string }) => (
              <ProtectedRoute>
                <CopilotWorkspace key={profileId} initialProfileId={profileId} />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/profiles/:profileId"}>
            {({ profileId }: { profileId: string }) => (
              <ProtectedRoute>
                <PersonProfileDetail profileId={profileId} />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/roleplay/:sessionId"}>
            {({ sessionId }: { sessionId: string }) => (
              <ProtectedRoute>
                <RoleplayPractice sessionId={sessionId} />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/roleplay"}>
            {() => (
              <ProtectedRoute>
                <RoleplayPractice />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/admin"}>
            {() => (
              <ProtectedRoute>
                <AdminStatistics />
              </ProtectedRoute>
            )}
          </Route>
          <Route path={"/404"} component={NotFound} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </>
  );
}

function App() {
  return (
    <HelmetProvider>
      <ErrorBoundary>
        <AuthProvider>
          <QuotaProvider>
            <ThemeProvider switchable>
              <PwaInstallProvider>
                <TooltipProvider>
                  <Toaster />
                  <PwaInstallDialog />
                  <PaymentActivationWatcher />
                  <Router />
                </TooltipProvider>
              </PwaInstallProvider>
            </ThemeProvider>
          </QuotaProvider>
        </AuthProvider>
      </ErrorBoundary>
    </HelmetProvider>
  );
}

export default App;
