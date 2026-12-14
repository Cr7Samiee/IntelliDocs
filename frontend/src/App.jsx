import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ToastProvider } from "./components/ToastProvider";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import MyDocuments from "./pages/MyDocuments";
import DocumentWorkspace from "./pages/DocumentWorkspace";
import AiChat from "./pages/AiChat";

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/documents" element={<MyDocuments />} />
          <Route path="/workspace" element={<DocumentWorkspace />} />
          <Route path="/workspace/:documentId" element={<DocumentWorkspace />} />
          <Route path="/chat" element={<AiChat />} />
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
