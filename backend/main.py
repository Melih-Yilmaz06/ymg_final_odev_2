from contextlib import asynccontextmanager
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

try:
    from .analyzer import SQLiAnalyzer
    from .database import clear_history, count_history, init_db, insert_history, list_history
    from .schemas import (
        AnalyzeRequest,
        AnalyzeResponse,
        ClearHistoryResponse,
        HealthResponse,
        HistoryListResponse,
        ModelsResponse,
        QuickCheckRequest,
        QuickCheckResponse,
    )
except ImportError:
    from analyzer import SQLiAnalyzer
    from database import clear_history, count_history, init_db, insert_history, list_history
    from schemas import (
        AnalyzeRequest,
        AnalyzeResponse,
        ClearHistoryResponse,
        HealthResponse,
        HistoryListResponse,
        ModelsResponse,
        QuickCheckRequest,
        QuickCheckResponse,
    )

analyzer = SQLiAnalyzer()


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    analyzer.load()
    yield


app = FastAPI(
    title="SQL Injection Tespit API",
    description="Makine Öğrenmesi tabanlı SQL Injection tespit, anlık ön değerlendirme, geçmiş yönetimi ve model performans servisi.",
    version="1.0.0",
    lifespan=lifespan,
)

# React (Vite / CRA) geliştirme sunucuları için CORS ayarları
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=HealthResponse, tags=["Sistem"])
def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok" if analyzer.is_ready else "degraded",
        model_loaded=analyzer.is_ready,
        model_name=analyzer.model_name if analyzer.is_ready else None,
        metrics_loaded=analyzer.metrics is not None,
        history_count=count_history(),
    )


@app.post("/api/analyze", response_model=AnalyzeResponse, tags=["Analiz"])
def analyze_query(payload: AnalyzeRequest) -> AnalyzeResponse:
    if not analyzer.is_ready:
        raise HTTPException(status_code=503, detail="ML modeli henüz hazır değil.")
    result = analyzer.analyze(payload.query)
    saved = insert_history(result)
    return AnalyzeResponse(**saved)


@app.post("/api/quick-check", response_model=QuickCheckResponse, tags=["Analiz"])
def quick_check_query(payload: QuickCheckRequest) -> QuickCheckResponse:
    if not analyzer.is_ready:
        raise HTTPException(status_code=503, detail="ML modeli henüz hazır değil.")
    result = analyzer.quick_check(payload.query)
    return QuickCheckResponse(**result)


@app.get("/api/history", response_model=HistoryListResponse, tags=["Geçmiş"])
def get_history(
    search: Optional[str] = Query(default=None, description="Sorgu metninde anahtar kelime araması"),
    filter: Literal["all", "sqli", "safe"] = Query(
        default="all", description="Sonuç türüne göre filtre: all | sqli | safe"
    ),
    limit: int = Query(default=100, ge=1, le=1000, description="Döndürülecek maksimum kayıt sayısı"),
) -> HistoryListResponse:
    data = list_history(search=search, filter_type=filter, limit=limit)
    return HistoryListResponse(**data)


@app.delete("/api/history", response_model=ClearHistoryResponse, tags=["Geçmiş"])
def delete_history() -> ClearHistoryResponse:
    deleted = clear_history()
    return ClearHistoryResponse(
        status="cleared",
        deleted_count=deleted,
        message=f"{deleted} adet analiz kaydı veritabanından temizlendi.",
    )


@app.get("/api/models", response_model=ModelsResponse, tags=["Model Performansı"])
def get_models() -> ModelsResponse:
    try:
        metrics = analyzer.get_metrics()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ModelsResponse(**metrics)
