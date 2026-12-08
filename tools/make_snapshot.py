"""Re-runs the paper's study with dss_engine and writes the demo snapshot (data/snapshot.json)."""
import json, os, sys, time
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import dss_engine as E

t_start = time.time()
raw = pd.read_csv(sys.argv[1] if len(sys.argv) > 1 else "online_retail_II.csv", dtype={"StockCode": str, "Invoice": str})
raw = raw.rename(columns={"Customer ID": "customer"})
df, mapping = E.normalize_transactions(raw)
pn = E.build_panel(df)
print(pn.meta)
n = len(pn.weeks)
t_last = n - 1 - E.H
t_first_test = t_last - 23
dec = sorted(t_last - 3 * k for k in range(8))

rf = E.train_forecaster(pn, t_first_test - E.H)
test = pd.concat([E.features(pn, t) for t in range(t_first_test, t_last + 1)], ignore_index=True)
p_local = E.predict_units(rf, test)
paper = pd.read_csv(os.path.join(os.path.dirname(os.path.abspath(__file__)), "paper_run_forecasts.csv"), dtype={"stock": str}, encoding="utf-8-sig")
key = test[["origin", "stock"]].merge(paper[["origin", "stock", "Random Forest"]], on=["origin", "stock"], how="left")
assert key["Random Forest"].notna().all() and len(key) == len(test)
p = key["Random Forest"].values  # forecasts of the study run reported in the paper
print("local re-run vs paper RF forecast: mean abs diff %.2f units" % np.abs(p - p_local).mean())
y = test["y"].values
mae = lambda a: np.abs(a - y).mean()
print("MAE RF %.2f naive %.2f ma13 %.2f  gain vs naive %.2f%% vs ma13 %.2f%%" % (
    mae(p), mae(test["naive"].values), mae(test["ma13"].values),
    (1 - mae(p) / mae(test["naive"].values)) * 100, (1 - mae(p) / mae(test["ma13"].values)) * 100))

class _Fixed:  # replays the paper-run forecasts through decision_context
    def __init__(self, v): self.v = v
    def predict(self, X): return np.log1p(self.v)
ctxs = {}
for t in dec:
    m = (test["origin"] == t).values
    ctxs[t] = E.decision_context(pn, _Fixed(p[m]), t, frame=test[m].reset_index(drop=True))
caps = {k: [] for k in ("rev13", "f_rev", "topsis_ahp")}
for t in dec:
    c = ctxs[t]
    oracle = np.argsort(-c["actual_rev"])[:40]
    caps["rev13"].append(E.evaluate(np.argsort(-c["rev13"])[:40], c, 40)["capture"])
    caps["f_rev"].append(E.evaluate(np.argsort(-c["f_rev"])[:40], c, 40)["capture"])
    caps["topsis_ahp"].append(E.evaluate(np.argsort(-E.topsis(c["X"], E.W_AHP))[:40], c, 40)["capture"])
print({k: round(float(np.mean(v)), 2) for k, v in caps.items()})
print("AHP weights", E.W_AHP.round(4), "CR", round(E.AHP_CR, 4))

# latest origin: model trained on every origin with a known 4-week outcome, forecast for the next 4 weeks
rf_all = E.train_forecaster(pn, n - 1 - E.H)
c_now = E.decision_context(pn, rf_all, n - 1, with_actuals=False)
print("latest week", pn.weeks[n - 1].date(), "time", round(time.time() - t_start, 1))

def pack(c, label, realized):
    d = dict(label=label, week=str(c["week"].date()), realized=realized,
             X=np.round(c["X"], 5).tolist(), forecast=np.round(c["forecast"], 2).tolist(),
             f_rev=np.round(c["f_rev"], 2).tolist(), rev13=np.round(c["rev13"], 2).tolist(),
             hist_rev=np.round(c["hist_rev"], 2).tolist(), price=np.round(c["price_recent"], 3).tolist(),
             ret_rate=np.round(c["ret_rate"], 5).tolist())
    if realized:
        d["actual_rev"] = np.round(c["actual_rev"], 2).tolist()
        d["actual_units"] = c["actual_units"].tolist()
    return d

snap = dict(
    meta=dict(pn.meta, h=E.H, top_n=40, seed=E.SEED, weeks_list=[str(w.date()) for w in pn.weeks]),
    criteria=dict(keys=E.CRIT_KEYS, names=E.CRIT_NAMES, benefit=E.BENEFIT.astype(int).tolist(),
                  w_ahp=np.round(E.W_AHP, 5).tolist(), ahp_cr=round(float(E.AHP_CR), 4), ahp_matrix=E.AHP_MATRIX.tolist()),
    products=[dict(code=c, name=pn.desc.get(c, "")) for c in pn.codes],
    demand=np.round(pn.Q, 0).astype(int).T.tolist(),
    price_series=np.round(pn.P, 3).T.tolist(),
    points=[pack(ctxs[t], f"{pn.weeks[t].date()}", True) for t in dec] + [pack(c_now, f"{pn.weeks[n-1].date()} (latest)", False)],
)
os.makedirs("data", exist_ok=True)
with open("data/snapshot.json", "w") as fh:
    json.dump(snap, fh, separators=(",", ":"))
print("snapshot MB", os.path.getsize("data/snapshot.json") / 1e6)
