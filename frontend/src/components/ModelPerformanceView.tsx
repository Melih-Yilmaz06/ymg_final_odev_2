import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  Database,
  Loader2,
  RefreshCw,
  Timer,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchModels } from "../api";
import type { ModelsResponse } from "../types";

export function ModelPerformanceView() {
  const [data, setData] = useState<ModelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadModels() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchModels();
      setData(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Model performans verileri yüklenemedi."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadModels();
  }, []);

  if (loading) {
    return (
      <div className="card empty-state">
        <Loader2 size={28} color="#38bdf8" />
        <span style={{ color: "#94a3b8" }}>Model performans metrikleri yükleniyor...</span>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div>
        <div className="error-box">
          <AlertTriangle size={18} />
          <span>{errorMsg || "Model verileri alınamadı."}</span>
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadModels}>
          <RefreshCw size={15} />
          Tekrar Dene
        </button>
      </div>
    );
  }

  const metricChartData = data.models.map((m) => ({
    name: m.name.replace(" (Calibrated)", "\n(Cal.)"),
    fullName: m.name,
    Accuracy: Number((m.accuracy * 100).toFixed(2)),
    Precision: Number((m.precision * 100).toFixed(2)),
    Recall: Number((m.recall * 100).toFixed(2)),
    "F1-Score": Number((m.f1_score * 100).toFixed(2)),
  }));

  const latencyChartData = [...data.models]
    .sort((a, b) => a.avg_inference_ms - b.avg_inference_ms)
    .map((m) => ({
      name: m.name,
      isBest: m.is_best,
      ms: Number(m.avg_inference_ms.toFixed(2)),
    }));

  const bestMetrics = data.models.find((m) => m.is_best) || data.models[0];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <BarChart3 size={26} color="#38bdf8" />
            Model Performans Paneli
          </h1>
          <p className="page-subtitle">
            Katmanlı test seti üzerinde karşılaştırılan 4 makine öğrenmesi algoritmasının metrikleri ve en iyi model seçimi.
          </p>
        </div>

        <button type="button" className="btn btn-secondary" onClick={loadModels}>
          <RefreshCw size={15} />
          Yenile
        </button>
      </div>

      {/* En İyi Model Özet Kartı */}
      <div className="best-model-banner">
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "16px",
            flexWrap: "wrap",
            marginBottom: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: "14px",
                background: "rgba(16, 185, 129, 0.22)",
                border: "1px solid rgba(16, 185, 129, 0.5)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Award size={26} color="#34d399" />
            </div>
            <div>
              <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#6ee7b7", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Aktif Üretim Modeli (En İyi Seçim)
              </div>
              <h2 style={{ margin: "2px 0 0", fontSize: "1.35rem", fontWeight: 800 }}>
                {data.best_model}
              </h2>
            </div>
          </div>

          {bestMetrics && (
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {bestMetrics.cv_f1_mean != null && (
                <span className="badge badge-guvenli">
                  CV F1 (5-Kat): %{(bestMetrics.cv_f1_mean * 100).toFixed(2)}
                </span>
              )}
              <span className="badge badge-guvenli">
                Test F1: %{(bestMetrics.f1_score * 100).toFixed(2)}
              </span>
              <span className="badge badge-guvenli">
                Precision: %{(bestMetrics.precision * 100).toFixed(2)} (FP: {bestMetrics.confusion_matrix.fp})
              </span>
              <span className="badge badge-dusuk">
                Recall: %{(bestMetrics.recall * 100).toFixed(2)} (FN: {bestMetrics.confusion_matrix.fn})
              </span>
              <span className="badge badge-dusuk">
                Model Boyutu: {data.model_size_mb} MB
              </span>
            </div>
          )}
        </div>

        <p style={{ margin: "0 0 14px", color: "#e2e8f0", fontSize: "0.93rem", lineHeight: 1.65 }}>
          {data.selection_reason}
        </p>

        <div
          style={{
            display: "flex",
            gap: "18px",
            flexWrap: "wrap",
            fontSize: "0.81rem",
            color: "#94a3b8",
            borderTop: "1px solid rgba(148, 163, 184, 0.18)",
            paddingTop: "12px",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Database size={14} color="#38bdf8" />
            Veri Seti: <strong>{data.dataset_summary.cleaned_rows?.toLocaleString("tr-TR")}</strong> temiz sorgu (Eğitim:{" "}
            {data.dataset_summary.train_rows?.toLocaleString("tr-TR")} / Test:{" "}
            {data.dataset_summary.test_rows?.toLocaleString("tr-TR")})
          </span>
          <span>
            Öznitelik Çıkarımı: <strong>{data.feature_extraction.method}</strong>
          </span>
        </div>
      </div>

      {/* Etkileşimli Karşılaştırma Grafikleri */}
      <div className="charts-grid">
        <div className="card">
          <h3 className="card-title">
            <BarChart3 size={18} color="#38bdf8" />
            Algoritma Performans Karşılaştırması (Accuracy, Precision, Recall, F1 — %)
          </h3>
          <div style={{ width: "100%", height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metricChartData}
                margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2d48" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#cbd5e1", fontSize: 11 }}
                  axisLine={{ stroke: "#2d4268" }}
                />
                <YAxis
                  domain={[84, 100.5]}
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={{ stroke: "#2d4268" }}
                  tickFormatter={(v: number) => `%${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0b1120",
                    border: "1px solid #2d4268",
                    borderRadius: "10px",
                    color: "#f1f5f9",
                    fontSize: "0.84rem",
                  }}
                  formatter={(value) => [`%${Number(value).toFixed(2)}`, ""]}
                />
                <Legend wrapperStyle={{ fontSize: "0.82rem", paddingTop: "8px" }} />
                <Bar dataKey="Accuracy" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Precision" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Recall" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="F1-Score" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">
            <Timer size={18} color="#38bdf8" />
            Ortalama Tek Sorgu Çıkarım Süresi (ms)
          </h3>
          <div style={{ width: "100%", height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={latencyChartData}
                layout="vertical"
                margin={{ top: 12, right: 24, left: 10, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2d48" />
                <XAxis
                  type="number"
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  axisLine={{ stroke: "#2d4268" }}
                  tickFormatter={(v: number) => `${v} ms`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={138}
                  tick={{ fill: "#cbd5e1", fontSize: 11 }}
                  axisLine={{ stroke: "#2d4268" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0b1120",
                    border: "1px solid #2d4268",
                    borderRadius: "10px",
                    color: "#f1f5f9",
                    fontSize: "0.84rem",
                  }}
                  formatter={(value) => [`${Number(value).toFixed(2)} ms / sorgu`, "Çıkarım Süresi"]}
                />
                <Bar dataKey="ms" radius={[0, 6, 6, 0]}>
                  {latencyChartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.isBest ? "#10b981" : "#6366f1"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 4 Modelin Tam Performans Tablosu */}
      <div className="card">
        <h3 className="card-title">Karşılaştırılan Modellerin Detaylı Performans Tablosu</h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Model</th>
                <th>CV F1 (5-Kat)</th>
                <th>Accuracy</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>F1-Score</th>
                <th>ROC-AUC</th>
                <th>TN</th>
                <th>FP</th>
                <th>FN</th>
                <th>TP</th>
                <th>Çıkarım (ms)</th>
              </tr>
            </thead>
            <tbody>
              {data.models.map((m) => (
                <tr key={m.name} className={m.is_best ? "best-model-row" : ""}>
                  <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                    {m.name}
                    {m.is_best && (
                      <span
                        className="badge badge-guvenli"
                        style={{ marginLeft: "8px", fontSize: "0.7rem" }}
                      >
                        En İyi
                      </span>
                    )}
                  </td>
                  <td className="mono" style={{ whiteSpace: "nowrap", fontWeight: 700 }}>
                    {m.cv_f1_mean != null
                      ? `%${(m.cv_f1_mean * 100).toFixed(2)}${m.cv_f1_std != null ? ` ±${(m.cv_f1_std * 100).toFixed(2)}` : ""}`
                      : "—"}
                  </td>
                  <td className="mono">%{(m.accuracy * 100).toFixed(2)}</td>
                  <td className="mono">%{(m.precision * 100).toFixed(2)}</td>
                  <td className="mono">%{(m.recall * 100).toFixed(2)}</td>
                  <td className="mono" style={{ fontWeight: 700 }}>
                    %{(m.f1_score * 100).toFixed(2)}
                  </td>
                  <td className="mono">{m.roc_auc.toFixed(5)}</td>
                  <td className="mono">{m.confusion_matrix.tn.toLocaleString("tr-TR")}</td>
                  <td
                    className="mono"
                    style={{
                      color: m.confusion_matrix.fp === 0 ? "#6ee7b7" : "#fcd34d",
                      fontWeight: 700,
                    }}
                  >
                    {m.confusion_matrix.fp}
                  </td>
                  <td
                    className="mono"
                    style={{
                      color: m.confusion_matrix.fn <= 10 ? "#7dd3fc" : "#fca5a5",
                      fontWeight: 700,
                    }}
                  >
                    {m.confusion_matrix.fn}
                  </td>
                  <td className="mono">{m.confusion_matrix.tp.toLocaleString("tr-TR")}</td>
                  <td className="mono">{m.avg_inference_ms.toFixed(2)} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
