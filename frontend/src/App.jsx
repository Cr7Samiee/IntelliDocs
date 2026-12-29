import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ToastProvider } from "./components/ToastProvider";
import { WorkspaceProvider } from "./context/WorkspaceProvider";
import AiChat from "./pages/AiChat";
import Dashboard from "./pages/Dashboard";
import DocumentWorkspace from "./pages/DocumentWorkspace";
import Flashcards from "./pages/Flashcards";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import McqGenerator from "./pages/McqGenerator";
import MyDocuments from "./pages/MyDocuments";
import Settings from "./pages/Settings";
import Signup from "./pages/Signup";
import Summaries from "./pages/Summaries";
import SsoCallback from "./pages/SsoCallback";

function App() {
  return (
    <WorkspaceProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/sso-callback" element={<SsoCallback />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/documents" element={<MyDocuments />} />
            <Route path="/workspace" element={<DocumentWorkspace />} />
            <Route path="/workspace/:documentId" element={<DocumentWorkspace />} />
            <Route path="/chat" element={<AiChat />} />
            <Route path="/summaries" element={<Summaries />} />
            <Route path="/mcqs" element={<McqGenerator />} />
            <Route path="/flashcards" element={<Flashcards />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/" element={<Landing />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </WorkspaceProvider>
  );
}

export default App;
