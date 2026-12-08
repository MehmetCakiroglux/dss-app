"""Decision support system for e-commerce product-portfolio selection: forecast + TOPSIS/SAW/VIKOR with AHP/entropy weights."""
import json
import os

import numpy as np
from flask import Flask, jsonify, request, send_from_directory
from scipy import stats

import dss_engine as E
import jobs

BASE = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, static_folder=os.path.join(BASE, "static"), static_url_path="/static")
app.config["MAX_CONTENT_LENGTH"] = 30 * 1024 * 1024
app.json.sort_keys = False

with open(os.path.join(BASE, "data", "snapshot.json")) as fh:
    DEMO = json.load(fh)
with open(os.path.join(BASE, "data", "evidence.json")) as fh:
    EVIDENCE = json.load(fh)

_CACHE = {}


def get_dataset(source):
    if source == "demo":
        return DEMO
    job = jobs.JOBS.get(source)
    if not job or job["status"] != "done":
        return None
    return job["dataset"]


def arrays(source, ds, pi):
    key = (source, pi)
    if key not in _CACHE:
        p = ds["points"][pi]
        _CACHE[key] = {k: np.array(v, float) for k, v in p.items() if isinstance(v, list)}
        if len(_CACHE) > 200:
            _CACHE.pop(next(iter(_CACHE)))
    return _CACHE[key]


def weights_for(scn, X, lam=None, custom=None):
    if scn == "lambda":
        return E.lambda_weights(float(lam))
    if scn == "custom":
        w = np.clip(np.array(custom, float), 0, None)
        return w / w.sum() if w.sum() > 0 else np.full(6, 1 / 6)
    return E.scenario_weights(X)[scn]


def realized(idx, a, n):
    oracle = np.argsort(-a["actual_rev"])[:n]
    return dict(capture=float(a["actual_rev"][idx].sum() / a["actual_rev"][oracle].sum() * 100),
                hit=float(len(set(idx) & set(oracle)) / n * 100), ret=float(a["ret_rate"][idx].mean() * 100))


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/healthz")
def health():
    return "ok"


@app.get("/api/dataset/<source>")
def dataset_info(source):
    ds = get_dataset(source)
    if ds is None:
        return jsonify(error="unknown or unfinished dataset"), 404
    return jsonify(meta={k: v for k, v in ds["meta"].items() if k != "weeks_list"}, criteria=ds["criteria"],
                   points=[dict(i=i, label=p["label"], week=p["week"], realized=p["realized"]) for i, p in enumerate(ds["points"])],
                   n_products=len(ds["products"]), weeks=[ds["meta"]["weeks_list"][0], ds["meta"]["weeks_list"][-1]])


@app.get("/api/evidence")
def evidence():
    return jsonify(EVIDENCE)


@app.post("/api/rank")
def rank():
    q = request.get_json(force=True)
    source = q.get("source", "demo")
    ds = get_dataset(source)
    if ds is None:
        return jsonify(error="unknown or unfinished dataset"), 404
    pi = int(q.get("point", 0))
    a = arrays(source, ds, pi)
    X = a["X"]
    n_prod = X.shape[0]
    top_n = int(min(max(q.get("top_n", ds["meta"]["top_n"]), 3), 100, n_prod))
    method = q.get("method", "topsis")
    scn = q.get("scenario", "ahp")
    if method not in ("topsis", "saw", "vikor") or scn not in ("equal", "entropy", "ahp", "hybrid", "lambda", "custom"):
        return jsonify(error="bad method or scenario"), 400
    w = weights_for(scn, X, q.get("lam", 0.5), q.get("weights", [1] * 6))
    sc = E.score(method, X, w)
    order = np.argsort(-sc)
    idx = order[:top_n]
    contrib = E.contributions(X, w)
    rev_order = np.argsort(-a["rev13"])
    rev_rank = np.empty(n_prod, int)
    rev_rank[rev_order] = np.arange(1, n_prod + 1)
    point = ds["points"][pi]
    has_real = point["realized"]
    oracle = set(np.argsort(-a["actual_rev"])[:top_n]) if has_real else set()
    rows = []
    for r, j in enumerate(idx, 1):
        row = dict(rank=r, i=int(j), code=ds["products"][j]["code"], name=ds["products"][j]["name"], score=float(sc[j]),
                   rev_rank=int(rev_rank[j]), forecast=float(a["forecast"][j]), f_rev=float(a["f_rev"][j]),
                   margin=float(X[j, 1]), continuity=float(X[j, 2]), ret=float(X[j, 3]), trend=float(X[j, 4]), lift=float(X[j, 5]),
                   contrib=[float(v) for v in contrib[j]])
        if has_real:
            row["actual_rev"] = float(a["actual_rev"][j])
            row["in_oracle"] = bool(j in oracle)
        rows.append(row)
    base_idx = rev_order[:top_n]
    out = dict(rows=rows, weights=[float(v) for v in w], top_n=top_n,
               overlap_revenue=float(len(set(idx) & set(base_idx)) / top_n * 100),
               spearman_revenue=float(stats.spearmanr(sc, a["rev13"])[0]),
               selection=realized(idx, a, top_n) if has_real else None,
               baselines=dict(revenue=realized(base_idx, a, top_n), forecast=realized(np.argsort(-a["f_rev"])[:top_n], a, top_n)) if has_real else None,
               totals=dict(f_rev_selected=float(a["f_rev"][idx].sum()), f_rev_all=float(a["f_rev"].sum())))
    return jsonify(out)


@app.post("/api/sweep")
def sweep():
    """Forecast-revenue weight (lambda) from 0 to 1; capture/return averaged over all realized decision points."""
    q = request.get_json(force=True)
    source = q.get("source", "demo")
    ds = get_dataset(source)
    if ds is None:
        return jsonify(error="unknown or unfinished dataset"), 404
    method = q.get("method", "topsis")
    top_n = int(q.get("top_n", ds["meta"]["top_n"]))
    pts = [i for i, p in enumerate(ds["points"]) if p["realized"]]
    cur = int(q.get("point", 0))
    res = []
    for lam in [round(0.1 * k, 1) for k in range(11)]:
        w = E.lambda_weights(lam)
        caps, rets, ovs = [], [], []
        for pi in pts:
            a = arrays(source, ds, pi)
            idx = np.argsort(-E.score(method, a["X"], w))[:top_n]
            r = realized(idx, a, top_n)
            caps.append(r["capture"]); rets.append(r["ret"])
        a = arrays(source, ds, cur)
        idx = np.argsort(-E.score(method, a["X"], w))[:top_n]
        ovs.append(len(set(idx) & set(np.argsort(-a["rev13"])[:top_n])) / top_n * 100)
        res.append(dict(lam=lam, capture=float(np.mean(caps)) if caps else None, ret=float(np.mean(rets)) if rets else None, overlap=float(np.mean(ovs))))
    return jsonify(dict(rows=res, n_points=len(pts)))


@app.get("/api/product/<source>/<int:i>")
def product(source, i):
    ds = get_dataset(source)
    if ds is None or i < 0 or i >= len(ds["products"]):
        return jsonify(error="not found"), 404
    pi = int(request.args.get("point", 0))
    a = arrays(source, ds, pi)
    t0 = ds["meta"]["weeks_list"].index(ds["points"][pi]["week"])
    return jsonify(code=ds["products"][i]["code"], name=ds["products"][i]["name"], weeks=ds["meta"]["weeks_list"],
                   demand=ds["demand"][i], t0=t0, h=ds["meta"]["h"], forecast=float(a["forecast"][i]),
                   actual=float(a["actual_units"][i]) if "actual_units" in a else None, price=float(a["price"][i]))


@app.post("/api/upload")
def upload():
    f = request.files.get("file")
    if not f or not f.filename:
        return jsonify(error="No file received."), 400
    blob = f.read()
    if len(blob) < 100:
        return jsonify(error="The file is empty."), 400
    return jsonify(job=jobs.start(f.filename, blob))


@app.get("/api/job/<jid>")
def job(jid):
    j = jobs.JOBS.get(jid)
    if not j:
        return jsonify(error="unknown job (the server may have restarted; upload again)"), 404
    return jsonify({k: v for k, v in j.items() if k not in ("dataset",)})


@app.get("/sample.csv")
def sample():
    return send_from_directory(os.path.join(BASE, "data"), "sample_transactions.csv", as_attachment=True)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 8000)), debug=False)
