"""Upload mode: file -> general schema -> weekly panel -> Random Forest forecast -> criteria matrix (background thread)."""
from __future__ import annotations

import io
import threading
import time
import traceback
import uuid

import numpy as np
import pandas as pd

import dss_engine as E

JOBS: dict[str, dict] = {}
LOCK = threading.Lock()
MAX_JOBS = 8
MAX_ROWS = 400_000


def _pack(c, label, realized):
    d = dict(label=label, week=str(c["week"].date()), realized=realized,
             X=np.round(c["X"], 5).tolist(), forecast=np.round(c["forecast"], 2).tolist(),
             f_rev=np.round(c["f_rev"], 2).tolist(), rev13=np.round(c["rev13"], 2).tolist(),
             hist_rev=np.round(c["hist_rev"], 2).tolist(), price=np.round(c["price_recent"], 3).tolist(),
             ret_rate=np.round(c["ret_rate"], 5).tolist())
    if realized:
        d["actual_rev"] = np.round(c["actual_rev"], 2).tolist()
        d["actual_units"] = c["actual_units"].tolist()
    return d


def make_dataset(pn: E.Panel, mapping: dict, progress=lambda p, m: None):
    n, H = len(pn.weeks), E.H
    progress(0.35, "Training the Random Forest for the back-test decision point")
    t_b = n - 1 - H
    rf_b = E.train_forecaster(pn, t_b - H, n_estimators=150)
    c_b = E.decision_context(pn, rf_b, t_b, with_actuals=True)
    progress(0.65, "Training the Random Forest on all history for the latest decision point")
    rf_a = E.train_forecaster(pn, n - 1 - H, n_estimators=150)
    c_a = E.decision_context(pn, rf_a, n - 1, with_actuals=False)
    progress(0.9, "Packing results")
    # forecast quality at the back-test origin (single origin, all products)
    fr = E.features(pn, t_b)
    mae = lambda p: float(np.abs(p - fr["y"].values).mean())
    q = dict(mae_rf=mae(c_b["forecast"]), mae_naive=mae(fr["naive"].values), mae_ma13=mae(fr["ma13"].values))
    meta = dict(pn.meta, h=H, top_n=min(40, max(5, len(pn.codes) // 10)), seed=E.SEED, weeks_list=[str(w.date()) for w in pn.weeks],
                mapping=mapping, quality=q)
    return dict(meta=meta,
                criteria=dict(keys=E.CRIT_KEYS, names=E.CRIT_NAMES, benefit=E.BENEFIT.astype(int).tolist(),
                              w_ahp=np.round(E.W_AHP, 5).tolist(), ahp_cr=round(float(E.AHP_CR), 4), ahp_matrix=E.AHP_MATRIX.tolist()),
                products=[dict(code=c, name=pn.desc.get(c, "")) for c in pn.codes],
                demand=np.round(pn.Q, 0).astype(int).T.tolist(), price_series=np.round(pn.P, 3).T.tolist(),
                points=[_pack(c_b, f"{pn.weeks[t_b].date()} (back-test)", True), _pack(c_a, f"{pn.weeks[n-1].date()} (latest)", False)])


def read_upload(name: str, blob: bytes) -> pd.DataFrame:
    low = name.lower()
    if low.endswith((".xlsx", ".xlsm")):
        sheets = pd.read_excel(io.BytesIO(blob), sheet_name=None, engine="openpyxl")
        return pd.concat(sheets.values(), ignore_index=True)
    if low.endswith((".csv", ".txt")):
        for enc in ("utf-8-sig", "latin-1"):
            try:
                return pd.read_csv(io.BytesIO(blob), sep=None, engine="python", encoding=enc, dtype=str)
            except UnicodeDecodeError:
                continue
    raise ValueError("Unsupported file type. Upload a .csv or .xlsx file.")


def _run(job_id: str, name: str, blob: bytes):
    job = JOBS[job_id]
    def progress(p, m):
        job.update(progress=p, message=m)
    try:
        progress(0.05, "Reading the file")
        raw = read_upload(name, blob)
        if len(raw) > MAX_ROWS:
            raise ValueError(f"The file has {len(raw):,} rows; the free demo server accepts at most {MAX_ROWS:,}. Use a subset (for example the last 18 months).")
        progress(0.12, "Mapping columns to the general schema")
        df, mapping = E.normalize_transactions(raw)
        progress(0.2, "Building the weekly product panel")
        pn = E.build_panel(df)
        ds = make_dataset(pn, mapping, progress)
        job.update(status="done", progress=1.0, message="Done", dataset=ds)
    except Exception as e:  # shown to the user
        traceback.print_exc()
        job.update(status="error", message=str(e) if isinstance(e, ValueError) else f"Unexpected error: {type(e).__name__}: {e}")
    finally:
        job["finished"] = time.time()


def start(name: str, blob: bytes) -> str:
    with LOCK:
        done = sorted((k for k, v in JOBS.items() if v["status"] != "running"), key=lambda k: JOBS[k]["created"])
        while len(JOBS) >= MAX_JOBS and done:
            JOBS.pop(done.pop(0))
        jid = uuid.uuid4().hex[:12]
        JOBS[jid] = dict(status="running", progress=0.0, message="Queued", created=time.time(), name=name)
    threading.Thread(target=_run, args=(jid, name, blob), daemon=True).start()
    return jid
