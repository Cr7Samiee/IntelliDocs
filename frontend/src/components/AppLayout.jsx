import { useState } from "react";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

export default function AppLayout({ children, ...topbarProps }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const isSidebarOpen = sidebarOpen || sidebarHovered;

  function closeSidebar() {
    setSidebarOpen(false);
    setSidebarHovered(false);
  }

  return (
    <div className="flex h-dvh max-h-dvh overflow-hidden bg-light-surface">
      {isSidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeSidebar}
          className="fixed inset-0 z-30 cursor-default bg-black/30 lg:hidden"
        />
      )}

      <Sidebar
        open={isSidebarOpen}
        onNavigate={closeSidebar}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") {
            setSidebarHovered(false);
          }
        }}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Topbar
          {...topbarProps}
          onMenuClick={() => {
            setSidebarHovered(false);
            setSidebarOpen((current) => !current);
          }}
          onMenuPointerEnter={(event) => {
            if (event.pointerType === "mouse") {
              setSidebarHovered(true);
            }
          }}
        />
        {children}
      </div>
    </div>
  );
}
