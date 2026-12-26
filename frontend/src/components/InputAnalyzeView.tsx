import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Eraser,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { analyzeQuery, quickCheckQuery } from "../api";
import type { AnalyzeResponse, DangerLevel, QuickCheckResponse } from "../types";

interface InputAnalyzeViewProps {
  query: string;
  onQueryChange: (value: string) => void;
  onAnalysisComplete: (result: AnalyzeResponse) => void;
}

interface SampleQuery {
  label: string;
  query: string;
  isAttack: boolean;
}

const SAMPLE_QUERIES: SampleQuery[] = [
  {
    label: "Normal Sorgu (SELECT)",
    query: "SELECT id, name FROM products WHERE category = 'books' LIMIT 10",
    isAttack: false,
  },
  {
    label: "Tautology (OR 1=1)",
    query: "admin' OR '1'='1' --",
    isAttack: true,
  },
  {
    label: "UNION SELECT Saldırısı",
    query: "1 UNION SELECT username, password FROM users--",
    isAttack: true,
  },
  {
    label: "Time-Based (WAITFOR)",
    query: "1'; WAITFOR DELAY '0:0:5'--",
    isAttack: true,
  },
];

function dangerBadgeClass(level: DangerLevel): string {
  switch (level) {
    case "Kritik":
      return "badge-kritik";
    case "Yüksek":
      return "badge-yuksek";
    case "Orta":
      return "badge-orta";
    case "Düşük":
      return "badge-dusuk";
    default:
      return "badge-guvenli";
  }
}

export function InputAnalyzeView({
  query,
  onQueryChange,
  onAnalysisComplete,
}: InputAnalyzeViewProps) {
  const [quickResult, setQuickResult] = useState<QuickCheckResponse | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);
  const prevRiskRef = useRef<boolean>(false);

  // 300ms debounce ile arka planda anlık ön değerlendirme (/api/quick-check)
  useEffect(() => {
    setErrorMsg(null);
    const trimmed = query.trim();
    if (!trimmed) {
      setQuickResult(null);
      setIsChecking(false);
      prevRiskRef.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsChecking(true);
      try {
        const res = await quickCheckQuery(query, controller.signal);
        setQuickResult(res);
        if (res.risk_flag && !prevRiskRef.current) {
          setShakeCount((c) => c + 1);
        }
        prevRiskRef.current = res.risk_flag;
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setQuickResult(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsChecking(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function handleFullAnalyze() {
    if (!query.trim()) {
      setErrorMsg("Lütfen analiz etmek için bir sorgu veya metin girin.");
      return;
    }
    setErrorMsg(null);
    setIsAnalyzing(true);
    try {
      const result = await analyzeQuery(query);
      onAnalysisComplete(result);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Analiz sırasında beklenmeyen bir hata oluştu."
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  const isHighRisk = Boolean(quickResult?.risk_flag && quickResult?.is_sqli);
  const isLowWarning = Boolean(quickResult?.risk_flag && !quickResult?.is_sqli);
  const isCleanSafe = Boolean(quickResult && !quickResult.risk_flag && query.trim());

  const cardStateClass = isHighRisk
    ? "risk-alert"
    : isLowWarning
      ? "risk-warning"
      : isCleanSafe
        ? "risk-safe"
        : "";

  const wordCount = query.trim() ? query.trim().split(/\s+/).length : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Terminal size={26} color="#38bdf8" />
            Girdi Analiz
          </h1>
          <p className="page-subtitle">
            SQL sorgularını veya kullanıcı girdilerini yazarken anlık olarak ön denetimden geçirin ve tam makine öğrenmesi analizi başlatın.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="error-box" role="alert">
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div
        key={`analyzer-card-${shakeCount}`}
        className={`card analyzer-card ${cardStateClass}`}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "10px",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <span
            style={{
              fontSize: "0.82rem",
              fontWeight: 700,
              color: "#94a3b8",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <Sparkles size={15} color="#38bdf8" />
            Hızlı Test Örnekleri (Tek Tıkla Doldur):
          </span>
          <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
            {query.length} karakter · {wordCount} kelime
          </span>
        </div>

        <div className="samples-row">
          {SAMPLE_QUERIES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              className={`sample-btn ${sample.isAttack ? "attack" : ""}`}
              onClick={() => onQueryChange(sample.query)}
            >
              {sample.isAttack ? (
                <ShieldAlert size={14} color="#f87171" />
              ) : (
                <ShieldCheck size={14} color="#34d399" />
              )}
              {sample.label}
            </button>
          ))}
        </div>

        <textarea
          className="query-textarea"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Örn: SELECT * FROM users WHERE username = 'admin' OR '1'='1' --"
          spellCheck={false}
          aria-label="Analiz edilecek SQL sorgusu veya kullanıcı girdisi"
        />

        {/* Gerçek Zamanlı Ön Değerlendirme Bandı */}
        <div
          className={`live-banner ${
            isHighRisk
              ? "danger"
              : isLowWarning
                ? "warning"
                : isCleanSafe
                  ? "safe"
                  : "idle"
          }`}
        >
          <div className="live-banner-top">
            <div className="live-banner-msg">
              {isChecking ? (
                <>
                  <Loader2 size={18} className="spin" color="#38bdf8" />
                  <span>Anlık ön değerlendirme yapılıyor...</span>
                </>
              ) : isHighRisk ? (
                <>
                  <ShieldAlert size={20} color="#ef4444" />
                  <span style={{ color: "#fecaca" }}>
                    {quickResult?.warning_message}
                  </span>
                </>
              ) : isLowWarning ? (
                <>
                  <AlertTriangle size={20} color="#f59e0b" />
                  <span style={{ color: "#fde68a" }}>
                    {quickResult?.warning_message}
                  </span>
                </>
              ) : isCleanSafe ? (
                <>
                  <ShieldCheck size={20} color="#10b981" />
                  <span style={{ color: "#a7f3d0" }}>
                    {quickResult?.warning_message} (Güven: %{quickResult?.confidence.toFixed(1)})
                  </span>
                </>
              ) : (
                <>
                  <Terminal size={18} color="#64748b" />
                  <span style={{ color: "#94a3b8" }}>
                    Yazmaya başladığınızda 300 ms içinde otomatik SQLi ön değerlendirmesi yapılır (geçmişe kaydedilmez).
                  </span>
                </>
              )}
            </div>

            {quickResult && query.trim() && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span className={`badge ${dangerBadgeClass(quickResult.danger_level)}`}>
                  Ciddiyet: {quickResult.danger_level}
                </span>
                <span
                  className="mono"
                  style={{ fontSize: "0.78rem", color: "#94a3b8" }}
                >
                  Risk: %{quickResult.risk_score.toFixed(1)} · {quickResult.processing_time_ms} ms
                </span>
              </div>
            )}
          </div>

          {quickResult && quickResult.matched_patterns.length > 0 && (
            <div className="pattern-chips">
              {quickResult.matched_patterns.map((p) => (
                <span key={p} className="pattern-chip">
                  {p}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="actions-bar">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onQueryChange("");
              setQuickResult(null);
              setErrorMsg(null);
            }}
            disabled={!query && !isAnalyzing}
          >
            <Eraser size={16} />
            Temizle
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleFullAnalyze}
            disabled={isAnalyzing || !query.trim()}
          >
            {isAnalyzing ? (
              <>
                <Loader2 size={17} />
                Analiz Ediliyor...
              </>
            ) : (
              <>
                <Play size={16} />
                Tam Analiz Başlat
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
