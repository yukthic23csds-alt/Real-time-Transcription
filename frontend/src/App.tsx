import { AudioWaveform, History, Mic } from "lucide-react";
import { BrowserRouter, NavLink, Route, Routes } from "react-router-dom";
import { HistoryPage } from "./pages/HistoryPage";
import { RecordPage } from "./pages/RecordPage";
import { TranscriptReportPage } from "./pages/TranscriptReportPage";

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#0B0F1A] text-slate-100">
        <header className="border-b border-[#1F2937] bg-[#0B0F1A]/90 backdrop-blur-xs">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-2.5 font-semibold text-white">
              <AudioWaveform className="h-5 w-5 text-amber-400" />
              <span>Hinglish Live STT</span>
            </div>
            <nav className="flex items-center gap-2">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isActive
                      ? "bg-[#121828] text-amber-400 border border-[#1F2937]"
                      : "text-slate-400 hover:bg-[#121828] hover:text-slate-100"
                  }`
                }
              >
                <Mic className="h-4 w-4" />
                Record
              </NavLink>
              <NavLink
                to="/history"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isActive
                      ? "bg-[#121828] text-amber-400 border border-[#1F2937]"
                      : "text-slate-400 hover:bg-[#121828] hover:text-slate-100"
                  }`
                }
              >
                <History className="h-4 w-4" />
                History
              </NavLink>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <Routes>
            <Route path="/" element={<RecordPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/history/:id" element={<TranscriptReportPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
