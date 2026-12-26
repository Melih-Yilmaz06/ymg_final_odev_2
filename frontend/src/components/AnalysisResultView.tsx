import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Cpu,
  FileSearch,
  History,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type {
  AnalyzeResponse,
  DangerLevel,
  ElementSeverity,
  SuspiciousElement,
} from "../types";

interface AnalysisResultViewProps {
  result: AnalyzeResponse | null;
  fromHistory: boolean;
  onNewAnalysis: () => void;
  onBackToHistory: () => void;
}

const SEVERITY_PRIORITY: Record<ElementSeverity, number> = {
  Düşük: 1,
  Orta: 2,
  Yüksek: 3,
  Kritik: 4,
};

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

function highlightClass(sev: ElementSeverity): string {
  switch (sev) {
    case "Kritik":
      return "hl-kritik";
    case "Yüksek":
      return "hl-yuksek";
    case "Orta":
      return "hl-orta";
    default:
      return "hl-dusuk";
  }
}

interface TextSegment {
  text: string;
  severity: ElementSeverity | null;
  patterns: string[];
}

/**
 * Çakışan start-end aralıklarını bozmadan karakter bazında birleştirir ve
 * her segment için en yüksek ciddiyete göre vurgulama üretir.
 */
function buildHighlightedSegments(
  query: string,
  elements: SuspiciousElement[]
): TextSegment[] {
  if (!query || elements.length === 0) {
    return [{ text: query, severity: null, patterns: [] }];
  }

  const len = query.length;
  const charSeverity: Array<ElementSeverity | null> = new Array(len).fill(null);
  const charPatterns: Array<Set<string>> = Array.from(
    { length: len },
    () => new Set<string>()
  );

  for (const el of elements) {
    const s = Math.max(0, Math.min(len, el.start));
    const e = Math.max(s, Math.min(len, el.end));
    for (let i = s; i < e; i++) {
      charPatterns[i].add(el.pattern);
      const cur = charSeverity[i];
      if (!cur || SEVERITY_PRIORITY[el.severity] > SEVERITY_PRIORITY[cur]) {
        charSeverity[i] = el.severity;
      }
    }
  }

  const segments: TextSegment[] = [];
  let startIdx = 0;

  while (startIdx < len) {
    const sev = charSeverity[startIdx];
    const patKey = Array.from(charPatterns[startIdx]).sort().join("|");
    let endIdx = startIdx + 1;
    while (
      endIdx < len &&
      charSeverity[endIdx] === sev &&
      Array.from(charPatterns[endIdx]).sort().join("|") === patKey
    ) {
      endIdx++;
    }
    segments.push({
      text: query.slice(startIdx, endIdx),
      severity: sev,
      patterns: Array.from(charPatterns[startIdx]),
    });
    startIdx = endIdx;
  }

  return segments;
}

function formatDateTr(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function AnalysisResultView({
  result,
  fromHistory,
  onNewAnalysis,
  onBackToHistory,
}: AnalysisResultViewProps) {
  if (!result) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">
              <FileSearch size={26} color="#38bdf8" />
              Analiz Sonuç
            </h1>
            <p className="page-subtitle">
              Detaylı SQL Injection tahmin raporu, güven skoru ve şüpheli sözdizimi vurgulamaları.
            </p>
          </div>
        </div>

        <div className="card empty-state">
          <div className="empty-icon">
            <FileSearch size={30} />
          </div>
          <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
            Henüz Görüntülenecek Bir Analiz Sonucu Yok
          </h2>
          <p style={{ margin: 0, color: "#94a3b8", maxWidth: "460px", lineHeight: 1.6 }}>
            Girdi Analiz ekranından bir sorguyu test edebilir veya Analiz Geçmişi ekranından daha önce yapılmış bir kayda tıklayarak detaylarını burada inceleyebilirsiniz.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onNewAnalysis}
            style={{ marginTop: "6px" }}
          >
            <PlusCircle size={17} />
            Girdi Analiz Ekranına Git
          </button>
        </div>
      </div>
    );
  }

  const segments = buildHighlightedSegments(
    result.query,
    result.suspicious_elements
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <FileSearch size={26} color="#38bdf8" />
            Analiz Sonuç
            {fromHistory && (
              <span className="badge badge-dusuk" style={{ marginLeft: "6px" }}>
                <History size={13} />
                Geçmiş Kaydı #{result.id}
              </span>
            )}
          </h1>
          <p className="page-subtitle">
            {formatDateTr(result.created_at)} tarihinde analiz edildi.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {fromHistory && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onBackToHistory}
            >
              <ArrowLeft size={16} />
              Geçmişe Dön
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={onNewAnalysis}
          >
            <PlusCircle size={16} />
            Yeni Analiz
          </button>
        </div>
      </div>

      {/* Ana Durum Kartı */}
      <div className={`result-hero ${result.is_sqli ? "sqli" : "safe"}`}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: "16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: result.is_sqli
                ? "rgba(239, 68, 68, 0.22)"
                : "rgba(16, 185, 129, 0.22)",
              border: result.is_sqli
                ? "1px solid rgba(239, 68, 68, 0.5)"
                : "1px solid rgba(16, 185, 129, 0.5)",
              flexShrink: 0,
            }}
          >
            {result.is_sqli ? (
              <ShieldAlert size={30} color="#f87171" />
            ) : (
              <ShieldCheck size={30} color="#34d399" />
            )}
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 800 }}>
                {result.is_sqli
                  ? "SQL Injection Saldırısı Tespit Edildi"
                  : "Sorgu Güvenli Olarak Sınıflandırıldı"}
              </h2>
              <span className={`badge ${dangerBadgeClass(result.danger_level)}`}>
                Tehlike: {result.danger_level}
              </span>
            </div>
            <p style={{ margin: "6px 0 0", color: "#cbd5e1", fontSize: "0.94rem" }}>
              {result.summary_message}
            </p>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            fontSize: "0.82rem",
            color: "#94a3b8",
            alignItems: "flex-end",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Cpu size={14} color="#38bdf8" />
            Model: <strong style={{ color: "#f1f5f9" }}>{result.model_name}</strong>
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Clock size={14} color="#38bdf8" />
            İşlem Süresi:{" "}
            <strong className="mono" style={{ color: "#f1f5f9" }}>
              {result.processing_time_ms.toFixed(2)} ms
            </strong>
          </span>
        </div>
      </div>

      {/* Güven, Risk ve Ciddiyet Kartları */}
      <div className="metrics-grid">
        <div className="stat-card">
          <div className="stat-label">Model Güven Düzeyi (Gerçek ML)</div>
          <div className="stat-value">%{result.confidence.toFixed(2)}</div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{
                width: `${Math.min(100, Math.max(0, result.confidence))}%`,
                background:
                  (result.ml_label ?? result.label) === "SQLi"
                    ? "linear-gradient(90deg, #f97316, #ef4444)"
                    : "linear-gradient(90deg, #0ea5e9, #10b981)",
              }}
            />
          </div>
          <div style={{ fontSize: "0.78rem", color: "#94a3b8", marginTop: "8px", lineHeight: 1.45 }}>
            Model ham tahmini: <strong>{result.ml_label ?? result.label}</strong>{" "}
            <span className="mono">(SQLi: %{(result.sqli_probability * 100).toFixed(1)})</span>
            {result.decision_source === "hibrit_kural" && (
              <div style={{ marginTop: "6px" }}>
                <span className="badge badge-orta" style={{ fontSize: "0.72rem" }}>
                  Nihai Karar: Kritik Kural Koruması
                </span>
              </div>
            )}
            {result.decision_source === "model_ve_kural" && (
              <div style={{ marginTop: "6px" }}>
                <span className="badge badge-dusuk" style={{ fontSize: "0.72rem" }}>
                  Karar: ML + Kritik Kural Onayı
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            {result.decision_source === "hibrit_kural" || result.decision_source === "model_ve_kural"
              ? "Nihai Hibrit Risk Skoru"
              : "SQLi Risk Olasılığı"}
          </div>
          <div
            className="stat-value"
            style={{ color: result.risk_score >= 50 ? "#f87171" : "#34d399" }}
          >
            %{result.risk_score.toFixed(2)}
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{
                width: `${Math.min(100, Math.max(0, result.risk_score))}%`,
                background:
                  result.risk_score >= 70
                    ? "#ef4444"
                    : result.risk_score >= 50
                      ? "#f59e0b"
                      : "#10b981",
              }}
            />
          </div>
          <div style={{ fontSize: "0.78rem", color: "#94a3b8", marginTop: "8px" }}>
            Ham ML SQLi olasılığı:{" "}
            <span className="mono">{result.sqli_probability.toFixed(4)}</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Tehlike Ciddiyeti &amp; Bulgular</div>
          <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "10px" }}>
            <span
              className={`badge ${dangerBadgeClass(result.danger_level)}`}
              style={{ fontSize: "0.95rem", padding: "6px 14px" }}
            >
              {result.danger_level}
            </span>
          </div>
          <div style={{ fontSize: "0.82rem", color: "#94a3b8", marginTop: "14px" }}>
            Tespit edilen şüpheli unsur:{" "}
            <strong style={{ color: "#f1f5f9" }}>
              {result.suspicious_elements.length} adet
            </strong>
          </div>
        </div>
      </div>

      {/* Vurgulanmış Sorgu Alanı */}
      <div className="card" style={{ marginBottom: "20px" }}>
        <h3 className="card-title">
          <AlertOctagon size={18} color={result.is_sqli ? "#f87171" : "#38bdf8"} />
          Analiz Edilen Sorgu ve Şüpheli Bölge Vurgulaması
        </h3>

        <div className="query-highlight-box">
          {segments.map((seg, idx) =>
            seg.severity ? (
              <mark
                key={idx}
                className={`hl-mark ${highlightClass(seg.severity)}`}
                title={`Tespit: ${seg.patterns.join(" | ")} (${seg.severity})`}
              >
                {seg.text}
              </mark>
            ) : (
              <span key={idx}>{seg.text}</span>
            )
          )}
        </div>

        {result.suspicious_elements.length > 0 && (
          <div style={{ marginTop: "10px", fontSize: "0.78rem", color: "#94a3b8" }}>
            İpucu: Vurgulu kısımların üzerine gelerek eşleşen saldırı kalıbını görebilirsiniz.
          </div>
        )}
      </div>

      {/* Şüpheli Unsurlar Detay Listesi */}
      <div className="card">
        <h3 className="card-title">
          Tespit Edilen Şüpheli Unsurlar ({result.suspicious_elements.length})
        </h3>

        {result.suspicious_elements.length === 0 ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "14px 16px",
              borderRadius: "10px",
              background: "rgba(16, 185, 129, 0.1)",
              border: "1px solid rgba(16, 185, 129, 0.3)",
              color: "#a7f3d0",
              fontSize: "0.9rem",
            }}
          >
            <CheckCircle2 size={18} />
            <span>
              Sorgu metni içinde bilinen kural tabanlı SQL enjeksiyon kalıbı tespit edilmedi.
            </span>
          </div>
        ) : (
          <div className="elements-list">
            {result.suspicious_elements.map((el, idx) => (
              <div key={`${el.pattern}-${el.start}-${idx}`} className="element-item">
                <div className="element-header">
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <strong style={{ fontSize: "0.95rem" }}>{el.pattern}</strong>
                    <code className="matched-code">{el.matched_text}</code>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span className="badge badge-dusuk">{el.category}</span>
                    <span className={`badge ${dangerBadgeClass(el.severity)}`}>
                      {el.severity}
                    </span>
                    <span className="mono" style={{ fontSize: "0.76rem", color: "#94a3b8" }}>
                      Konum: [{el.start}–{el.end}]
                    </span>
                  </div>
                </div>
                <p style={{ margin: 0, color: "#cbd5e1", fontSize: "0.87rem", lineHeight: 1.5 }}>
                  {el.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
