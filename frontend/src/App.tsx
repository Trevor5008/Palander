import { Route, Routes, useLocation } from "react-router-dom";
import { Header } from "./components/Header";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { DailyRedirect } from "./components/DailyRedirect";
import { DesktopOnlyRoute } from "./components/DesktopOnlyRoute";
import { isViewportHeightWorkspacePath } from "./constants/layout";
import { useLayoutWidth } from "./hooks/useLayoutWidth";
import { MonthlyView } from "./pages/MonthlyView";
import { WeeklyView } from "./pages/WeeklyView";
import { DailyView } from "./pages/DailyView";
import { PlanningView } from "./pages/PlanningView";
import { LoginView } from "./pages/LoginView";

function AppShell({ children }: { children: React.ReactNode }) {
    const { pathname } = useLocation();
    const widthClass = useLayoutWidth();
    const useViewportHeight = isViewportHeightWorkspacePath(pathname);

    return (
        <div
            className={`bg-bg text-text ${useViewportHeight ? "flex h-dvh max-h-dvh flex-col overflow-hidden" : "min-h-screen"}`}
        >
            <Header widthClass={widthClass} />
            <main
                className={`mx-auto w-full ${widthClass} ${useViewportHeight
                    ? "flex min-h-0 flex-1 flex-col px-2 pb-[max(0px,env(safe-area-inset-bottom))] pt-2 sm:px-6 sm:pt-0"
                    : "max-h-screen overflow-hidden px-3 py-6 sm:px-6 sm:py-8"
                    }`}
            >
                {children}
            </main>
        </div>
    );
}

export function App() {
    return (
        <AppShell>
            <Routes>
                <Route path="/login" element={<LoginView />} />
                <Route element={<ProtectedRoute />}>
                    <Route path="/" element={<DailyView />} />
                    <Route path="/planning" element={<PlanningView />} />
                    <Route path="/daily" element={<DailyRedirect />} />
                    <Route
                        path="/weekly"
                        element={
                            <DesktopOnlyRoute>
                                <WeeklyView />
                            </DesktopOnlyRoute>
                        }
                    />
                    <Route path="/monthly" element={<MonthlyView />} />
                </Route>
            </Routes>
        </AppShell>
    );
}