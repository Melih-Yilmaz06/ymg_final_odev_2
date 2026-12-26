import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  History,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { clearHistory, fetchHistory } from "../api";
import type {
  AnalyzeResponse,
  DangerLevel,
  HistoryFilter,
  HistoryListResponse,
} from "../types";

interface HistoryViewProps {
  onSelectRecord: (record: AnalyzeResponse) => void;
  onHistoryChanged: (newCount: number) => void;
}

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

export function HistoryView({
  onSelectRecord,
  onHistoryChanged,
}: HistoryViewProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [historyData, setHistoryData] = useState<HistoryListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchHistory({
        search: debouncedSearch,
        filter,
        limit: 200,
      });
      setHistoryData(res);
      onHistoryChanged(res.total);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Analiz geçmişi yüklenemedi."
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, filter, onHistoryChanged]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  async function handleConfirmClear() {
    setClearing(true);
    setErrorMsg(null);
    try {
      const res = await clearHistory();
      setConfirmOpen(false);
      setNoticeMsg(res.message);
      await loadHistory();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Geçmiş temizlenirken hata oluştu."
      );
    } finally {
      setClearing(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <History size={26} color="#38bdf8" />
            Analiz Geçmişi
          </h1>
          <p className="page-subtitle">
            SQLite veritabanına kaydedilen tüm tam analizleri arayın, filtreleyin ve detayını incelemek için bir kayda tıklayın.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void loadHistory()}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Yenile
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setNoticeMsg(null);
              setConfirmOpen(true);
            }}
            disabled={!historyData || historyData.total === 0}
          >
            <Trash2 size={15} />
            Geçmişi Temizle
          </button>
        </div>
      </div>

      {/* Özet Sayaçlar */}
      <div className="metrics-grid">
        <div className="stat-card">
          <div className="stat-label">Toplam Analiz</div>
          <div className="stat-value">{historyData?.total ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Tespit Edilen SQLi</div>
          <div className="stat-value" style={{ color: "#f87171" }}>
            {historyData?.sqli_count ?? 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Güvenli Sorgu</div>
          <div className="stat-value" style={{ color: "#34d399" }}>
            {historyData?.safe_count ?? 0}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="error-box">
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {noticeMsg && (
        <div className="success-box">
          <CheckCircle2 size={18} />
          <span>{noticeMsg}</span>
        </div>
      )}

      <div className="card">
        {/* Arama & Filtre Çubuğu */}
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Sorgu metninde ara (ör. UNION, SELECT, WAITFOR)..."
              aria-label="Geçmişte sorgu ara"
            />
          </div>

          <div className="filter-pills" role="group" aria-label="Sonuç filtresi">
            {(
              [
                { id: "all", label: "Tümü" },
                { id: "sqli", label: "SQLi" },
                { id: "safe", label: "Güvenli" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`filter-pill ${filter === opt.id ? "active" : ""}`}
                onClick={() => setFilter(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="empty-state" style={{ padding: "36px" }}>
            <Loader2 size={24} color="#38bdf8" />
            <span style={{ color: "#94a3b8" }}>Kayıtlar yükleniyor...</span>
          </div>
        ) : !historyData || historyData.items.length === 0 ? (
          <div className="empty-state" style={{ padding: "40px 16px" }}>
            <div className="empty-icon">
              <History size={28} />
            </div>
            <h3 style={{ margin: 0 }}>
              {historyData && historyData.total > 0
                ? "Arama veya filtreye uygun kayıt bulunamadı"
                : "Henüz analiz geçmişi kaydı yok"}
            </h3>
            <p style={{ margin: 0, color: "#94a3b8", fontSize: "0.9rem" }}>
              {historyData && historyData.total > 0
                ? "Farklı bir anahtar kelime deneyin veya filtreyi 'Tümü' olarak değiştirin."
                : "Girdi Analiz ekranında 'Tam Analiz Başlat' butonuna bastığınızda kayıtlar burada listelenir."}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Sorgu</th>
                  <th>Sonuç</th>
                  <th>Güven (%)</th>
                  <th>Tehlike Seviyesi</th>
                  <th>Süre</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {historyData.items.map((item) => (
                  <tr
                    key={item.id}
                    className="clickable-row"
                    onClick={() => onSelectRecord(item)}
                    title="Detayları Analiz Sonuç ekranında açmak için tıklayın"
                  >
                    <td style={{ whiteSpace: "nowrap", color: "#94a3b8", fontSize: "0.82rem" }}>
                      {formatDateTr(item.created_at)}
                    </td>
                    <td>
                      <div className="query-cell">{item.query}</div>
                    </td>
                    <td>
                      {item.is_sqli ? (
                        <span className="badge badge-kritik">
                          <ShieldAlert size={13} />
                          SQLi
                        </span>
                      ) : (
                        <span className="badge badge-guvenli">
                          <ShieldCheck size={13} />
                          Güvenli
                        </span>
                      )}
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      %{item.confidence.toFixed(1)}
                    </td>
                    <td>
                      <span className={`badge ${dangerBadgeClass(item.danger_level)}`}>
                        {item.danger_level}
                      </span>
                    </td>
                    <td className="mono" style={{ color: "#94a3b8", fontSize: "0.82rem" }}>
                      {item.processing_time_ms.toFixed(1)} ms
                    </td>
                    <td style={{ textAlign: "right", color: "#38bdf8" }}>
                      <ChevronRight size={17} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Geçmişi Temizleme Onay Penceresi */}
      {confirmOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-modal-title"
          onClick={() => !clearing && setConfirmOpen(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
              <AlertTriangle size={22} color="#ef4444" />
              <h3 id="clear-modal-title" style={{ margin: 0, fontSize: "1.1rem" }}>
                Analiz Geçmişini Temizle
              </h3>
            </div>
            <p style={{ margin: 0, color: "#cbd5e1", fontSize: "0.92rem", lineHeight: 1.6 }}>
              Veritabanındaki tüm <strong>{historyData?.total ?? 0} analiz kaydı</strong> kalıcı olarak silinecektir. Bu işlem geri alınamaz. Devam etmek istiyor musunuz?
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmOpen(false)}
                disabled={clearing}
              >
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn-danger-solid"
                onClick={handleConfirmClear}
                disabled={clearing}
              >
                {clearing ? "Temizleniyor..." : "Evet, Tümünü Sil"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
