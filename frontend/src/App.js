import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import DashboardLayout from "./components/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import ImageAnalysis from "./pages/ImageAnalysis";
import TextAnalysis from "./pages/TextAnalysis";
import Chat from "./pages/Chat";
import Patients from "./pages/Patients";
import Reports from "./pages/Reports";

function App() {
  return (
    <div className="min-h-screen bg-slate-950">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<DashboardLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="image-analysis" element={<ImageAnalysis />} />
            <Route path="text-analysis" element={<TextAnalysis />} />
            <Route path="chat" element={<Chat />} />
            <Route path="patients" element={<Patients />} />
            <Route path="reports" element={<Reports />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster 
        position="top-right" 
        toastOptions={{
          style: {
            background: '#1e293b',
            border: '1px solid #334155',
            color: '#f8fafc',
          },
        }}
      />
    </div>
  );
}

export default App;
