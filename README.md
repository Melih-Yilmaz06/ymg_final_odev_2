# Makine Öğrenmesiyle SQL Injection Tespiti (SQLi Shield)

SQL sorgularındaki ve kullanıcı girdilerindeki **SQL Injection (SQLi)** saldırılarını makine öğrenmesi ile gerçek zamanlı tespit eden uçtan uca web uygulaması ve analiz projesi.

---

## Mimari Özeti

Proje dört ana katmandan oluşur:

1. **Veri Analizi (`notebooks/01_veri_analizi.ipynb`)**
   - Sınıf dağılımı, sorgu uzunlukları, sık geçen SQL anahtar kelimeleri/operatörleri ve veri kalitesi anomalileri (boşluk kayıtları, çelişkili etiketler, normalize tekrarlar, Excel bozulmaları) incelendi.
   - Raporlama için 300 DPI çözünürlükte 4 grafik (`notebooks/figures/01–04`) üretildi.

2. **Model Geliştirme (`notebooks/02_model_gelistirme.ipynb`)**
   - Veri sızıntısını önlemek için train/test bölmesinden önce veri temizliği yapıldı (`30.919 → 30.833` kayıt) ve `%80 / %20` katmanlı (`stratify=y`) bölme uygulandı.
   - `FeatureUnion` ile **Karakter n-gram TF-IDF (`char_wb`, 2–5)** ve **Kelime n-gram TF-IDF (`word`, 1–2)** birleştirildi.
   - 4 algoritma eğitim seti üzerinde **5-katlı katmanlı çapraz doğrulama (`StratifiedKFold`, n_splits=5)** ile karşılaştırıldı: `RandomForestClassifier`, `LinearSVC (Calibrated)`, `LogisticRegression`, `MultinomialNB`.
   - 5-katlı CV F1 skorunda birinci olan (**%99.63 ± 0.07**) ve dokunulmamış `%20` test setinde bu başarıyı doğrulayan **`RandomForestClassifier`** (%99.85 Accuracy, %100.00 Precision, %99.60 Recall, %99.80 F1-Score, 0.99966 ROC-AUC, `FP=0`, `FN=9`) tek bir scikit-learn `Pipeline` olarak `backend/models/best_sqli_model.joblib` dosyasına, tüm CV ve test metrikleri ise `backend/models/metrics.json` dosyasına kaydedildi.

3. **Arka Uç Servis (`backend/`)**
   - **FastAPI** tabanlı REST API; başlangıçta ML modelini ve `metrics.json` dosyasını belleğe yükler.
   - Gerçek zamanlı ön değerlendirme, detaylı tam analiz (ML tahmini + kritik SQLi kalıpları için yüksek kesinlikli hibrit savunma katmanı, konum/açıklamalı şüpheli unsur çıkarımı ve 5 kademeli tehlike seviyesi), **SQLite** (`backend/history.db`) geçmiş yönetimi ve model performans verisi sunar.

4. **Web Arayüzü (`frontend/`)**
   - **React + TypeScript + Vite** ile geliştirilmiş koyu siber güvenlik paneli (`recharts`, `lucide-react`).
   - 4 ekran: **Girdi Analiz** (300 ms debounce canlı ön değerlendirme + görsel risk uyarısı), **Analiz Sonuç** (sorgu üzerinde şüpheli bölge vurgulaması), **Model Performans Paneli** (etkileşimli grafikler ve karşılaştırma tablosu) ve **Analiz Geçmişi** (arama, filtreleme, detay görüntüleme ve onaylı temizleme).

---

## Klasör Yapısı

```text
.
├── data/
│   └── Modified_SQL_Dataset.csv        # Kaggle SQL Injection veri seti
├── notebooks/
│   ├── 01_veri_analizi.ipynb           # Keşifçi veri analizi (EDA)
│   ├── 02_model_gelistirme.ipynb       # Veri temizleme, model eğitimi ve karşılaştırma
│   └── figures/                        # 300 DPI PNG analiz ve model grafikleri
├── backend/
│   ├── __init__.py
│   ├── main.py                         # FastAPI uygulaması ve CORS ayarları
│   ├── analyzer.py                     # ML tahmin ve şüpheli unsur çıkarımı
│   ├── database.py                     # SQLite analiz geçmişi yönetimi
│   ├── schemas.py                      # Pydantic v2 istek/yanıt şemaları
│   └── models/
│       ├── best_sqli_model.joblib      # Eğitilmiş en iyi Pipeline
│       └── metrics.json                # 4 modelin performans metrikleri
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx
│       ├── api.ts
│       ├── types.ts
│       ├── index.css
│       └── components/
│           ├── InputAnalyzeView.tsx    # Ekran 4.1 — Girdi Analiz
│           ├── AnalysisResultView.tsx  # Ekran 4.2 — Analiz Sonuç
│           ├── ModelPerformanceView.tsx# Ekran 4.3 — Model Performans
│           └── HistoryView.tsx         # Ekran 4.4 — Analiz Geçmişi
├── requirements.txt
├── .gitignore
└── README.md
```

---

## Veri Seti

- **Kaynak:** Kaggle — SQL Injection Dataset (`Modified_SQL_Dataset.csv`)
- **Ham Boyut:** `30.919` satır, `2` sütun (`Query`, `Label` — `0`: Normal, `1`: SQLi)
- **Temizleme Sonrası:** `30.833` satır (`19.521` Normal / `11.312` SQLi)

---

## Yerel Kurulum ve Çalıştırma

### Ön Gereksinimler
- Python 3.10+
- Node.js 18+ ve npm

### 1. Python Sanal Ortamı ve Bağımlılıklar
Proje kök dizininde:

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**Windows (PowerShell):**
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```
*(CMD kullanıyorsanız aktivasyon komutu: `.venv\Scripts\activate.bat`)*

### 2. Arka Uç Servisi Başlatma (FastAPI)
Proje kök dizininden:

**macOS / Linux:**
```bash
.venv/bin/uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```

**Windows (PowerShell / CMD):**
```powershell
.venv\Scripts\uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```
- API adresi: `http://127.0.0.1:8000`
- Etkileşimli Swagger dokümantasyonu: `http://127.0.0.1:8000/docs`

### 3. Ön Yüz Arayüzünü Başlatma (React + Vite)
Yeni bir terminalde (macOS / Linux / Windows):
```bash
cd frontend
npm install
npm run dev
```
- Web arayüzü: `http://127.0.0.1:5173`
- Farklı bir API adresi kullanmak için `frontend/.env.example` dosyasını `frontend/.env` olarak kopyalayıp `VITE_API_URL` değerini güncelleyebilirsiniz.

---

## API Uç Noktaları

| Metod | Uç Nokta | Açıklama |
|---|---|---|
| `GET` | `/api/health` | Servis, model ve veritabanı sağlık durumunu döndürür. |
| `POST` | `/api/quick-check` | Yazarken anlık hızlı SQLi ön değerlendirmesi yapar (veritabanına kaydetmez). |
| `POST` | `/api/analyze` | Tam ML analizi + şüpheli unsur çıkarımı yapar ve sonucu SQLite geçmişine kaydeder. |
| `GET` | `/api/history` | Analiz geçmişini en yeniden eskiye listeler (`search`, `filter=all\|sqli\|safe` destekler). |
| `DELETE` | `/api/history` | Veritabanındaki tüm analiz geçmişini temizler ve silinen kayıt sayısını döndürür. |
| `GET` | `/api/models` | Karşılaştırılan 4 modelin metriklerini, karmaşıklık matrislerini ve en iyi model gerekçesini döndürür. |
