"""Decision-support engine: demand forecast + six-criterion MCDM ranking.

The same logic as the analysis notebook of the paper, packaged as functions so that the web
application can (i) serve a precomputed snapshot of the UCI Online Retail II study and
(ii) run the whole chain on a transaction file uploaded by the user.
"""
from __future__ import annotations

import hashlib
import io
from dataclasses import dataclass, field

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.ensemble import RandomForestRegressor

SEED = 42
H = 4                      # forecast horizon (weeks)
MARGIN_RANGE = (0.20, 0.55)  # SIMULATED gross margin range
LIFT_RANGE = (0.05, 0.40)    # SIMULATED campaign response range

CRIT_KEYS = ["forecast_revenue", "margin", "continuity", "return_rate", "trend", "campaign"]
CRIT_NAMES = ["Forecast revenue (log1p)", "Gross margin (sim.)", "Sales continuity",
              "Return rate", "Demand trend", "Campaign response (sim.)"]
BENEFIT = np.array([1, 1, 1, 0, 1, 1], bool)

# AHP pairwise comparison matrix (Saaty scale), same order as CRIT_KEYS. Built by the authors.
AHP_MATRIX = np.array([
    [1,   2,   3,   4,   4,   3],
    [1/2, 1,   2,   3,   3,   2],
    [1/3, 1/2, 1,   2,   2,   1],
    [1/4, 1/3, 1/2, 1,   1,   1/2],
    [1/4, 1/3, 1/2, 1,   1,   1/2],
    [1/3, 1/2, 1,   2,   2,   1],
])

FEATS = ["lag1", "sum4", "sum8", "sum13", "sum26", "sum52", "std13", "active13", "active26",
         "ly_window", "has_ly", "price", "logprice", "age", "woy_sin", "woy_cos", "month"]


# --------------------------------------------------------------------------- MCDM
def ahp_weights(A=AHP_MATRIX):
    vals, vecs = np.linalg.eig(A)
    i = np.argmax(vals.real)
    w = np.abs(vecs[:, i].real)
    w = w / w.sum()
    n = len(A)
    ci = (vals.real[i] - n) / (n - 1)
    ri = {3: 0.58, 4: 0.90, 5: 1.12, 6: 1.24, 7: 1.32, 8: 1.41}[n]
    return w, ci / ri


W_AHP, AHP_CR = ahp_weights()


def entropy_weights(X, benefit=BENEFIT):
    m = X.shape[0]
    lo, hi = X.min(0), X.max(0)
    Z = np.where(benefit, (X - lo) / (hi - lo + 1e-12), (hi - X) / (hi - lo + 1e-12)) + 1e-9
    p = Z / Z.sum(0)
    e = -(p * np.log(p)).sum(0) / np.log(m)
    d = 1 - e
    return d / d.sum()


def scenario_weights(X):
    we = entropy_weights(X)
    wk = (W_AHP + we) / 2
    return {"equal": np.full(6, 1 / 6), "entropy": we, "ahp": W_AHP, "hybrid": wk / wk.sum()}


def lambda_weights(lam):
    """Forecast-revenue weight = lam; the remaining weight is shared among the other criteria in AHP proportions."""
    w = np.zeros(6)
    w[0] = lam
    w[1:] = W_AHP[1:] / W_AHP[1:].sum() * (1 - lam)
    return w


def topsis(X, w, benefit=BENEFIT):
    norm = np.sqrt((X ** 2).sum(0))
    norm[norm == 0] = 1
    V = X / norm * w
    best = np.where(benefit, V.max(0), V.min(0))
    worst = np.where(benefit, V.min(0), V.max(0))
    dp, dm = np.sqrt(((V - best) ** 2).sum(1)), np.sqrt(((V - worst) ** 2).sum(1))
    return dm / (dp + dm + 1e-12)


def dir_scale(X, benefit=BENEFIT):
    lo, hi = X.min(0), X.max(0)
    return np.where(benefit, (X - lo) / (hi - lo + 1e-12), (hi - X) / (hi - lo + 1e-12))


def saw(X, w, benefit=BENEFIT):
    return dir_scale(X, benefit) @ w


def vikor(X, w, benefit=BENEFIT, v=0.5):
    D = 1 - dir_scale(X, benefit)
    S, R = (D * w).sum(1), (D * w).max(1)
    q = v * (S - S.min()) / (S.max() - S.min() + 1e-12) + (1 - v) * (R - R.min()) / (R.max() - R.min() + 1e-12)
    return 1 - q  # higher is better (1 - Q)


def score(method, X, w):
    return {"topsis": topsis, "saw": saw, "vikor": vikor}[method](X, w)


def contributions(X, w):
    """Direction-corrected 0-1 scaled criterion value times weight (per product, per criterion)."""
    return dir_scale(X) * w


# --------------------------------------------------------------------------- simulated criteria
def uhash(code, salt):
    h = hashlib.md5(f"{SEED}-{salt}-{code}".encode()).hexdigest()[:8]
    return int(h, 16) / 16 ** 8


def simulated_criteria(codes):
    margin = np.array([MARGIN_RANGE[0] + uhash(c, "margin") * (MARGIN_RANGE[1] - MARGIN_RANGE[0]) for c in codes])
    lift = np.array([LIFT_RANGE[0] + uhash(c, "lift") * (LIFT_RANGE[1] - LIFT_RANGE[0]) for c in codes])
    return margin, lift


# --------------------------------------------------------------------------- data
ALIASES = {
    "invoice": ["invoice", "invoiceno", "invoice_no", "order", "orderid", "order_id", "fatura", "faturano"],
    "stock": ["stockcode", "stock_code", "stock", "sku", "productcode", "product_code", "product", "urunkodu", "urun_kodu"],
    "desc": ["description", "desc", "productname", "product_name", "name", "aciklama", "urunadi"],
    "qty": ["quantity", "qty", "units", "adet", "miktar"],
    "date": ["invoicedate", "invoice_date", "date", "orderdate", "order_date", "tarih"],
    "price": ["price", "unitprice", "unit_price", "birimfiyat", "fiyat"],
}


def normalize_transactions(raw: pd.DataFrame):
    """Map the columns of a user file to the general schema. Returns (df, mapping)."""
    lowered = {str(c).strip().lower().replace(" ", "").replace("-", "_"): c for c in raw.columns}
    mapping, missing = {}, []
    for key, names in ALIASES.items():
        hit = next((lowered[n.replace(" ", "")] for n in names if n.replace(" ", "") in lowered), None)
        if hit is None:
            if key in ("desc", "invoice"):
                continue  # optional
            missing.append(key)
        else:
            mapping[key] = hit
    if missing:
        raise ValueError("Missing required columns: " + ", ".join(missing) +
                         ". Needed: product code, quantity, date, unit price (invoice number and description are optional).")
    df = pd.DataFrame({k: raw[v] for k, v in mapping.items()})
    if "desc" not in df:
        df["desc"] = ""
    if "invoice" not in df:
        df["invoice"] = np.where(pd.to_numeric(df["qty"], errors="coerce") < 0, "C", "S") + pd.Series(range(len(df))).astype(str)
    df["qty"] = pd.to_numeric(df["qty"], errors="coerce")
    df["price"] = pd.to_numeric(df["price"], errors="coerce")
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    df = df.dropna(subset=["stock", "date", "qty", "price"]).copy()
    df["invoice"] = df["invoice"].astype(str)
    df["stock"] = df["stock"].astype(str).str.upper().str.strip()
    return df, {k: str(v) for k, v in mapping.items()}


@dataclass
class Panel:
    codes: list
    weeks: pd.DatetimeIndex
    Q: np.ndarray            # weeks x products, units
    R: np.ndarray            # weeks x products, revenue
    P: np.ndarray            # weekly unit price (forward filled)
    first_idx: np.ndarray
    desc: dict
    returns: pd.DataFrame
    meta: dict = field(default_factory=dict)


def build_panel(df: pd.DataFrame, strict_codes=True, max_products=400, min_active_weeks=30):
    n_raw = len(df)
    if strict_codes:
        # UCI-style product codes: 5 digits + up to 2 letters (drops POST, M, DOT, BANK CHARGES, ...)
        keep = df["stock"].str.match(r"^\d{5}[A-Z]{0,2}$")
        if keep.mean() < 0.5:  # user file with free-form SKUs: keep everything
            keep = pd.Series(True, index=df.index)
        df = df[keep]
    is_cancel = df["invoice"].str.upper().str.startswith("C")
    sales = df[(~is_cancel) & (df["qty"] > 0) & (df["price"] > 0)].copy()
    # returns: credit notes ("C" invoices) or negative quantities with a real price (zero-price negatives are stock adjustments)
    returns = df[(df["qty"] < 0) & (is_cancel | (df["price"] > 0))].copy()
    sales["revenue"] = sales["qty"] * sales["price"]
    sales["week"] = sales["date"].dt.to_period("W-SUN").dt.start_time
    desc = sales.groupby("stock")["desc"].agg(lambda s: s.mode().iloc[0] if len(s.mode()) else "").to_dict()

    weeks_all = pd.date_range(sales["week"].min(), sales["week"].max(), freq="7D")
    Qdf = sales.pivot_table(index="week", columns="stock", values="qty", aggfunc="sum").reindex(weeks_all).fillna(0)
    Rdf = sales.pivot_table(index="week", columns="stock", values="revenue", aggfunc="sum").reindex(weeks_all).fillna(0)
    Qdf, Rdf = Qdf.iloc[1:-1], Rdf.iloc[1:-1]  # drop partial first and last weeks
    if len(Qdf) < 40:
        raise ValueError(f"Only {len(Qdf)} full weeks of history; at least 40 weeks are needed.")
    active = (Qdf > 0).sum()
    eligible = active[active >= min(min_active_weeks, max(10, len(Qdf) // 3))].index
    if len(eligible) < 30:
        raise ValueError(f"Only {len(eligible)} products have enough sales weeks; at least 30 are needed.")
    top = Rdf[eligible].sum().sort_values(ascending=False).head(max_products).index
    Qdf, Rdf = Qdf[top], Rdf[top]
    codes = list(Qdf.columns)
    Q, R = Qdf.values.astype(float), Rdf.values.astype(float)
    P = pd.DataFrame(np.where(Q > 0, R / np.maximum(Q, 1e-9), np.nan)).ffill().bfill().values
    first_idx = np.array([np.argmax(Q[:, j] > 0) for j in range(Q.shape[1])])
    meta = dict(raw_rows=int(n_raw), sales_rows=int(len(sales)), return_rows=int(len(returns)),
                products_total=int(sales["stock"].nunique()), products_used=len(codes), weeks=int(len(Qdf)),
                first_week=str(Qdf.index[0].date()), last_week=str(Qdf.index[-1].date()),
                revenue_share=float(R.sum() / sales["revenue"].sum()))
    return Panel(codes, Qdf.index, Q, R, P, first_idx, desc, returns, meta)


# --------------------------------------------------------------------------- forecasting
def features(pn: Panel, t: int, with_target=True):
    Q, m = pn.Q, pn.Q.shape[1]
    S = lambda w: Q[max(0, t - w + 1): t + 1].sum(0)
    f = {"lag1": Q[t]}
    for w in (4, 8, 13, 26, 52):
        f[f"sum{w}"] = S(w)
    l13, l26 = Q[max(0, t - 12): t + 1], Q[max(0, t - 25): t + 1]
    f["std13"], f["active13"], f["active26"] = l13.std(0), (l13 > 0).mean(0), (l26 > 0).mean(0)
    s = t + 1 - 52
    f["ly_window"] = Q[s: s + H].sum(0) if s >= 0 else np.zeros(m)
    f["has_ly"] = np.full(m, float(s >= 0))
    f["price"], f["logprice"] = pn.P[t], np.log1p(pn.P[t])
    f["age"] = np.maximum(t - pn.first_idx, 0).astype(float)
    wk = pn.weeks[t] + pd.Timedelta(days=7)
    woy = int(wk.isocalendar().week)
    f["woy_sin"], f["woy_cos"] = np.full(m, np.sin(2 * np.pi * woy / 52)), np.full(m, np.cos(2 * np.pi * woy / 52))
    f["month"] = np.full(m, float(wk.month))
    d = pd.DataFrame(f)
    d["naive"] = S(H)
    d["ma13"] = S(13) / 13 * H
    d["snaive"] = np.where(f["has_ly"] > 0, f["ly_window"], d["naive"])
    d["y"] = Q[t + 1: t + H + 1].sum(0) if with_target else np.nan
    d["origin"], d["stock"] = t, pn.codes
    return d


def train_forecaster(pn: Panel, last_train_origin: int, n_estimators=300, n_jobs=-1):
    """Train one global Random Forest on all products; origins 13 .. last_train_origin (inclusive)."""
    train = pd.concat([features(pn, t) for t in range(13, last_train_origin + 1)], ignore_index=True)
    rf = RandomForestRegressor(n_estimators=n_estimators, min_samples_leaf=3, max_features=0.5,
                               n_jobs=n_jobs, random_state=SEED)
    rf.fit(train[FEATS], np.log1p(train["y"]))
    return rf


def predict_units(rf, frame):  # rf.predict may be a fitted forest or a replay object
    return np.clip(np.expm1(rf.predict(frame[FEATS])), 0, None)


# --------------------------------------------------------------------------- decision context
def decision_context(pn: Panel, rf, t0: int, frame=None, with_actuals=True):
    """Criteria matrix at decision week index t0 (information up to and including week t0)."""
    codes = pn.codes
    Q, R = pn.Q, pn.R
    frame = features(pn, t0, with_target=with_actuals) if frame is None else frame
    forecast = predict_units(rf, frame)
    ru, rr = Q[t0 - 7: t0 + 1].sum(0), R[t0 - 7: t0 + 1].sum(0)
    price_recent = np.where(ru > 0, rr / np.maximum(ru, 1e-9), pn.P[t0])
    cutoff = pn.weeks[t0] + pd.Timedelta(days=7)
    ret = pn.returns[(pn.returns["date"] >= pn.weeks[0]) & (pn.returns["date"] < cutoff)].groupby("stock")["qty"].sum().mul(-1)
    ret_rate = np.clip(ret.reindex(codes).fillna(0).values / np.maximum(Q[: t0 + 1].sum(0), 1), 0, 1)
    margin, lift = simulated_criteria(codes)
    trend = np.log((Q[t0 - 7: t0 + 1].sum(0) + 1) / (Q[t0 - 15: t0 - 7].sum(0) + 1))
    continuity = (Q[t0 - 25: t0 + 1] > 0).mean(0)
    f_rev = forecast * price_recent
    c = dict(t0=t0, week=pn.weeks[t0], forecast=forecast, f_rev=f_rev, price_recent=price_recent,
             hist_rev=R[: t0 + 1].sum(0), rev13=R[max(0, t0 - 12): t0 + 1].sum(0), ret_rate=ret_rate,
             trend=trend, continuity=continuity, margin=margin, lift=lift,
             naive=frame["naive"].values, ma13=frame["ma13"].values)
    if with_actuals and t0 + H < len(pn.weeks):
        c["actual_units"] = Q[t0 + 1: t0 + H + 1].sum(0)
        c["actual_rev"] = R[t0 + 1: t0 + H + 1].sum(0)
    c["X"] = np.column_stack([np.log1p(f_rev), margin, continuity, ret_rate, trend, lift])
    return c


def evaluate(idx, c, top_n):
    """Realized outcome of a selection against the best possible selection (oracle)."""
    oracle = np.argsort(-c["actual_rev"])[:top_n]
    ar = c["actual_rev"][idx]
    return dict(capture=float(ar.sum() / c["actual_rev"][oracle].sum() * 100),
                hit=float(len(set(idx) & set(oracle)) / top_n * 100),
                ret=float(c["ret_rate"][idx].mean() * 100))
