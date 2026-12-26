import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  FileSearch,
  History,
  Shield,
  Terminal,
} from "lucide-react";
import { API_BASE_URL, fetchHealth } from "./api";
import { AnalysisResultView } from "./components/AnalysisResultView";
import { HistoryView } from "./components/HistoryView";
import { InputAnalyzeView } from "./components/InputAnalyzeView";
import { ModelPerformanceView } from "./components/ModelPerformanceView";
import type { AnalyzeResponse, HealthResponse, TabId } from "./types";

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("analyze");
  const [queryInput, setQueryInput] = useState("");
  const [selectedResult, setSelectedResult] = useState<AnalyzeResponse | null>(null);
  const [openedFromHistory, setOpenedFromHistory] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [historyCount, setHistoryCount] = useState<number>(0);

  const checkBackendHealth = useCallback(async () => {
    try {
      const h = await fetchHealth();
      setHealth(h);
      setHistoryCount(h.history_count);
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    void checkBackendHealth();
    const interval = window.setInterval(() => {
      void checkBackendHealth();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [checkBackendHealth]);

  function handleAnalysisComplete(result: AnalyzeResponse) {
    setSelectedResult(result);
    setOpenedFromHistory(false);
    setHistoryCount((prev) => prev + 1);
    setActiveTab("result");
  }

  function handleSelectHistoryRecord(record: AnalyzeResponse) {
    setSelectedResult(record);
    setOpenedFromHistory(true);
    setActiveTab("result");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Shield size={22} />
          </div>
          <div>
            <div className="brand-title">SQLi Shield</div>
            <div className="brand-sub">ML Güvenlik Analiz Paneli</div>
          </div>
        </div>

        <nav className="nav-menu" aria-label="Ana menü">
          <button
            type="button"
            className={`nav-item ${activeTab === "analyze" ? "active" : ""}`}
            onClick={() => setActiveTab("analyze")}
          >
            <span className="nav-item-left">
              <Terminal size={18} />
              Girdi Analiz
            </span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === "result" ? "active" : ""}`}
            onClick={() => setActiveTab("result")}
          >
            <span className="nav-item-left">
              <FileSearch size={18} />
              Analiz Sonuç
            </span>
            {selectedResult && (
              <span
                className={`nav-badge ${selectedResult.is_sqli ? "sqli" : "safe"}`}
              >
                {selectedResult.label}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === "models" ? "active" : ""}`}
            onClick={() => setActiveTab("models")}
          >
            <span className="nav-item-left">
              <BarChart3 size={18} />
              Model Performans
            </span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === "history" ? "active" : ""}`}
            onClick={() => setActiveTab("history")}
          >
            <span className="nav-item-left">
              <History size={18} />
              Analiz Geçmişi
            </span>
            <span className="nav-badge">{historyCount}</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="status-row">
            <span style={{ color: "#94a3b8", fontWeight: 600 }}>API Durumu</span>
            <span
              className={`status-pill ${health?.status === "ok" ? "online" : "offline"}`}
            >
              <span className="status-dot" />
              {health?.status === "ok" ? "Çevrimiçi" : "Bağlantı Yok"}
            </span>
          </div>
          <div className="status-row">
            <span style={{ color: "#64748b" }}>Aktif Model</span>
            <span
              className="mono"
              style={{ fontSize: "0.73rem", color: "#cbd5e1", fontWeight: 600 }}
            >
              {health?.model_name || "—"}
            </span>
          </div>
          <div
            className="mono"
            style={{
              fontSize: "0.7rem",
              color: "#64748b",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
            title={API_BASE_URL}
          >
            {API_BASE_URL}
          </div>
        </div>
      </aside>

      <main className="main-content">
        {activeTab === "analyze" && (
          <InputAnalyzeView
            query={queryInput}
            onQueryChange={setQueryInput}
            onAnalysisComplete={handleAnalysisComplete}
          />
        )}

        {activeTab === "result" && (
          <AnalysisResultView
            result={selectedResult}
            fromHistory={openedFromHistory}
            onNewAnalysis={() => setActiveTab("analyze")}
            onBackToHistory={() => setActiveTab("history")}
          />
        )}

        {activeTab === "models" && <ModelPerformanceView />}

        {activeTab === "history" && (
          <HistoryView
            onSelectRecord={handleSelectHistoryRecord}
            onHistoryChanged={setHistoryCount}
          />
        )}
      </main>
    </div>
  );
}

export default App;
