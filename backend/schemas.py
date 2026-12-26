from typing import Any, Literal, Optional
from pydantic import BaseModel, Field, field_validator


class AnalyzeRequest(BaseModel):
    query: str = Field(..., description="Analiz edilecek ham SQL veya kullanıcı giriş metni.")

    @field_validator("query")
    @classmethod
    def query_must_not_be_blank(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("Sorgu metni boş olamaz.")
        return value


class QuickCheckRequest(BaseModel):
    query: str = Field(default="", description="Anlık ön değerlendirme yapılacak metin.")


class SuspiciousElement(BaseModel):
    pattern: str = Field(..., description="Tespit edilen saldırı/sözdizimi kalıbı adı.")
    matched_text: str = Field(..., description="Sorgu içinde eşleşen tam alt metin.")
    category: str = Field(..., description="Saldırı tekniği kategorisi.")
    severity: Literal["Düşük", "Orta", "Yüksek", "Kritik"] = Field(
        ..., description="Kalıbın tekil risk seviyesi."
    )
    start: int = Field(..., ge=0, description="Eşleşmenin sorgudaki başlangıç karakter indeksi.")
    end: int = Field(..., ge=0, description="Eşleşmenin sorgudaki bitiş karakter indeksi.")
    description: str = Field(..., description="Kalıbın neden şüpheli olduğuna dair Türkçe açıklama.")


class AnalyzeResponse(BaseModel):
    id: int
    query: str
    is_sqli: bool
    label: Literal["SQLi", "Güvenli"]
    ml_label: Literal["SQLi", "Güvenli"] = "Güvenli"
    decision_source: Literal["model", "hibrit_kural", "model_ve_kural"] = "model"
    confidence: float = Field(..., ge=0.0, le=100.0, description="ML modelinin ham tahmin güven yüzdesi (0-100).")
    sqli_probability: float = Field(..., ge=0.0, le=1.0, description="Ham SQLi olasılığı (0-1).")
    risk_score: float = Field(..., ge=0.0, le=100.0, description="Yüzdelik nihai SQLi risk skoru (0-100).")
    danger_level: Literal["Güvenli", "Düşük", "Orta", "Yüksek", "Kritik"]
    summary_message: str
    suspicious_elements: list[SuspiciousElement] = Field(default_factory=list)
    processing_time_ms: float = Field(..., ge=0.0)
    model_name: str
    created_at: str


class QuickCheckResponse(BaseModel):
    query: str
    is_sqli: bool
    label: Literal["SQLi", "Güvenli"]
    ml_label: Literal["SQLi", "Güvenli"] = "Güvenli"
    decision_source: Literal["model", "hibrit_kural", "model_ve_kural"] = "model"
    confidence: float = Field(..., ge=0.0, le=100.0)
    sqli_probability: float = Field(..., ge=0.0, le=1.0)
    risk_score: float = Field(..., ge=0.0, le=100.0)
    danger_level: Literal["Güvenli", "Düşük", "Orta", "Yüksek", "Kritik"]
    risk_flag: bool
    warning_message: str
    matched_patterns: list[str] = Field(default_factory=list)
    processing_time_ms: float = Field(..., ge=0.0)


class HistoryListResponse(BaseModel):
    total: int
    filtered_count: int
    sqli_count: int
    safe_count: int
    items: list[AnalyzeResponse]


class ClearHistoryResponse(BaseModel):
    status: Literal["cleared"]
    deleted_count: int
    message: str


class ConfusionMatrixSchema(BaseModel):
    tn: int
    fp: int
    fn: int
    tp: int


class ModelMetricItem(BaseModel):
    name: str
    is_best: bool
    cv_f1_mean: Optional[float] = None
    cv_f1_std: Optional[float] = None
    cv_accuracy_mean: Optional[float] = None
    cv_precision_mean: Optional[float] = None
    cv_recall_mean: Optional[float] = None
    cv_roc_auc_mean: Optional[float] = None
    accuracy: float
    precision: float
    recall: float
    f1_score: float
    roc_auc: float
    confusion_matrix: ConfusionMatrixSchema
    avg_inference_ms: float
    train_time_s: float


class ModelsResponse(BaseModel):
    best_model: str
    validation_method: Optional[str] = None
    selection_reason: str
    model_file: str
    model_size_mb: float
    feature_extraction: dict[str, Any]
    dataset_summary: dict[str, Any]
    models: list[ModelMetricItem]


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    model_loaded: bool
    model_name: Optional[str] = None
    metrics_loaded: bool
    history_count: int
