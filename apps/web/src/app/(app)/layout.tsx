import { Suspense } from "react";
import { AppHeader } from "@/components/navigation/AppHeader";
import { Sidebar } from "@/components/navigation/Sidebar";
import { PageActionsBar } from "@/components/navigation/PageActionsBar";
import { RightIconRail } from "@/components/navigation/RightIconRail";
import { RightQuickPanel } from "@/components/navigation/RightQuickPanel";
import { UniversalSearch } from "@/components/navigation/UniversalSearch";
import { PageFindBar } from "@/components/navigation/PageFindBar";
import { RouteScrollReset } from "@/components/navigation/RouteScrollReset";
import { TradeImportProvider } from "@/components/trades/TradeImportContext";
import { TopBarProvider } from "@/context/TopBarContext";
import { TableSearchProvider } from "@/context/TableSearchContext";
import { RightPanelProvider } from "@/context/RightPanelContext";
import { RoutePermissionGate } from "@/components/auth/RoutePermissionGate";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <TradeImportProvider>
      <TopBarProvider>
        <TableSearchProvider>
          <RightPanelProvider>
            {/* Unified Navy-Gradient App Shell: Full-width Header on top, Left Sidebar + Edge-to-Edge White Workspace + Right Quick-Panel + Right Icon Rail */}
            <div
              id="app-shell-root"
              className="flex flex-col h-screen w-screen overflow-clip bg-gradient-to-b from-[#0A1A4A] via-[#102E7A] to-[#1D4ED8]"
            >
              <AppHeader />

              <div className="flex-1 flex min-h-0 overflow-hidden gap-2 px-0 md:pr-1 pb-2">
                {/* Left Collapsible Sidebar */}
                <Suspense fallback={<div className="w-60 h-full bg-transparent shrink-0 hidden md:block" />}>
                  <Sidebar />
                </Suspense>

                {/* Center White Workspace: Edge-to-Edge data (no outer padding / no max-width wrapper) */}
                <div
                  id="app-main-island"
                  className="flex-1 flex flex-col h-full min-w-0 bg-white rounded-2xl shadow-2xl border border-white/20 overflow-clip relative isolate z-0"
                >
                  <PageActionsBar />
                  <PageFindBar />
                  <main
                    id="main-content-scroll"
                    className="flex-1 min-h-0 overflow-y-auto bg-white"
                  >
                    <RoutePermissionGate>{children}</RoutePermissionGate>
                  </main>
                </div>

                {/* Optional Right Quick-Panel Drawer (compact Master data view) */}
                <RightQuickPanel />

                {/* Slim Far-Right Icon Rail */}
                <RightIconRail />
              </div>
            </div>

            <Suspense fallback={null}>
              <RouteScrollReset />
            </Suspense>
            <UniversalSearch />
          </RightPanelProvider>
        </TableSearchProvider>
      </TopBarProvider>
    </TradeImportProvider>
  );
}
