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
