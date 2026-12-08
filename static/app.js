(() => {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const COLORS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)"];
const CRIT = {
  en: ["Forecast revenue (log)", "Gross margin (SIM.)", "Sales continuity", "Return rate", "Demand trend", "Campaign response (SIM.)"],
  tr: ["Tahmini ciro (log)", "Brüt marj (SİM.)", "Satış sürekliliği", "İade oranı", "Talep trendi", "Kampanya yanıtı (SİM.)"]};
const I18N = {
 en: {title:"Product Portfolio Decision Support System", subtitle:"Demand forecasting (Random Forest) + multi-criteria ranking (TOPSIS · SAW · VIKOR with AHP/entropy weights)",
  tab_decision:"Decision", tab_evidence:"Evidence", tab_upload:"Your data", tab_about:"About & code",
  c_setup:"Decision setup", c_data:"Data", c_date:"Decision date (week)", c_method:"Ranking method", c_scn:"Weight scenario",
  s_ahp:"AHP (expert judgement)", s_equal:"Equal", s_entropy:"Entropy (data-driven)", s_hybrid:"Hybrid (AHP + entropy)", s_lambda:"Revenue-priority λ", s_custom:"Custom",
  c_lam:"Weight of forecast revenue (λ)", h_lam:"The remaining weight is shared among the other five criteria in AHP proportions.", h_custom:"Weights are normalised to sum to 1.",
  c_topn:"Portfolio size (Top-N)", c_reset:"Reset to paper setting", r_weights:"Criterion weights in use", r_table:"Recommended portfolio",
  h_rows:"Click a product to see its weekly demand history and forecast. Bars show how much each criterion contributes to the product's score (direction-corrected, scaled 0–1, times weight). SIM. = simulated criterion.",
  r_sweep:"What if revenue gets more priority? (λ sweep)", h_sweep:"Each point re-ranks all products with a different weight on forecast revenue and measures the realized outcome of the chosen Top-N. Values are averaged over all back-test decision dates.",
  e_title:"Results reported in the paper", e_intro:"UCI Online Retail II: 1,067,371 transaction lines, 104 weekly periods, 400 products (55.3% of revenue). Eight rolling decision dates, portfolio of 40 products, realized revenue measured over the next four weeks. Gross margin and campaign response are simulated; return rate, trend and continuity come from the data.",
  u_title:"Run the same pipeline on your own transactions", u_intro:"Upload a CSV or Excel file of sales transactions. Required columns (names are matched automatically): product code, quantity, date, unit price. Optional: invoice number (invoices starting with “C” or negative quantities are treated as returns) and description. The system builds a weekly panel, trains a Random Forest, and produces the same criteria matrix as in the demo.",
  u_req1:"At least 40 full weeks of history and 30 products with enough sales weeks.", u_req2:"Free demo server: up to 400,000 rows / 30 MB. Files are processed in memory and are not stored.", u_req3:"Gross margin and campaign response are not in transaction files; they are simulated (as in the paper) and marked SIM.",
  u_drop:"Drop a file here or click to choose", u_formats:".csv · .xlsx", u_sample:"Download a small sample file",
  // dynamic
  pt_back:"back-test", pt_latest:"latest week: forecast only", hint_real:"Realized sales of the next 4 weeks are known, so the selection can be scored.", hint_fcst:"Latest week of the data: the next 4 weeks are forecast, no realized outcome exists yet.",
  badge_prior:"Σ weights = 1", k_overlap:"Overlap with past-revenue Top-N", k_overlap_s:"products also in the Top-N by last 13 weeks' revenue", k_spear:"Rank correlation with past revenue", k_spear_s:"Spearman ρ over all products",
  k_capture:"Realized revenue captured", k_capture_s:"share of the best possible Top-N revenue (oracle) in the next 4 weeks", k_ret:"Average return rate of selection", k_ret_s:"lower is better",
  k_fsel:"Forecast revenue of selection", k_fsel_s:"of total forecast revenue of all products", cmp_sel:"This selection", cmp_rev:"Past revenue", cmp_fc:"Forecast revenue",
  th_rank:"#", th_code:"Code", th_name:"Product", th_score:"Score", th_rr:"Past-rev. rank", th_fc:"Forecast units", th_frev:"Forecast rev.", th_mar:"Margin (SIM.)", th_con:"Continuity", th_ret:"Return", th_tr:"Trend", th_lift:"Campaign (SIM.)", th_contrib:"Contribution of criteria", th_act:"Realized rev.", th_orc:"In oracle Top-N",
  note_rows:(n,m)=>`Top ${n} of ${m} products`, sw_cap:"Realized revenue capture (%)", sw_ret:"Average return rate (%)", sw_ovl:"Overlap with past-revenue Top-N (%)", sw_note:n=>`averaged over ${n} back-test dates`, sw_nonreal:"no realized outcome in this dataset; showing overlap with the past-revenue Top-N",
  d_hist:"Weekly demand (units)", d_fc:"Forecast, next 4 weeks", d_act:"Realized, next 4 weeks", d_week:"week", d_price:"Recent unit price",
  u_working:"Processing…", u_done:"Done. Columns used:", u_open:"Open in the Decision tab", u_err:"Upload failed", u_q:"Forecast error at the back-test date (MAE, units/4 weeks)", u_ds:name=>`Your file: ${name}`,
  ev_head:"Headline results", ev_cards:[["−14.2%","Random Forest MAE vs naive forecast"],["79.1 → 83.3%","Top-40 revenue capture: past revenue → forecast revenue"],["53.5%","TOPSIS-AHP six-criterion capture (lower revenue, lower returns)"],["83.9%","Capture with revenue weight λ = 0.8 (return 1.80% vs 2.30%)"]],
  ev_sections:{metrics:["Forecast accuracy (24 test origins, 400 products)","MAE gain is relative to the naive forecast; WAPE = weighted absolute percentage error."],
   backtest:["Back-test of selection methods (8 decision dates, Top-40)","Mean realized revenue capture, hit rate versus the oracle Top-N, and mean return rate. Profit columns use simulated margin/campaign response."],
   weights:["Criterion weights at the main decision date","AHP matrix consistency ratio CR = 0.007."],
   lambda:["Revenue-priority sweep (λ)","Weight of forecast revenue; the other criteria keep AHP proportions."],
   walkforward:["Walk-forward λ selection","λ chosen only from information available before each decision date."],
   methods:["TOPSIS vs SAW vs VIKOR (AHP weights)","The ranking method changes the portfolio materially; overlap is measured against TOPSIS-AHP."],
   ablation:["Leave-one-criterion-out","Effect of removing one criterion on realized outcome and on the selected set."],
   oat:["One-at-a-time weight sensitivity (±20%)","Rank correlation and Top-N overlap with the base ranking."],
   mc:["Monte-Carlo weight sensitivity (1,000 draws)","Global = random simplex weights; local = Dirichlet around AHP."]},
  about:`<h2>About this system</h2>
<p>This web application is the working decision support system (DSS) that accompanies the paper <b>“A Decision Support System Based on Machine Learning and Multi-Criteria Decision Making: An E-Commerce Product Portfolio Application”</b> (M. Çakıroğlu, C. Aktürk, Gaziantep Islam Science and Technology University). It selects which products an e-commerce company should prioritise for a campaign or portfolio over the next four weeks.</p>
<h3>Architecture (Sprague framework)</h3>
<ul><li><b>Data component</b> – transaction lines are mapped to a general schema (product, quantity, date, price, invoice) and aggregated to a weekly product panel; the demo snapshot is the UCI Online Retail II dataset (400 products, 104 weeks).</li>
<li><b>Model component</b> – a global Random Forest forecasts four-week demand (benchmarked against naive, 13-week moving-average and seasonal-naive forecasts); six criteria are built per product (forecast revenue, gross margin, sales continuity, return rate, demand trend, campaign response); products are ranked by TOPSIS, SAW or VIKOR with equal, entropy, AHP, hybrid, revenue-priority (λ) or custom weights.</li>
<li><b>Dialogue component</b> – this interface: choose a decision date, method and weights, inspect the ranked portfolio with criterion contributions, compare with a revenue-only ranking, and (for back-test dates) see the realized outcome.</li></ul>
<h3>Operating modes</h3>
<ul><li><b>Demo snapshot</b> – precomputed forecasts of the study run reported in the paper, so the numbers on the Decision and Evidence tabs match the paper exactly.</li>
<li><b>Your data</b> – upload a transaction file; the system trains its own Random Forest (150 trees, seed 42) on your history and returns a back-test date and a latest-week recommendation. Results can differ slightly from the paper run because of different library versions and data.</li></ul>
<h3>Important limitations</h3>
<ul><li>Gross margin and campaign response are <b>simulated</b> (deterministic pseudo-random values per product, seed 42) because the public dataset has no cost or campaign data. They are marked SIM. and must be replaced by company data in practice.</li>
<li>The realized-outcome scores measure revenue captured versus the best possible Top-N; they are retrospective on one dataset and are not a guarantee of future performance.</li>
<li>The system supports, and does not replace, managerial judgement; AHP weights reflect the authors' judgement matrix (CR = 0.007) and can be changed with the custom scenario.</li></ul>
<h3>Use of artificial intelligence</h3>
<p>The decision logic is a classical machine-learning model (Random Forest) and transparent multi-criteria methods. Generative AI (Claude, Anthropic) was used as a coding and writing assistant while building this application; the authors reviewed and tested the code and take responsibility for its content.</p>
<h3>Data and code availability</h3>
<p>Data: UCI Machine Learning Repository, Online Retail II (CC BY 4.0). Source code, the notebook that reproduces every table of the paper, and deployment files are in the project repository linked from the paper. Fixed seed 42.</p>
<h3>Contact</h3><p>Mehmet Çakıroğlu — mehmetcakiroglux@gmail.com · Assoc. Prof. Dr. Cemal Aktürk — cemal.akturk@gibtu.edu.tr</p>`},
 tr: {title:"Ürün Portföyü Karar Destek Sistemi", subtitle:"Talep tahmini (Random Forest) + çok kriterli sıralama (TOPSIS · SAW · VIKOR, AHP/entropi ağırlıkları)",
  tab_decision:"Karar", tab_evidence:"Bulgular", tab_upload:"Kendi verin", tab_about:"Hakkında ve kod",
  c_setup:"Karar kurulumu", c_data:"Veri", c_date:"Karar tarihi (hafta)", c_method:"Sıralama yöntemi", c_scn:"Ağırlık senaryosu",
  s_ahp:"AHP (uzman yargısı)", s_equal:"Eşit", s_entropy:"Entropi (veri temelli)", s_hybrid:"Karma (AHP + entropi)", s_lambda:"Ciro öncelikli λ", s_custom:"Özel",
  c_lam:"Tahmini ciro ağırlığı (λ)", h_lam:"Kalan ağırlık diğer beş kritere AHP oranlarıyla dağıtılır.", h_custom:"Ağırlıklar toplamı 1 olacak şekilde normalleştirilir.",
  c_topn:"Portföy büyüklüğü (Top-N)", c_reset:"Bildiri ayarına dön", r_weights:"Kullanılan kriter ağırlıkları", r_table:"Önerilen portföy",
  h_rows:"Haftalık talep geçmişini ve tahmini görmek için bir ürüne tıklayın. Çubuklar her kriterin ürün skoruna katkısını gösterir (yön düzeltmeli, 0–1 ölçekli, ağırlıkla çarpılmış). SİM. = simüle kriter.",
  r_sweep:"Ciroya daha çok öncelik verilirse? (λ taraması)", h_sweep:"Her nokta, tahmini ciroya farklı ağırlık verip tüm ürünleri yeniden sıralar ve seçilen Top-N'in gerçekleşen sonucunu ölçer. Değerler tüm geriye dönük test karar anlarının ortalamasıdır.",
  e_title:"Bildiride raporlanan sonuçlar", e_intro:"UCI Online Retail II: 1.067.371 işlem satırı, 104 haftalık dönem, 400 ürün (ciroların %55,3'ü). Sekiz kayan karar anı, 40 ürünlük portföy, gerçekleşen ciro sonraki dört hafta için ölçülür. Brüt marj ve kampanya yanıtı simüledir; iade oranı, trend ve süreklilik veriden gelir.",
  u_title:"Aynı hattı kendi işlem verinizde çalıştırın", u_intro:"Satış işlemlerinden oluşan bir CSV veya Excel dosyası yükleyin. Gerekli sütunlar (adlar otomatik eşleştirilir): ürün kodu, adet, tarih, birim fiyat. İsteğe bağlı: fatura no (“C” ile başlayan faturalar veya negatif adetler iade sayılır) ve açıklama. Sistem haftalık panel kurar, Random Forest eğitir ve demodakiyle aynı kriter matrisini üretir.",
  u_req1:"En az 40 tam hafta geçmiş ve yeterli satış haftası olan en az 30 ürün.", u_req2:"Ücretsiz demo sunucusu: en fazla 400.000 satır / 30 MB. Dosyalar bellekte işlenir, saklanmaz.", u_req3:"Brüt marj ve kampanya yanıtı işlem dosyalarında yoktur; bildiride olduğu gibi simüle edilir ve SİM. ile işaretlenir.",
  u_drop:"Dosyayı buraya bırakın veya seçmek için tıklayın", u_formats:".csv · .xlsx", u_sample:"Küçük bir örnek dosya indir",
  pt_back:"geriye dönük test", pt_latest:"son hafta: yalnızca tahmin", hint_real:"Sonraki 4 haftanın gerçekleşen satışı biliniyor; seçim puanlanabilir.", hint_fcst:"Verinin son haftası: sonraki 4 hafta tahmin ediliyor, henüz gerçekleşen sonuç yok.",
  badge_prior:"Σ ağırlık = 1", k_overlap:"Geçmiş ciro Top-N ile örtüşme", k_overlap_s:"son 13 hafta cirosuna göre Top-N'de de yer alan ürünler", k_spear:"Geçmiş ciro ile sıra korelasyonu", k_spear_s:"tüm ürünlerde Spearman ρ",
  k_capture:"Yakalanan gerçekleşen ciro", k_capture_s:"sonraki 4 haftada mümkün olan en iyi Top-N cirosunun (oracle) payı", k_ret:"Seçimin ortalama iade oranı", k_ret_s:"düşük olması iyi",
  k_fsel:"Seçimin tahmini cirosu", k_fsel_s:"tüm ürünlerin toplam tahmini cirosu içinde", cmp_sel:"Bu seçim", cmp_rev:"Geçmiş ciro", cmp_fc:"Tahmini ciro",
  th_rank:"#", th_code:"Kod", th_name:"Ürün", th_score:"Skor", th_rr:"Geçmiş ciro sırası", th_fc:"Tahmini adet", th_frev:"Tahmini ciro", th_mar:"Marj (SİM.)", th_con:"Süreklilik", th_ret:"İade", th_tr:"Trend", th_lift:"Kampanya (SİM.)", th_contrib:"Kriter katkıları", th_act:"Gerçekleşen ciro", th_orc:"Oracle Top-N'de",
  note_rows:(n,m)=>`${m} üründen ilk ${n}`, sw_cap:"Yakalanan gerçek ciro (%)", sw_ret:"Ortalama iade oranı (%)", sw_ovl:"Geçmiş ciro Top-N ile örtüşme (%)", sw_note:n=>`${n} geriye dönük test anının ortalaması`, sw_nonreal:"bu veri setinde gerçekleşen sonuç yok; geçmiş ciro Top-N ile örtüşme gösteriliyor",
  d_hist:"Haftalık talep (adet)", d_fc:"Tahmin, sonraki 4 hafta", d_act:"Gerçekleşen, sonraki 4 hafta", d_week:"hafta", d_price:"Güncel birim fiyat",
  u_working:"İşleniyor…", u_done:"Tamamlandı. Kullanılan sütunlar:", u_open:"Karar sekmesinde aç", u_err:"Yükleme başarısız", u_q:"Geriye dönük test anında tahmin hatası (MAE, adet/4 hafta)", u_ds:name=>`Dosyanız: ${name}`,
  ev_head:"Öne çıkan sonuçlar", ev_cards:[["−%14,2","Random Forest MAE, naif tahmine göre"],["%79,1 → %83,3","Top-40 ciro yakalama: geçmiş ciro → tahmini ciro"],["%53,5","Altı kriterli TOPSIS-AHP yakalama (daha düşük ciro, daha düşük iade)"],["%83,9","λ = 0,8 ciro ağırlığıyla yakalama (iade %1,80 vs %2,30)"]],
  ev_sections:{metrics:["Tahmin doğruluğu (24 test başlangıcı, 400 ürün)","MAE kazancı naif tahmine göredir; WAPE = ağırlıklı mutlak yüzde hata."],
   backtest:["Seçim yöntemlerinin geriye dönük testi (8 karar anı, Top-40)","Ortalama gerçekleşen ciro yakalama, oracle Top-N'e göre isabet ve ortalama iade oranı. Kâr sütunları simüle marj/kampanya yanıtı kullanır."],
   weights:["Ana karar anında kriter ağırlıkları","AHP matrisi tutarlılık oranı CR = 0,007."],
   lambda:["Ciro öncelik taraması (λ)","Tahmini ciro ağırlığı; diğer kriterler AHP oranlarını korur."],
   walkforward:["İleri yönlü λ seçimi","λ yalnızca her karar anından önce bilinen bilgiyle seçilir."],
   methods:["TOPSIS - SAW - VIKOR (AHP ağırlıkları)","Sıralama yöntemi portföyü önemli ölçüde değiştirir; örtüşme TOPSIS-AHP'ye göredir."],
   ablation:["Kriter çıkarma (leave-one-out)","Bir kriter çıkarılınca gerçekleşen sonuç ve seçilen küme üzerindeki etki."],
   oat:["Tek tek ağırlık duyarlılığı (±%20)","Temel sıralama ile sıra korelasyonu ve Top-N örtüşmesi."],
   mc:["Monte Carlo ağırlık duyarlılığı (1.000 çekiliş)","Küresel = rastgele simpleks ağırlıkları; yerel = AHP etrafında Dirichlet."]},
  about:`<h2>Bu sistem hakkında</h2>
<p>Bu web uygulaması, <b>“Makine Öğrenmesi ve Çok Kriterli Karar Verme Tabanlı Bir Karar Destek Sistemi: E-Ticaret Ürün Portföyü Uygulaması”</b> başlıklı bildiriye eşlik eden çalışan karar destek sistemidir (M. Çakıroğlu, C. Aktürk, Gaziantep İslam Bilim ve Teknoloji Üniversitesi). Bir e-ticaret firmasının önümüzdeki dört hafta için hangi ürünleri kampanyada/portföyde önceliklendirmesi gerektiğini seçer.</p>
<h3>Mimari (Sprague çerçevesi)</h3>
<ul><li><b>Veri bileşeni</b> – işlem satırları genel bir şemaya (ürün, adet, tarih, fiyat, fatura) eşlenir ve haftalık ürün paneline toplulaştırılır; demo, UCI Online Retail II veri setidir (400 ürün, 104 hafta).</li>
<li><b>Model bileşeni</b> – küresel bir Random Forest dört haftalık talebi tahmin eder (naif, 13 haftalık hareketli ortalama ve mevsimsel naif ile kıyaslanır); ürün başına altı kriter üretilir (tahmini ciro, brüt marj, satış sürekliliği, iade oranı, talep trendi, kampanya yanıtı); ürünler eşit, entropi, AHP, karma, ciro-öncelikli (λ) veya özel ağırlıklarla TOPSIS, SAW ya da VIKOR ile sıralanır.</li>
<li><b>Diyalog bileşeni</b> – bu arayüz: karar tarihi, yöntem ve ağırlıkları seçin; kriter katkılarıyla sıralı portföyü inceleyin, yalnızca ciroya göre sıralamayla karşılaştırın ve geriye dönük test tarihlerinde gerçekleşen sonucu görün.</li></ul>
<h3>Çalışma modları</h3>
<ul><li><b>Demo anlık görüntüsü</b> – bildiride raporlanan çalışmanın önceden hesaplanmış tahminleri; Karar ve Bulgular sekmelerindeki sayılar bildiriyle birebir aynıdır.</li>
<li><b>Kendi verin</b> – bir işlem dosyası yükleyin; sistem geçmişinizde kendi Random Forest modelini (150 ağaç, seed 42) eğitir; bir geriye dönük test tarihi ve son hafta önerisi üretir. Kütüphane sürümleri ve veri farkından dolayı sonuçlar bildiri çalışmasından az da olsa farklı olabilir.</li></ul>
<h3>Önemli sınırlar</h3>
<ul><li>Brüt marj ve kampanya yanıtı <b>simüledir</b> (ürün başına deterministik sözde-rastgele değerler, seed 42); çünkü açık veri setinde maliyet veya kampanya verisi yoktur. SİM. ile işaretlidir ve pratikte şirket verisiyle değiştirilmelidir.</li>
<li>Gerçekleşen sonuç puanları, mümkün olan en iyi Top-N'e göre yakalanan ciroyu ölçer; tek veri setinde geriye dönüktür ve gelecekteki performansın garantisi değildir.</li>
<li>Sistem yönetsel yargıyı destekler, yerine geçmez; AHP ağırlıkları yazarların yargı matrisini (CR = 0,007) yansıtır ve özel senaryoyla değiştirilebilir.</li></ul>
<h3>Yapay zekâ kullanımı</h3>
<p>Karar mantığı klasik bir makine öğrenmesi modeli (Random Forest) ve şeffaf çok kriterli yöntemlerdir. Uygulama geliştirilirken kodlama ve yazım yardımcısı olarak üretken yapay zekâ (Claude, Anthropic) kullanılmıştır; yazarlar kodu incelemiş ve test etmiştir, içerik sorumluluğu yazarlara aittir.</p>
<h3>Veri ve kod erişilebilirliği</h3>
<p>Veri: UCI Machine Learning Repository, Online Retail II (CC BY 4.0). Kaynak kod, bildirideki tüm tabloları yeniden üreten defter ve dağıtım dosyaları bildiride bağlantısı verilen proje deposundadır. Sabit tohum 42.</p>
<h3>İletişim</h3><p>Mehmet Çakıroğlu — mehmetcakiroglux@gmail.com · Doç. Dr. Cemal Aktürk — cemal.akturk@gibtu.edu.tr</p>`}
};
let lang = "en";
const t = k => I18N[lang][k] ?? I18N.en[k] ?? k;
const fmt = (v, d = 0) => v == null ? "–" : Number(v).toLocaleString(lang === "tr" ? "tr-TR" : "en-US", {minimumFractionDigits: d, maximumFractionDigits: d});
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));

const S = {source: "demo", info: null, uploads: {}, wDefault: null, lastRank: null};
const DEFAULTS = {point: null, method: "topsis", scn: "ahp", lam: 0.8, topn: 40};

// ---------- tooltip
const tip = $("#tip");
function showTip(e, html) { tip.innerHTML = html; tip.classList.remove("hidden"); const w = tip.offsetWidth; tip.style.left = Math.min(e.clientX + 14, innerWidth - w - 8) + "px"; tip.style.top = (e.clientY + 14) + "px"; }
function hideTip() { tip.classList.add("hidden"); }
document.addEventListener("mouseover", e => { const el = e.target.closest("[data-tip]"); if (el) showTip(e, el.dataset.tip); });
document.addEventListener("mousemove", e => { if (!tip.classList.contains("hidden") && e.target.closest("[data-tip]")) showTip(e, e.target.closest("[data-tip]").dataset.tip); });
document.addEventListener("mouseout", e => { if (e.target.closest("[data-tip]")) hideTip(); });

// ---------- i18n
function applyLang() {
  document.documentElement.lang = lang;
  $$("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  $("#about").innerHTML = t("about");
  $("#lang-en").classList.toggle("on", lang === "en"); $("#lang-tr").classList.toggle("on", lang === "tr");
  renderCustomSliders(); buildPointSelect(); renderEvidence();
  if (S.info) { rank(); sweep(); } renderJobResult();
}

// ---------- tabs
$$(".tabs button").forEach(b => b.onclick = () => {
  $$(".tabs button").forEach(x => x.classList.toggle("on", x === b));
  $$(".tab").forEach(x => x.classList.toggle("on", x.id === "tab-" + b.dataset.tab));
});

// ---------- controls
let customW = [1, 1, 1, 1, 1, 1];
function renderCustomSliders() {
  const box = $("#custom-sliders"); if (!box) return;
  box.innerHTML = CRIT[lang].map((n, i) => `<label><span>${n}: <b id="cw${i}">${customW[i].toFixed(1)}</b></span><input type="range" min="0" max="5" step="0.1" value="${customW[i]}" data-i="${i}"></label>`).join("");
  $$("input", box).forEach(inp => inp.oninput = () => { customW[+inp.dataset.i] = +inp.value; $("#cw" + inp.dataset.i).textContent = (+inp.value).toFixed(1); debounceRank(); });
}
let tmr; const debounceRank = () => { clearTimeout(tmr); tmr = setTimeout(rank, 120); };
function params() {
  return {source: S.source, point: +$("#pt").value, method: $("#method").value, scenario: $("#scn").value, lam: +$("#lam").value, top_n: +$("#topn").value, weights: customW};
}
function syncVisibility() {
  const sc = $("#scn").value;
  $("#lam-box").classList.toggle("hidden", sc !== "lambda");
  $("#custom-box").classList.toggle("hidden", sc !== "custom");
  $("#lam-v").textContent = (+$("#lam").value).toFixed(2); $("#topn-v").textContent = $("#topn").value;
}
["method", "scn", "pt"].forEach(id => $("#" + id).onchange = () => { syncVisibility(); if (id === "pt") updatePointHint(); rank(); if (id === "method" || id === "pt") sweep(); });
$("#lam").oninput = () => { syncVisibility(); debounceRank(); };
$("#topn").oninput = () => { syncVisibility(); debounceRank(); };
$("#topn").onchange = () => sweep();
$("#reset").onclick = () => {
  $("#method").value = "topsis"; $("#scn").value = "ahp"; $("#lam").value = 0.8; $("#topn").value = S.info.meta.top_n;
  $("#pt").value = S.info.points.filter(p => p.realized).slice(-1)[0]?.i ?? 0; customW = [1, 1, 1, 1, 1, 1]; renderCustomSliders(); syncVisibility(); updatePointHint(); rank(); sweep();
};
$("#src").onchange = () => loadSource($("#src").value);
function buildPointSelect() {
  const sel = $("#pt"); if (!S.info) return; const cur = sel.value;
  sel.innerHTML = S.info.points.map(p => `<option value="${p.i}">${p.week}${p.realized ? " · " + t("pt_back") : " · " + t("pt_latest")}</option>`).join("");
  if (cur !== "" && S.info.points[+cur]) sel.value = cur; updatePointHint();
}
function updatePointHint() { const p = S.info?.points[+$("#pt").value]; $("#pt-hint").textContent = p ? t(p.realized ? "hint_real" : "hint_fcst") : ""; }

async function post(url, body) { const r = await fetch(url, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)}); if (!r.ok) throw new Error((await r.json()).error || r.status); return r.json(); }
async function loadSource(src) {
  const r = await fetch("/api/dataset/" + src); if (!r.ok) return; S.info = await r.json(); S.source = src;
  const topn = Math.min(100, S.info.n_products);
  $("#topn").max = topn; $("#topn").value = S.info.meta.top_n; syncVisibility(); buildPointSelect();
  const real = S.info.points.filter(p => p.realized); $("#pt").value = (real.length ? real[real.length - 1] : S.info.points[0]).i; updatePointHint();
  await rank(); await sweep();
}

// ---------- ranking view
function weightsView(w) {
  $("#weights").innerHTML = w.map((v, i) => `<div class="wrow"><span>${CRIT[lang][i]}</span><div class="wtrack"><div class="wfill" style="width:${v * 100 / Math.max(...w) * 0.98}%;background:${COLORS[i]}"></div></div><b>${fmt(v * 100, 1)}%</b></div>`).join("");
  $("#legend").innerHTML = "";
  $("#wbadge").textContent = $("#scn").selectedOptions[0].textContent + " · " + $("#method").selectedOptions[0].textContent;
}
function cmpBars(items) {
  return `<div class="cmp">${items.map(([lab, v, me]) => `<div class="${me ? "me" : ""}"><span>${lab}</span><span class="t"><span class="f" style="display:block;width:${Math.min(100, v)}%"></span></span><span>${fmt(v, 1)}%</span></div>`).join("")}</div>`;
}
async function rank() {
  if (!S.info) return;
  let d; try { d = await post("/api/rank", params()); } catch (e) { return; }
  S.lastRank = d; weightsView(d.weights);
  const real = !!d.selection, k = [];
  k.push(`<div class="kpi"><div class="l">${t("k_overlap")}</div><div class="v">${fmt(d.overlap_revenue, 0)}%</div><div class="s">${t("k_overlap_s")}</div></div>`);
  k.push(`<div class="kpi"><div class="l">${t("k_spear")}</div><div class="v">${fmt(d.spearman_revenue, 2)}</div><div class="s">${t("k_spear_s")}</div></div>`);
  if (real) {
    k.push(`<div class="kpi"><div class="l">${t("k_capture")}</div><div class="v">${fmt(d.selection.capture, 1)}%</div><div class="s">${t("k_capture_s")}</div>${cmpBars([[t("cmp_sel"), d.selection.capture, true], [t("cmp_rev"), d.baselines.revenue.capture], [t("cmp_fc"), d.baselines.forecast.capture]])}</div>`);
    k.push(`<div class="kpi"><div class="l">${t("k_ret")}</div><div class="v">${fmt(d.selection.ret, 2)}%</div><div class="s">${t("k_ret_s")}: ${t("cmp_rev")} ${fmt(d.baselines.revenue.ret, 2)}% · ${t("cmp_fc")} ${fmt(d.baselines.forecast.ret, 2)}%</div></div>`);
  } else {
    k.push(`<div class="kpi"><div class="l">${t("k_fsel")}</div><div class="v">${fmt(d.totals.f_rev_selected / d.totals.f_rev_all * 100, 1)}%</div><div class="s">${t("k_fsel_s")}</div></div>`);
  }
  $("#kpis").innerHTML = k.join("");
  table(d, real);
}
function table(d, real) {
  const mx = Math.max(...d.rows.map(r => r.contrib.reduce((a, b) => a + b, 0)));
  const head = ["rank", "code", "name", "score", "rr", "fc", "frev", "mar", "con", "ret", "tr", "lift"].map(c => `<th>${t("th_" + c)}</th>`).join("") + `<th style="text-align:left">${t("th_contrib")}</th>` + (real ? `<th>${t("th_act")}</th><th>${t("th_orc")}</th>` : "");
  const body = d.rows.map(r => {
    const bar = r.contrib.map((c, i) => `<span style="width:${Math.max(0, c / mx * 150)}px;background:${COLORS[i]}" data-tip="${CRIT[lang][i]}: ${fmt(c, 3)}"></span>`).join("");
    return `<tr data-i="${r.i}"><td class="rk">${r.rank}</td><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${fmt(r.score, 3)}</td><td>${r.rev_rank}</td><td>${fmt(r.forecast)}</td><td>${fmt(r.f_rev)}</td><td>${fmt(r.margin * 100, 0)}%</td><td>${fmt(r.continuity * 100, 0)}%</td><td>${fmt(r.ret * 100, 1)}%</td><td class="${r.trend >= 0 ? "up" : "dn"}">${r.trend >= 0 ? "+" : ""}${fmt(r.trend, 2)}</td><td>${fmt(r.lift * 100, 0)}%</td><td><div class="cbar">${bar}</div></td>${real ? `<td>${fmt(r.actual_rev)}</td><td class="${r.in_oracle ? "ok" : "no"}">${r.in_oracle ? "✓" : "–"}</td>` : ""}</tr>`;
  }).join("");
  $("#rank-table").innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
  $("#table-note").textContent = t("note_rows")(d.rows.length, S.info.n_products);
  $$("#rank-table tbody tr").forEach(tr => tr.onclick = () => openProduct(+tr.dataset.i));
  $("#legend").innerHTML = CRIT[lang].map((n, i) => `<span><i style="background:${COLORS[i]}"></i>${n}</span>`).join("");
}

// ---------- product drawer
async function openProduct(i) {
  const r = await fetch(`/api/product/${S.source}/${i}?point=${$("#pt").value}`); if (!r.ok) return; const d = await r.json();
  const n = 60, t0 = d.t0, start = Math.max(0, t0 - n + 1), hist = d.demand.slice(start, t0 + 1), W = 540, Hh = 220, m = {l: 42, r: 10, t: 12, b: 28};
  const actual = d.actual, fc = d.forecast, per = fc / d.h;
  const total = n + d.h; const ymax = Math.max(...hist, per * 1.1, actual != null ? actual / d.h * 1.1 : 0, 1) * 1.1;
  const x = k => m.l + k / (total - 1) * (W - m.l - m.r), y = v => Hh - m.b - v / ymax * (Hh - m.b - m.t);
  const hh = hist.map((v, k) => `${x(k + (n - hist.length))},${y(v)}`).join(" ");
  const hline = k0 => `<line x1="${x(n - 1 + 1)}" x2="${x(n - 1 + d.h)}" y1="${y(k0)}" y2="${y(k0)}"`;
  let ticks = ""; for (let g = 0; g <= 4; g++) { const v = ymax * g / 4; ticks += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`; }
  const wk = d.weeks; const xl = [0, Math.floor(hist.length / 2), hist.length - 1].map(k => `<text x="${x(k + (n - hist.length))}" y="${Hh - 8}" text-anchor="middle">${wk[start + k].slice(2, 10)}</text>`).join("");
  $("#drawer-body").innerHTML = `<h2>${esc(d.name)}</h2><p class="muted">${esc(d.code)} · ${t("d_price")}: ${fmt(d.price, 2)}</p>
   <h3>${t("d_hist")}</h3>
   <svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="${t("d_hist")}">${ticks}${xl}
    <polyline points="${hh}" fill="none" stroke="var(--c1)" stroke-width="2" stroke-linejoin="round"/>
    <line x1="${x(n)}" x2="${x(n + d.h - 1)}" y1="${y(per)}" y2="${y(per)}" stroke="var(--c2)" stroke-width="3" stroke-dasharray="6 4" data-tip="${t("d_fc")}: ${fmt(fc)} (${fmt(per, 1)}/wk)"/>
    ${actual != null ? `<line x1="${x(n)}" x2="${x(n + d.h - 1)}" y1="${y(actual / d.h)}" y2="${y(actual / d.h)}" stroke="var(--c3)" stroke-width="3" data-tip="${t("d_act")}: ${fmt(actual)} (${fmt(actual / d.h, 1)}/wk)"/>` : ""}
    <line class="ax" x1="${x(n - 1) + (x(n) - x(n - 1)) / 2}" x2="${x(n - 1) + (x(n) - x(n - 1)) / 2}" y1="${m.t}" y2="${Hh - m.b}" stroke-dasharray="2 3"/></svg>
   <div class="legend"><span><i style="background:var(--c1)"></i>${t("d_hist")}</span><span><i style="background:var(--c2)"></i>${t("d_fc")}: <b>${fmt(fc)}</b></span>${actual != null ? `<span><i style="background:var(--c3)"></i>${t("d_act")}: <b>${fmt(actual)}</b></span>` : ""}</div>`;
  $("#drawer").classList.remove("hidden");
}
$("#drawer-x").onclick = () => $("#drawer").classList.add("hidden");
$("#drawer").onclick = e => { if (e.target.id === "drawer") $("#drawer").classList.add("hidden"); };
document.addEventListener("keydown", e => { if (e.key === "Escape") $("#drawer").classList.add("hidden"); });

// ---------- lambda sweep chart
function lineChart(rows, key, label, color, unit, cur) {
  const W = 520, H = 250, m = {l: 44, r: 14, t: 16, b: 36}, vals = rows.map(r => r[key]);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.15 || 1; lo = Math.max(0, lo - pad); hi += pad;
  const x = l => m.l + l * (W - m.l - m.r), y = v => H - m.b - (v - lo) / (hi - lo) * (H - m.b - m.t);
  let g = ""; for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v, unit === "ret" ? 1 : 0)}</text>`; }
  for (let k = 0; k <= 10; k += 2) g += `<text x="${x(k / 10)}" y="${H - 16}" text-anchor="middle">${(k / 10).toFixed(1)}</text>`;
  const pts = rows.map(r => `${x(r.lam)},${y(r[key])}`).join(" ");
  const dots = rows.map(r => `<circle cx="${x(r.lam)}" cy="${y(r[key])}" r="4" fill="${color}" stroke="var(--surface)" stroke-width="2" data-tip="λ = ${r.lam.toFixed(1)}: <b>${fmt(r[key], 2)}%</b>"/>`).join("");
  const cx = cur != null ? `<line x1="${x(cur)}" x2="${x(cur)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--ink2)" stroke-dasharray="3 3"/>` : "";
  return `<div><div class="cap">${label}</div><svg viewBox="0 0 ${W} ${H}" width="100%">${g}${cx}<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2"/>${dots}<text x="${(W + m.l) / 2}" y="${H - 2}" text-anchor="middle">λ</text></svg></div>`;
}
async function sweep() {
  if (!S.info) return; let d;
  try { d = await post("/api/sweep", {source: S.source, point: +$("#pt").value, method: $("#method").value, top_n: +$("#topn").value}); } catch (e) { return; }
  const cur = $("#scn").value === "lambda" ? +$("#lam").value : null;
  if (d.n_points) {
    $("#sweep-note").textContent = t("sw_note")(d.n_points);
    $("#sweep").innerHTML = lineChart(d.rows, "capture", t("sw_cap"), "var(--c1)", "cap", cur) + lineChart(d.rows, "ret", t("sw_ret"), "var(--c2)", "ret", cur);
  } else { $("#sweep-note").textContent = t("sw_nonreal"); $("#sweep").innerHTML = lineChart(d.rows, "overlap", t("sw_ovl"), "var(--c1)", "cap", cur); }
}
$("#lam").addEventListener("change", sweep);
$("#scn").addEventListener("change", sweep);

// ---------- evidence
let EV = null;
async function renderEvidence() {
  if (!EV) { EV = await (await fetch("/api/evidence")).json(); }
  const secs = t("ev_sections"), order = ["metrics", "backtest", "weights", "lambda", "walkforward", "methods", "ablation", "oat", "mc"];
  const cards = t("ev_cards").map(([v, l]) => `<div class="card"><b>${v}</b><span>${l}</span></div>`).join("");
  $("#evidence").innerHTML = `<div class="panel"><h3 class="evh">${t("ev_head")}</h3><div class="cards">${cards}</div></div>` + order.map(k => {
    const rows = EV[k]; if (!rows?.length) return ""; const cols = Object.keys(rows[0]);
    const tb = `<div class="table-wrap"><table><thead><tr>${cols.map((c, j) => `<th style="${j ? "" : "text-align:left"}">${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr style="cursor:default">${cols.map((c, j) => `<td style="${j ? "" : "text-align:left"}">${typeof r[c] === "number" ? fmt(r[c], Math.abs(r[c]) < 10 && !Number.isInteger(r[c]) ? 3 : 2) : esc(r[c])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    return `<div class="panel"><div class="cap" style="margin-top:0">${secs[k][0]}</div><p class="hint">${secs[k][1]}</p>${tb}</div>`;
  }).join("");
}

// ---------- upload
let job = null, pollT = null;
const drop = $("#drop"), file = $("#file");
drop.onclick = () => file.click(); drop.onkeydown = e => { if (e.key === "Enter" || e.key === " ") file.click(); };
drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); }; drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); if (e.dataTransfer.files[0]) send(e.dataTransfer.files[0]); };
file.onchange = () => file.files[0] && send(file.files[0]);
async function send(f) {
  job = {name: f.name, status: "running"}; renderJobResult(); $("#job").classList.remove("hidden"); setBar(0.02, t("u_working"));
  const fd = new FormData(); fd.append("file", f);
  let r; try { r = await fetch("/api/upload", {method: "POST", body: fd}); } catch (e) { return fail(String(e)); }
  const d = await r.json(); if (!r.ok) return fail(d.error || r.status);
  job.id = d.job; poll();
}
function setBar(p, m) { $("#job-bar").style.width = (p * 100) + "%"; $("#job-msg").textContent = m; }
function fail(msg) { job.status = "error"; job.message = msg; $("#job").classList.add("hidden"); renderJobResult(); }
async function poll() {
  clearTimeout(pollT);
  const r = await fetch("/api/job/" + job.id); const d = await r.json();
  if (!r.ok) return fail(d.error);
  if (d.status === "running") { setBar(d.progress, d.message); pollT = setTimeout(poll, 900); return; }
  if (d.status === "error") return fail(d.message);
  $("#job").classList.add("hidden"); job.status = "done";
  const info = await (await fetch("/api/dataset/" + job.id)).json(); job.info = info;
  S.uploads[job.id] = job.name;
  const opt = document.createElement("option"); opt.value = job.id; opt.textContent = t("u_ds")(job.name); $("#src").appendChild(opt);
  renderJobResult();
}
function renderJobResult() {
  const box = $("#job-result"); if (!job) { box.innerHTML = ""; return; }
  if (job.status === "error") { box.innerHTML = `<p class="err"><b>${t("u_err")}:</b> ${esc(job.message)}</p>`; return; }
  if (job.status !== "done") { box.innerHTML = ""; return; }
  const m = job.info.meta, q = m.quality, map = Object.entries(m.mapping).map(([k, v]) => `<code>${esc(k)} ← ${esc(v)}</code>`).join(" ");
  box.innerHTML = `<h3>${t("u_done")}</h3><p>${map}</p>
   <p class="muted">${fmt(m.raw_rows)} rows · ${fmt(m.products_total)} products (${fmt(m.products_used)} used, ${fmt(m.revenue_share * 100, 1)}% of revenue) · ${m.weeks} weeks (${m.first_week} → ${m.last_week})</p>
   <p class="muted">${t("u_q")}: RF ${fmt(q.mae_rf, 1)} · naive ${fmt(q.mae_naive, 1)} · MA13 ${fmt(q.mae_ma13, 1)}</p>
   <button class="btn" id="open-job">${t("u_open")}</button>`;
  $("#open-job").onclick = async () => { $("#src").value = job.id; await loadSource(job.id); $$(".tabs button")[0].click(); };
}

// ---------- init
$("#lang-en").onclick = () => { lang = "en"; applyLang(); };
$("#lang-tr").onclick = () => { lang = "tr"; applyLang(); };
if (navigator.language?.toLowerCase().startsWith("tr")) lang = "tr";
renderCustomSliders(); applyLang();
loadSource("demo");
})();
