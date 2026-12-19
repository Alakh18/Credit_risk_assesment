const $ = (s) => document.querySelector(s);
const form = $("#form"), btn = $("#go"), err = $("#error"), card = $("#result");
const INTS = ["person_age", "cb_person_cred_hist_length"];
const NUMS = ["person_income", "person_emp_length", "loan_amnt", "loan_int_rate", "loan_percent_income"];
const ARC = 314.16;
const angle = (p) => -90 + Math.min(Math.max(p, 0), 1) * 180;

// loan_percent_income is derived from amount / income
function syncPercent() {
  const a = parseFloat(form.loan_amnt.value), i = parseFloat(form.person_income.value);
  form.loan_percent_income.value = a > 0 && i > 0 ? (a / i).toFixed(2) : "";
}
form.loan_amnt.addEventListener("input", syncPercent);
form.person_income.addEventListener("input", syncPercent);

$("#sample").addEventListener("click", () => {
  Object.entries({
    person_age: 27, person_income: 55000, person_home_ownership: "RENT", person_emp_length: 3,
    loan_intent: "EDUCATION", loan_grade: "C", loan_amnt: 15000, loan_int_rate: 13.2,
    cb_person_default_on_file: "N", cb_person_cred_hist_length: 4,
  }).forEach(([k, v]) => (form[k].value = v));
  syncPercent();
});

function countUp(el, to) {
  const t0 = performance.now(), dur = 1600;
  (function step(t) {
    const k = Math.min((t - t0) / dur, 1);
    el.textContent = (to * (1 - Math.pow(1 - k, 4))).toFixed(1);
    if (k < 1) requestAnimationFrame(step);
  })(t0);
}

const META = {
  person_age: ["Age", (v) => `${v} yrs`],
  person_income: ["Annual income", (v) => Number(v).toLocaleString()],
  person_home_ownership: ["Home ownership", (v) => v],
  person_emp_length: ["Years employed", (v) => `${v} yrs`],
  loan_intent: ["Loan purpose", (v) => v.replace(/_/g, " ").toLowerCase()],
  loan_grade: ["Loan grade", (v) => v],
  loan_amnt: ["Loan amount", (v) => Number(v).toLocaleString()],
  loan_int_rate: ["Interest rate", (v) => `${v}%`],
  loan_percent_income: ["Loan share of income", (v) => `${Math.round(v * 100)}%`],
  cb_person_default_on_file: ["Previous default", (v) => (v === "Y" ? "Yes" : "No")],
  cb_person_cred_hist_length: ["Credit history", (v) => `${v} yrs`],
};

function showWhy(ex) {
  const box = $("#why"), list = $("#bars");
  if (!ex || !ex.factors || !ex.factors.length) { box.hidden = true; return; }
  const f = ex.factors, max = Math.max(...f.map((x) => Math.abs(x.shap)));
  const name = (x) => META[x.feature][0].toLowerCase();
  const up = f.filter((x) => x.shap > 0).slice(0, 2), dn = f.filter((x) => x.shap < 0).slice(0, 2);
  const join = (a) => a.map((x) => `<b>${name(x)}</b>`).join(" and ");
  $("#whyLead").innerHTML =
    (up.length ? `Risk is pushed up mainly by ${join(up)}. ` : "Nothing in this file pushes the risk up. ") +
    (dn.length ? `It is held down by ${join(dn)}.` : "Nothing here pulls it down.");
  list.innerHTML = f.map((x) => {
    const [label, fmt] = META[x.feature];
    return `<li><span class="nm">${label}<small>${fmt(x.value)}</small></span>
      <span class="tr"><i class="bar ${x.shap > 0 ? "up" : "dn"}" data-w="${(Math.abs(x.shap) / max) * 50}"></i></span>
      <span class="pc">${x.share}%</span></li>`;
  }).join("");
  box.hidden = false;
  void box.offsetWidth;
  list.querySelectorAll(".bar").forEach((b, i) => setTimeout(() => (b.style.width = b.dataset.w + "%"), 900 + i * 90));
  setTimeout(() => box.scrollIntoView({ behavior: "smooth", block: "nearest" }), 2400);
}

function validate() {
  let ok = true;
  [...form.elements].forEach((el) => {
    if (!el.name) return;
    el.classList.remove("bad");
    if (el.value === "" || (el.type === "number" && el.min !== "" && +el.value < +el.min)) {
      el.classList.add("bad"); ok = false;
    }
  });
  return ok;
}

function showResult(d) {
  const p = d.default_probability, high = d.default_prediction === 1;
  card.classList.remove("low", "high");
  void card.offsetWidth;
  card.classList.add(high ? "high" : "low");
  $("#tick").style.transform = `rotate(${angle(d.threshold)}deg)`;
  $("#tick").style.opacity = 1;
  $("#needle").style.transform = `rotate(${angle(p)}deg)`;
  $("#arc").style.strokeDashoffset = ARC * (1 - p);
  countUp($("#pct"), p * 100);
  $("#verdict").textContent = d.Result;
  $("#note").textContent = high
    ? `Probability is above the model's ${(d.threshold * 100).toFixed(1)}% threshold, so this loan is flagged as high risk.`
    : `Probability is below the model's ${(d.threshold * 100).toFixed(1)}% threshold, so this loan is flagged as low risk.`;
  if (window.matchMedia("(max-width:860px)").matches) card.scrollIntoView({ behavior: "smooth", block: "center" });
  showWhy(d.explanation);
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  err.hidden = true;
  syncPercent();
  if (!validate()) { err.textContent = "Complete the highlighted fields, then check again."; err.hidden = false; return; }
  const body = {};
  new FormData(form).forEach((v, k) => {
    body[k] = INTS.includes(k) ? parseInt(v, 10) : NUMS.includes(k) ? parseFloat(v) : v;
  });
  btn.classList.add("loading");
  try {
    const res = await fetch("/predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(res.status === 422 ? "The server rejected one of the values. Check the numbers and try again." : `Server error (${res.status}).`);
    showResult(await res.json());
  } catch (x) {
    err.textContent = x.message.includes("fetch") ? "Can't reach the server. Wait a few seconds if it is waking up, then retry." : x.message;
    err.hidden = false;
  } finally {
    btn.classList.remove("loading");
  }
});
