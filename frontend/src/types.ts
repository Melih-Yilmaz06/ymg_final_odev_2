export type DangerLevel = "Güvenli" | "Düşük" | "Orta" | "Yüksek" | "Kritik";
export type ElementSeverity = "Düşük" | "Orta" | "Yüksek" | "Kritik";
export type HistoryFilter = "all" | "sqli" | "safe";
export type TabId = "analyze" | "result" | "models" | "history";

export interface SuspiciousElement {
  pattern: string;
  matched_text: string;
  category: string;
  severity: ElementSeverity;
  start: number;
  end: number;
  description: string;
}

export type DecisionSource = "model" | "hibrit_kural" | "model_ve_kural";

export interface AnalyzeResponse {
  id: number;
  query: string;
  is_sqli: boolean;
  label: "SQLi" | "Güvenli";
  ml_label?: "SQLi" | "Güvenli";
  decision_source?: DecisionSource;
  confidence: number;
  sqli_probability: number;
  risk_score: number;
  danger_level: DangerLevel;
  summary_message: string;
  suspicious_elements: SuspiciousElement[];
  processing_time_ms: number;
  model_name: string;
  created_at: string;
}

export interface QuickCheckResponse {
  query: string;
  is_sqli: boolean;
  label: "SQLi" | "Güvenli";
  ml_label?: "SQLi" | "Güvenli";
  decision_source?: DecisionSource;
  confidence: number;
  sqli_probability: number;
  risk_score: number;
  danger_level: DangerLevel;
  risk_flag: boolean;
  warning_message: string;
  matched_patterns: string[];
  processing_time_ms: number;
}

export interface HistoryListResponse {
  total: number;
  filtered_count: number;
  sqli_count: number;
  safe_count: number;
  items: AnalyzeResponse[];
}

export interface ClearHistoryResponse {
  status: "cleared";
  deleted_count: number;
  message: string;
}

export interface ConfusionMatrix {
  tn: number;
  fp: number;
  fn: number;
  tp: number;
}

export interface ModelMetricItem {
  name: string;
  is_best: boolean;
  cv_f1_mean?: number | null;
  cv_f1_std?: number | null;
  cv_accuracy_mean?: number | null;
  cv_precision_mean?: number | null;
  cv_recall_mean?: number | null;
  cv_roc_auc_mean?: number | null;
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  confusion_matrix: ConfusionMatrix;
  avg_inference_ms: number;
  train_time_s: number;
}

export interface ModelsResponse {
  best_model: string;
  validation_method?: string | null;
  selection_reason: string;
  model_file: string;
  model_size_mb: number;
  feature_extraction: {
    method?: string;
    char_tfidf?: Record<string, unknown>;
    word_tfidf?: Record<string, unknown>;
  };
  dataset_summary: {
    source_file?: string;
    raw_rows?: number;
    cleaned_rows?: number;
    train_rows?: number;
    test_rows?: number;
    removed_whitespace_only?: number;
    removed_conflicting_labels?: number;
    removed_normalized_duplicates?: number;
    class_distribution?: {
      normal?: number;
      sqli?: number;
    };
  };
  models: ModelMetricItem[];
}

export interface HealthResponse {
  status: "ok" | "degraded";
  model_loaded: boolean;
  model_name: string | null;
  metrics_loaded: boolean;
  history_count: number;
}
