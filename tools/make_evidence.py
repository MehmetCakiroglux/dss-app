"""Converts the result tables of the study run (CSV) into data/evidence.json with English labels."""
import json, sys
import pandas as pd
T = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/gercek4/tablolar/"
files = {"metrics": "tahmin_metrikleri", "backtest": "geriye_donuk_test_ozet", "weights": "kriter_agirliklari",
         "lambda": "zengin_lambda_taramasi", "walkforward": "zengin_ileri_yonlu_lambda_ozet", "oat": "as3_oat_duyarlilik",
         "mc": "as3_montecarlo_ozet", "methods": "zengin_cokkriterli_yontem_karsilastirma", "ablation": "zengin_kriter_cikarma"}
COL = {"Gercek_ciro_yakalama_yuzde": "Revenue capture (%)", "TopN_isabet_yuzde": "Top-N hit rate (%)",
       "Ort_iade_orani_yuzde": "Return rate (%)", "Gercek_brut_kar": "Realized gross profit (sim.)",
       "Sim_kampanya_artimli_kar": "Campaign profit (sim.)", "Yontem": "Method", "Model": "Model",
       "MAE_kazanc_vs_naif_yuzde": "MAE gain vs naive (%)", "Sapma_yuzde": "Bias (%)", "WAPE_yuzde": "WAPE (%)", "sMAPE_yuzde": "sMAPE (%)",
       "kriter": "Criterion", "Eşit": "Equal", "Entropi": "Entropy", "Karma (AHP+Entropi)": "Hybrid (AHP+Entropy)",
       "Ciro_yakalama_yuzde": "Revenue capture (%)", "Iade_orani_yuzde": "Return rate (%)", "Kriter": "Criterion", "Carpan": "Multiplier",
       "Spearman_mean": "Spearman (mean)", "Spearman_min": "Spearman (min)", "TopN_ortusme_mean": "Top-N overlap (mean)",
       "TopN_ortusme_min": "Top-N overlap (min)", "Tur": "Sampling", "Spearman_ort": "Spearman (mean)", "Spearman_std": "Spearman (sd)",
       "TopN_ortusme_ort": "Top-N overlap (mean)", "Cikarilan": "Criterion removed", "TopN_ortusme_tam": "Top-N overlap with full model",
       "Gercek_ciro_yakalama_yuzde_mean": "Revenue capture (%)", "Gercek_ciro_yakalama_yuzde_std": "Revenue capture sd",
       "TopN_isabet_yuzde_mean": "Top-N hit rate (%)", "Ort_iade_orani_yuzde_mean": "Return rate (%)",
       "Gercek_brut_kar_mean": "Realized gross profit (sim.)", "TopN_ortusme_TOPSIS_mean": "Overlap with TOPSIS-AHP", "lam": "λ"}
VAL = {"Naif (son H hafta)": "Naive (last 4 wk)", "Hareketli ort. (13 hf)": "Moving avg. (13 wk)", "Mevsimsel naif": "Seasonal naive",
       "Ciro (son 13 hf)": "Past revenue (last 13 wk)", "Tahmini talep (ML, adet)": "Forecast units (ML)", "Tahmini ciro (ML)": "Forecast revenue (ML)",
       "Tahmini brüt kâr (ML, sim.)": "Forecast gross profit (ML, sim.)", "TOPSIS-Eşit": "TOPSIS-Equal", "TOPSIS-Entropi": "TOPSIS-Entropy",
       "TOPSIS-Karma (AHP+Entropi)": "TOPSIS-Hybrid", "TOPSIS-AHP (adet kriteri, v1)": "TOPSIS-AHP (units criterion)",
       "Eşik (üst %75) + TOPSIS-AHP": "Gate (top 75%) + TOPSIS-AHP", "Eşik (üst %50) + TOPSIS-AHP": "Gate (top 50%) + TOPSIS-AHP",
       "Eşik (üst %25) + TOPSIS-AHP": "Gate (top 25%) + TOPSIS-AHP", "Rastgele (ortalama)": "Random (mean)",
       "Oracle (gerçek ciroya göre)": "Oracle (realized revenue)", "İleri yönlü λ (adaptif)": "Walk-forward λ (adaptive)",
       "Ciro sırası (son 13 hf)": "Past revenue (last 13 wk)", "Tahmini cirosu (ML)": "Forecast revenue (ML)",
       "Tahmini ciro (log1p)": "Forecast revenue (log1p)", "Brüt marj (sim.)": "Gross margin (sim.)", "Satış sürekliliği": "Sales continuity",
       "İade oranı": "Return rate", "Talep trendi": "Demand trend", "Kampanya yanıtı (sim.)": "Campaign response (sim.)",
       "Küresel (rastgele)": "Global (random weights)", "Yerel (AHP çevresi)": "Local (around AHP)",
       "(hiçbiri, tüm kriterler)": "(none, all criteria)", "TOPSIS-AHP (λ≈0,36)": "TOPSIS-AHP (λ≈0.36, chosen on the full period)", "Sabit λ=0,8 (sonradan seçilmiş)": "Fixed λ = 0.8 (chosen post hoc)"}
DROP = {"Ciro_sirasindan_iyi_karar_ani_sayisi", "Adaptife_gore_iade_dusuk_karar_ani", "TopN_ortusme_TOPSIS_std", "TopN_isabet_yuzde_std",
        "Gercek_brut_kar_std", "Sim_kampanya_artimli_kar_std", "Ort_iade_orani_yuzde_std", "Gercek_ciro_yakalama_yuzde_std",
        "TopN_isabet_yuzde_std", "Gercek_brut_kar_std", "Ort_iade_orani_yuzde_std"}
ev = {}
for k, f in files.items():
    d = pd.read_csv(T + f + ".csv", encoding="utf-8-sig").round(3)
    d = d.drop(columns=[c for c in d.columns if c in DROP or (k == "metrics" and c == "RMSE")])
    d = d.replace(VAL).rename(columns=COL)
    ev[k] = json.loads(d.to_json(orient="records", force_ascii=False))
with open("data/evidence.json", "w") as fh:
    json.dump(ev, fh, ensure_ascii=False, separators=(",", ":"))
print({k: (len(v), list(v[0].keys())) for k, v in ev.items()})
