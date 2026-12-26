import json
import re
import time
from pathlib import Path
from typing import Any, Optional

import joblib

BACKEND_DIR = Path(__file__).resolve().parent
MODELS_DIR = BACKEND_DIR / "models"
MODEL_PATH = MODELS_DIR / "best_sqli_model.joblib"
METRICS_PATH = MODELS_DIR / "metrics.json"

# SQL Injection şüpheli kalıp kuralları (konum ve Türkçe açıklama ile)
SUSPICIOUS_RULES: list[dict[str, Any]] = [
    {
        "pattern": "UNION SELECT",
        "regex": re.compile(r"\bunion\b\s+(?:all\s+)?\bselect\b", re.IGNORECASE),
        "category": "Union-Based Enjeksiyon",
        "severity": "Kritik",
        "description": "UNION SELECT birleşimi ile başka tablolardan yetkisiz veri çekilmeye çalışılıyor.",
    },
    {
        "pattern": "Tautology (OR/AND 1=1)",
        "regex": re.compile(
            r"\b(?:or|and)\b\s+(?:(['\"]?)([a-zA-Z0-9_]+)\1\s*=\s*\1\2\1?|\btrue\b)",
            re.IGNORECASE,
        ),
        "category": "Mantıksal Bypass",
        "severity": "Kritik",
        "description": "Her zaman doğru dönen mantıksal ifade ile kimlik doğrulama veya WHERE filtresi atlatılmaya çalışılıyor.",
    },
    {
        "pattern": "Zaman Tabanlı Gecikme (SLEEP / WAITFOR / BENCHMARK)",
        "regex": re.compile(
            r"\b(?:pg_sleep|sleep|benchmark)\s*\(|\bwaitfor\s+delay\b",
            re.IGNORECASE,
        ),
        "category": "Time-Based Blind SQLi",
        "severity": "Kritik",
        "description": "Veritabanını yapay olarak bekleterek kör (blind) SQL enjeksiyonu ile bilgi sızdırılmaya çalışılıyor.",
    },
    {
        "pattern": "Yıkıcı Komut (DROP / TRUNCATE / ALTER / EXEC)",
        "regex": re.compile(
            r"\b(?:drop\s+(?:table|database|user|view)|truncate\s+table|alter\s+table|xp_cmdshell|exec(?:ute)?\s*\()",
            re.IGNORECASE,
        ),
        "category": "Yıkıcı / Komut Çalıştırma",
        "severity": "Kritik",
        "description": "Veritabanı yapısını bozabilecek veya sistem komutu çalıştırabilecek kritik SQL ifadesi tespit edildi.",
    },
    {
        "pattern": "Sistem Şema / Bilgi Keşfi (information_schema / sys)",
        "regex": re.compile(
            r"\b(?:information_schema|sys\.all_tables|sysobjects|syscolumns|sqlite_master|utl_inaddr|load_file|into\s+outfile)\b",
            re.IGNORECASE,
        ),
        "category": "Keşif / Veri Sızdırma",
        "severity": "Kritik",
        "description": "Veritabanı tablo/sütun yapısını veya sistem dosyalarını okumaya yönelik meta-veri erişimi tespit edildi.",
    },
    {
        "pattern": "Yığın Sorgu (Stacked Query — ';')",
        "regex": re.compile(
            r";\s*(?:select|insert|update|delete|drop|alter|create|exec|waitfor|declare)\b",
            re.IGNORECASE,
        ),
        "category": "Stacked Queries",
        "severity": "Kritik",
        "description": "Noktalı virgül (;) sonrasında ikinci bir SQL komutu zincirlenerek çalıştırılmaya çalışılıyor.",
    },
    {
        "pattern": "SQL Satır Yorumu (-- veya #)",
        "regex": re.compile(r"--|/\*|\*/|#\s*$"),
        "category": "Yorum ile Kesme",
        "severity": "Yüksek",
        "description": "SQL yorum karakteri kullanılarak orijinal sorgunun geri kalan güvenlik kontrolleri devre dışı bırakılmaya çalışılıyor.",
    },
    {
        "pattern": "Tırnak Manipülasyonu (' veya \")",
        "regex": re.compile(
            r"'(?:\s*(?:or\b|and\b|union\b|--|\)|=|;(?!\s*$)))|(?:\b(?:or|and)\b\s*')|\"\s*(?:or\b|and\b|union\b|--)",
            re.IGNORECASE,
        ),
        "category": "Sözdizimi Kırma",
        "severity": "Yüksek",
        "description": "String sınırlarını kırıp SQL bağlamına geçmek için tırnak ve mantıksal operatör kombinasyonu kullanılıyor.",
    },
    {
        "pattern": "Karakter / Hex Kodlama (CHAR / CONCAT / 0x)",
        "regex": re.compile(r"\b(?:char|chr|concat|group_concat|unhex|hex)\s*\(|0x[0-9a-f]{4,}", re.IGNORECASE),
        "category": "Gizleme (Obfuscation)",
        "severity": "Yüksek",
        "description": "Filtreleri atlatmak veya veri birleştirmek için karakter/hex kodlama fonksiyonu kullanılıyor.",
    },
    {
        "pattern": "Sıralama / Sütun Keşfi (ORDER BY / GROUP BY)",
        "regex": re.compile(r"\b(?:order|group)\s+by\s+\d+\b", re.IGNORECASE),
        "category": "Keşif (Enumeration)",
        "severity": "Orta",
        "description": "Sayısal indeksli ORDER BY / GROUP BY ifadesi UNION saldırısı öncesi sütun sayısını keşfetmek için kullanılabilir.",
    },
    {
        "pattern": "Tekil Tırnak / Eşitlik Karşılaştırması",
        "regex": re.compile(r"'\s*=\s*'|\b\d+\s*=\s*\d+\b"),
        "category": "Mantıksal Karşılaştırma",
        "severity": "Orta",
        "description": "Sabit değerli eşitlik karşılaştırması potansiyel boolean enjeksiyon izi taşıyor.",
    },
]

SEVERITY_RANK = {"Düşük": 1, "Orta": 2, "Yüksek": 3, "Kritik": 4}

# Veri setinde az temsil edilen (ör. DROP TABLE, ; DELETE) bilinen kritik saldırılar için
# yüksek kesinlikli hibrit savunma taban skorları (normal sorgularda yanlış alarm üretmez).
CRITICAL_RULE_FLOORS: dict[str, float] = {
    "Yıkıcı Komut (DROP / TRUNCATE / ALTER / EXEC)": 92.0,
    "Zaman Tabanlı Gecikme (SLEEP / WAITFOR / BENCHMARK)": 92.0,
    "UNION SELECT": 90.0,
    "Tautology (OR/AND 1=1)": 90.0,
    "Yığın Sorgu (Stacked Query — ';')": 90.0,
    "Sistem Şema / Bilgi Keşfi (information_schema / sys)": 88.0,
}


def _is_standalone_select_union(query: str, suspicious_elements: list[dict[str, Any]]) -> bool:
    """SELECT ile başlayan standart SQL sorgularında yorum (-- / /*) olmadan kullanılan UNION SELECT'i ayırt eder."""
    if not re.match(r"^\s*select\b", query, re.IGNORECASE):
        return False
    has_comment = any(el["pattern"] == "SQL Satır Yorumu (-- veya #)" for el in suspicious_elements)
    return not has_comment


def apply_hybrid_decision(
    query: str,
    ml_is_sqli: bool,
    ml_confidence: float,
    ml_risk_score: float,
    suspicious_elements: list[dict[str, Any]],
) -> tuple[bool, float, float, str, bool]:
    """ML tahmini ile yüksek kesinlikli kritik SQLi kurallarını şeffaf biçimde birleştirir.

    Not: `confidence` her zaman gerçek ML modelinin kendi tahminine olan güvenidir;
    kural tabanı yalnızca nihai risk skorunu ve saldırı kararını etkiler.
    """
    ignore_union_alone = _is_standalone_select_union(query, suspicious_elements)

    floors = [
        CRITICAL_RULE_FLOORS[el["pattern"]]
        for el in suspicious_elements
        if el["pattern"] in CRITICAL_RULE_FLOORS
        and not (ignore_union_alone and el["pattern"] == "UNION SELECT")
    ]
    if not floors:
        return ml_is_sqli, ml_confidence, ml_risk_score, "model", False

    max_floor = max(floors)
    effective_is_sqli = True
    effective_risk = round(max(ml_risk_score, max_floor), 2)

    if not ml_is_sqli:
        decision_source = "hibrit_kural"
    else:
        decision_source = "model_ve_kural"

    rule_boosted = ml_is_sqli and effective_risk > ml_risk_score
    # Model güven düzeyi (ml_confidence) asla kural sabitiyle ezilmez
    return effective_is_sqli, ml_confidence, effective_risk, decision_source, rule_boosted


def extract_suspicious_elements(query: str) -> list[dict[str, Any]]:
    """Sorgu içindeki şüpheli SQLi kalıplarını konum ve açıklama bilgisiyle çıkarır."""
    findings: list[dict[str, Any]] = []
    seen_spans: set[tuple[str, int, int]] = set()

    for rule in SUSPICIOUS_RULES:
        for match in rule["regex"].finditer(query):
            span_key = (rule["pattern"], match.start(), match.end())
            if span_key in seen_spans:
                continue
            seen_spans.add(span_key)
            findings.append(
                {
                    "pattern": rule["pattern"],
                    "matched_text": match.group(0),
                    "category": rule["category"],
                    "severity": rule["severity"],
                    "start": match.start(),
                    "end": match.end(),
                    "description": rule["description"],
                }
            )
            # Aynı kuraldan en fazla 3 eşleşme alarak çıktıyı düzenli tut
            if sum(1 for f in findings if f["pattern"] == rule["pattern"]) >= 3:
                break

    findings.sort(key=lambda item: (-SEVERITY_RANK[item["severity"]], item["start"]))
    return findings


def determine_danger_level(
    query: str,
    is_sqli: bool,
    risk_score: float,
    suspicious_elements: list[dict[str, Any]],
) -> str:
    """Model risk skoru ve tespit edilen şüpheli unsurlara göre tehlike ciddiyetini belirler."""
    ignore_union_alone = _is_standalone_select_union(query, suspicious_elements)
    effective_elements = [
        el
        for el in suspicious_elements
        if not (ignore_union_alone and el["pattern"] == "UNION SELECT")
    ]
    has_critical = any(el["severity"] == "Kritik" for el in effective_elements)
    has_high = any(el["severity"] in ("Yüksek", "Kritik") for el in effective_elements)

    if is_sqli:
        if risk_score >= 85.0 or (risk_score >= 70.0 and has_critical):
            return "Kritik"
        if risk_score >= 70.0 or has_critical or (risk_score >= 60.0 and has_high):
            return "Yüksek"
        return "Orta"

    # Model Güvenli dedi ancak sınırda olasılık veya kritik kalıp varsa Düşük uyarı ver
    if risk_score >= 25.0 or has_critical:
        return "Düşük"
    return "Güvenli"


class SQLiAnalyzer:
    """Eğitilmiş ML pipeline'ını ve model metriklerini bellekte tutan analiz servisi."""

    def __init__(
        self,
        model_path: Path = MODEL_PATH,
        metrics_path: Path = METRICS_PATH,
    ) -> None:
        self.model_path = model_path
        self.metrics_path = metrics_path
        self.pipeline: Any = None
        self.metrics: Optional[dict[str, Any]] = None
        self.model_name: str = "Unknown"

    def load(self) -> None:
        if not self.model_path.exists():
            raise FileNotFoundError(f"Model dosyası bulunamadı: {self.model_path}")
        self.pipeline = joblib.load(self.model_path)

        if self.metrics_path.exists():
            with self.metrics_path.open("r", encoding="utf-8") as f:
                self.metrics = json.load(f)
            self.model_name = self.metrics.get("best_model", type(self.pipeline.steps[-1][1]).__name__)
        else:
            self.metrics = None
            self.model_name = type(self.pipeline.steps[-1][1]).__name__

    @property
    def is_ready(self) -> bool:
        return self.pipeline is not None

    def _predict_raw(self, query: str) -> tuple[bool, float, float, float]:
        if self.pipeline is None:
            raise RuntimeError("ML modeli henüz belleğe yüklenmedi.")
        probs = self.pipeline.predict_proba([query])[0]
        sqli_prob = float(probs[1])
        is_sqli = sqli_prob >= 0.5
        confidence = round(max(float(probs[0]), sqli_prob) * 100.0, 2)
        risk_score = round(sqli_prob * 100.0, 2)
        return is_sqli, round(sqli_prob, 6), confidence, risk_score

    def analyze(self, query: str) -> dict[str, Any]:
        """Tam analiz: ML tahmini + kritik kural hibrit güvencesi + şüpheli unsur çıkarımı."""
        t0 = time.perf_counter()
        ml_is_sqli, sqli_prob, ml_confidence, ml_risk_score = self._predict_raw(query)
        ml_label = "SQLi" if ml_is_sqli else "Güvenli"
        suspicious_elements = extract_suspicious_elements(query)
        is_sqli, confidence, risk_score, decision_source, rule_boosted = apply_hybrid_decision(
            query, ml_is_sqli, ml_confidence, ml_risk_score, suspicious_elements
        )
        danger_level = determine_danger_level(query, is_sqli, risk_score, suspicious_elements)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        label = "SQLi" if is_sqli else "Güvenli"
        if is_sqli:
            if decision_source == "hibrit_kural":
                summary_message = (
                    f"Kritik kural korumasıyla SQLi tespit edildi (Model ham tahmini: Güvenli, "
                    f"SQLi olasılığı %{ml_risk_score:.1f}; {len(suspicious_elements)} şüpheli unsur)."
                )
            elif rule_boosted:
                summary_message = (
                    f"SQL Injection saldırısı tespit edildi (Model tahmini: SQLi %{ml_risk_score:.1f}, "
                    f"Hibrit Risk: %{risk_score:.1f}, {len(suspicious_elements)} şüpheli unsur)."
                )
            elif suspicious_elements:
                summary_message = (
                    f"SQL Injection saldırısı tespit edildi (%{risk_score:.1f} risk, "
                    f"{len(suspicious_elements)} şüpheli unsur)."
                )
            else:
                summary_message = (
                    f"Makine öğrenmesi modeli sorguyu %{risk_score:.1f} olasılıkla SQL Injection olarak sınıflandırdı."
                )
        else:
            if danger_level == "Düşük":
                summary_message = (
                    f"Sorgu güvenli sınıflandırıldı (%{confidence:.1f} model güveni), ancak dikkat gerektiren kalıplar içeriyor."
                )
            else:
                summary_message = (
                    f"Sorgu güvenli görünüyor (%{confidence:.1f} model güveni, SQLi riski %{risk_score:.1f})."
                )

        return {
            "query": query,
            "is_sqli": is_sqli,
            "label": label,
            "ml_label": ml_label,
            "decision_source": decision_source,
            "confidence": confidence,
            "sqli_probability": sqli_prob,
            "risk_score": risk_score,
            "danger_level": danger_level,
            "summary_message": summary_message,
            "suspicious_elements": suspicious_elements,
            "processing_time_ms": elapsed_ms,
            "model_name": self.model_name,
        }

    def quick_check(self, query: str) -> dict[str, Any]:
        """Hızlı ön değerlendirme (veritabanına yazmaz)."""
        t0 = time.perf_counter()
        if not query or not query.strip():
            return {
                "query": query,
                "is_sqli": False,
                "label": "Güvenli",
                "ml_label": "Güvenli",
                "decision_source": "model",
                "confidence": 100.0,
                "sqli_probability": 0.0,
                "risk_score": 0.0,
                "danger_level": "Güvenli",
                "risk_flag": False,
                "warning_message": "Anlık kontrol için sorgu girmeye başlayın.",
                "matched_patterns": [],
                "processing_time_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            }

        ml_is_sqli, sqli_prob, ml_confidence, ml_risk_score = self._predict_raw(query)
        ml_label = "SQLi" if ml_is_sqli else "Güvenli"
        suspicious_elements = extract_suspicious_elements(query)
        is_sqli, confidence, risk_score, decision_source, _ = apply_hybrid_decision(
            query, ml_is_sqli, ml_confidence, ml_risk_score, suspicious_elements
        )
        danger_level = determine_danger_level(query, is_sqli, risk_score, suspicious_elements)
        matched_patterns = list(dict.fromkeys(el["pattern"] for el in suspicious_elements))
        risk_flag = is_sqli or danger_level != "Güvenli"
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        if is_sqli:
            if matched_patterns:
                top_patterns = ", ".join(matched_patterns[:2])
                if decision_source == "hibrit_kural":
                    warning_message = (
                        f"Kritik Kural Uyarısı: SQLi tespit edildi ({top_patterns}) — "
                        f"Model SQLi olasılığı %{ml_risk_score:.1f}, Hibrit Risk %{risk_score:.1f}."
                    )
                else:
                    warning_message = f"Uyarı: Olası SQLi tespit edildi ({top_patterns}) — Risk %{risk_score:.1f}."
            else:
                warning_message = f"Uyarı: Olası SQLi yapısı algılandı — Risk %{risk_score:.1f}."
        elif risk_flag:
            warning_message = f"Dikkat: Şüpheli sözdizimi gözlendi ({matched_patterns[0] if matched_patterns else 'sınırda skor'})."
        else:
            warning_message = "Anlık kontrol: Şüpheli SQLi kalıbı tespit edilmedi."

        return {
            "query": query,
            "is_sqli": is_sqli,
            "label": "SQLi" if is_sqli else "Güvenli",
            "ml_label": ml_label,
            "decision_source": decision_source,
            "confidence": confidence,
            "sqli_probability": sqli_prob,
            "risk_score": risk_score,
            "danger_level": danger_level,
            "risk_flag": risk_flag,
            "warning_message": warning_message,
            "matched_patterns": matched_patterns,
            "processing_time_ms": elapsed_ms,
        }

    def get_metrics(self) -> dict[str, Any]:
        if self.metrics is None:
            if not self.metrics_path.exists():
                raise FileNotFoundError(f"Metrik dosyası bulunamadı: {self.metrics_path}")
            with self.metrics_path.open("r", encoding="utf-8") as f:
                self.metrics = json.load(f)
        return self.metrics
