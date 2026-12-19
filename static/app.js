const $ = (s) => document.querySelector(s);
const form = $("#form"), btn = $("#go"), err = $("#error"), card = $("#result");
const INTS = ["person_age", "cb_person_cred_hist_length"];
const NUMS = ["person_income", "person_emp_length", "loan_amnt", "loan_int_rate", "loan_percent_income"];
const ARC = 314.16;
const angle = (p) => -90 + Math.min(Math.max(p, 0), 1) * 180;

// ---------- validation ----------
const RULES = {
  person_age: { label: "Age", int: true, min: 18, max: 100 },
  person_income: { label: "Income", min: 1, max: 1e8 },
  person_emp_length: { label: "Employment length", min: 0, max: 60 },
  loan_amnt: { label: "Loan amount", min: 1, max: 1e8 },
  loan_int_rate: { label: "Interest rate", min: 0, max: 60 },
  cb_person_cred_hist_length: { label: "Credit history", int: true, min: 0, max: 80 },
};
const DEPS = { // fields whose check depends on the key field
  person_age: ["person_emp_length", "cb_person_cred_hist_length"],
  person_income: ["loan_amnt"],
};
const touched = new Set();
const FIELDS = [...form.elements].filter((el) => el.name && !el.readOnly);
const num = (name) => {
  const v = form.elements[name].value.trim();
  return v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
};
const fmt = (n) => Number(n).toLocaleString("en-US");

// one message slot under every field
FIELDS.forEach((el) => {
  const m = document.createElement("small");
  m.className = "msg"; m.id = `m-${el.name}`;
  el.closest("label").appendChild(m);
  el.setAttribute("aria-describedby", m.id);
});

function check(name) {
  const el = form.elements[name], v = el.value.trim(), r = RULES[name];
  if (el.tagName === "SELECT") return v ? {} : { error: "Please choose an option." };
  if (!r) return {};
  if (el.validity.badInput || (v !== "" && !Number.isFinite(Number(v)))) return { error: "Enter a valid number." };
  if (v === "") return { error: "This field is required." };
  const n = Number(v);
  if (r.int && !Number.isInteger(n)) return { error: "Use a whole number." };
  if (n < 0) return { error: `${r.label} can't be negative.` };
  if (n < r.min) return { error: `${r.label} must be at least ${fmt(r.min)}.` };
  if (n > r.max) return { error: `${r.label} must be ${fmt(r.max)} or less.` };

  const age = num("person_age");
  const ageOk = age !== null && Number.isInteger(age) && age >= 18 && age <= 100;
  if (name === "person_emp_length" && ageOk && n > age - 14)
    return { error: `Employment can't exceed ${age - 14} yrs for someone aged ${age} (work starts at 14 or later).` };
  if (name === "cb_person_cred_hist_length" && ageOk && n > age - 18)
    return { error: `Credit history can't exceed ${age - 18} yrs for someone aged ${age}.` };

  if (name === "loan_amnt") {
    const inc = num("person_income");
    if (inc > 0 && n / inc > 1) return { warn: "This loan is larger than the yearly income. Results may be unreliable." };
  }
  if (name === "loan_int_rate" && n > 30) return { warn: "Unusually high rate. Results may be unreliable." };
  return {};
}

function setState(el, s) {
  const m = $(`#m-${el.name}`);
  el.classList.toggle("bad", !!s.error);
  el.classList.toggle("warn", !!s.warn);
  el.setAttribute("aria-invalid", s.error ? "true" : "false");
  if (m) { m.textContent = s.error || s.warn || ""; m.className = "msg" + (s.warn && !s.error ? " is-warn" : ""); }
}
const run = (name) => { const s = check(name); setState(form.elements[name], s); return s; };

function validateAll() {
  let first = null, count = 0;
  FIELDS.forEach((el) => {
    touched.add(el.name);
    if (run(el.name).error) { count++; first = first || el; }
  });
  return first ? { el: first, count } : null;
}

function resetValidation() {
  touched.clear(); err.hidden = true;
  FIELDS.forEach((el) => setState(el, {}));
}

function syncPercent() {
  const a = num("loan_amnt"), i = num("person_income");
  form.elements.loan_percent_income.value = a > 0 && i > 0 ? (a / i).toFixed(2) : "";
}

form.addEventListener("input", (e) => {
  const n = e.target.name;
  if (!n) return;
  if (n === "loan_amnt" || n === "person_income") syncPercent();
  [n, ...(DEPS[n] || [])].forEach((k) => touched.has(k) && run(k));
});
form.addEventListener("focusout", (e) => {
  const n = e.target.name;
  if (n && form.elements[n] && !form.elements[n].readOnly) { touched.add(n); run(n); }
});

$("#sample").addEventListener("click", () => {
  Object.entries({
    person_age: 27, person_income: 55000, person_home_ownership: "RENT", person_emp_length: 3,
    loan_intent: "EDUCATION", loan_grade: "C", loan_amnt: 15000, loan_int_rate: 13.2,
    cb_person_default_on_file: "N", cb_person_cred_hist_length: 4,
  }).forEach(([k, v]) => (form.elements[k].value = v));
  syncPercent();
  resetValidation();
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
  if (btn.classList.contains("loading")) return;
  err.hidden = true;
  syncPercent();
  const bad = validateAll();
  if (bad) {
    err.textContent = `Please fix ${bad.count} highlighted field${bad.count > 1 ? "s" : ""} and try again.`;
    err.hidden = false;
    bad.el.focus();
    return;
  }
  const body = {};
  new FormData(form).forEach((v, k) => {
    body[k] = INTS.includes(k) ? parseInt(v, 10) : NUMS.includes(k) ? parseFloat(v) : v;
  });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000); // free-tier servers can take a while to wake
  btn.classList.add("loading");
  try {
    const res = await fetch("/predict", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: ctrl.signal,
    });
    if (!res.ok) {
      let detail = null;
      try { detail = (await res.json()).detail; } catch (_) {}
      if (res.status === 422 && Array.isArray(detail)) {
        detail.forEach((d) => {
          const f = d.loc && d.loc[d.loc.length - 1];
          if (form.elements[f]) setState(form.elements[f], { error: d.msg });
        });
        throw new Error("The server rejected some values. Check the highlighted fields.");
      }
      throw new Error(res.status >= 500 ? "The server hit an error. Please try again in a moment." : `Request failed (${res.status}).`);
    }
    let data;
    try { data = await res.json(); } catch (_) { throw new Error("The server sent an unreadable response."); }
    if (typeof data.default_probability !== "number" || !Number.isFinite(data.default_probability))
      throw new Error("The server sent an unexpected response.");
    showResult(data);
  } catch (x) {
    err.textContent =
      x.name === "AbortError" ? "The server took too long to respond. It may be waking up, so try again." :
      x instanceof TypeError ? "Can't reach the server. Check your connection and try again." : x.message;
    err.hidden = false;
  } finally {
    clearTimeout(timer);
    btn.classList.remove("loading");
  }
});