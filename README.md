# E-commerce Product Portfolio Decision Support System

Live web application that accompanies the paper *"A Decision Support System Based on Machine Learning and Multi-Criteria Decision Making: An E-Commerce Product Portfolio Application"* (M. Çakıroğlu, C. Aktürk).

* Demand forecasting: global Random Forest (4-week horizon), benchmarked against naive, 13-week moving average and seasonal naive.
* Six criteria per product: forecast revenue, gross margin (simulated), sales continuity, return rate, demand trend, campaign response (simulated).
* Ranking: TOPSIS, SAW, VIKOR with equal / entropy / AHP / hybrid / revenue-priority (λ) / custom weights.
* Interface (Flask + vanilla JS, English/Turkish): Decision, Evidence (all result tables of the paper), Your data (upload a CSV/XLSX and run the same pipeline), About & code.
* Data: UCI Online Retail II (CC BY 4.0). Fixed seed 42.

## Run locally

```bash
pip install -r requirements.txt
python app.py            # http://localhost:8000
```

## Deploy on Render (free plan)

1. Push this folder to a GitHub repository (the `render.yaml` must be in the repository root).
2. Render → *New* → *Blueprint* (or *Web Service*) → select the repository.
   Build command `pip install -r requirements.txt`, start command `gunicorn app:app --workers 1 --threads 4 --timeout 300 --bind 0.0.0.0:$PORT`.
3. After the first build the app is available at `https://<service-name>.onrender.com`. The free plan sleeps after inactivity; the first request may take about a minute.

Keep `--workers 1`: upload jobs are kept in memory of the single worker process.

## Files

| File | Purpose |
|---|---|
| `app.py` | Flask API (`/api/rank`, `/api/sweep`, `/api/product`, `/api/upload`, `/api/job`) and static front-end |
| `dss_engine.py` | Data mapping, weekly panel, Random Forest forecasting, criteria, AHP/entropy weights, TOPSIS/SAW/VIKOR |
| `jobs.py` | Upload mode: background job that runs the whole pipeline on a user file |
| `data/snapshot.json` | Precomputed demo dataset (UCI Online Retail II, forecasts of the study run reported in the paper) |
| `data/evidence.json` | Result tables of the paper shown on the Evidence tab |
| `tools/make_snapshot.py` | Rebuilds the snapshot from the raw data (`python tools/make_snapshot.py online_retail_II.csv`); prints the checks reported in the paper (RF MAE gain 14.17 %, Top-40 revenue capture 83.31 %, TOPSIS-AHP 53.52 %) |
| `tools/xlsx_to_csv.py` | Converts the UCI workbook to CSV |
| `data/sample_transactions.csv` | Small file to try the upload mode |

## Notes and limitations

* Gross margin and campaign response are **simulated** (deterministic hash of the product code, ranges 20–55 % and 5–40 %); the public data contain no cost or campaign information. They are marked *SIM.* in the interface.
* Demo numbers are the forecasts of the study run in the paper; the upload mode trains its own forest (150 trees), so figures can differ slightly.
* Free server limits: 400,000 rows / 30 MB per upload; files are processed in memory and not stored.
* AI use: classical ML and MCDM methods only. Generative AI (Claude, Anthropic) assisted with coding and writing; the authors reviewed and tested the code.
