# Credit Risk Predictor

FastAPI service that serves a credit-risk model, plus a single-page frontend (HTML, CSS, JS) served from the same app.

## Project layout
```
main.py                 FastAPI app (API + static frontend)
credit_risk_model.pkl   calibrated model, gives the probability (commit it!)
xgb_pipeline.pkl        uncalibrated XGBoost pipeline, used for SHAP (commit it!)
best_threshold.pkl      decision threshold (commit it!)
static/                 index.html, style.css, app.js
requirements.txt
render.yaml             Render blueprint
.python-version         Python version for Render
```

## Run locally
```bash
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```
Open http://localhost:8000 (API docs at `/docs`).

## API
`POST /predict` with the 11 loan fields returns `default_probability`, `default_prediction`, `threshold`, `Result`.
`GET /health` returns `{"status": "ok"}`.

## Deploy on Render
1. Push the repo (with both `.pkl` files) to GitHub.
2. Render dashboard: New > Blueprint, pick the repo. `render.yaml` configures everything.
   Or create a Web Service manually:
   - Build command: `pip install -r requirements.txt`
   - Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - Env var: `PYTHON_VERSION=3.11.9`
3. Pin `scikit-learn` in `requirements.txt` to the training version, or the model may fail to load.

The free tier sleeps when idle, so the first request can take around 30-50 seconds.

## Explainability (SHAP)
`/predict` also returns `explanation.factors`: one SHAP contribution per input (one-hot columns are summed back to the original field),
sorted by influence. `shap > 0` raises default risk, `< 0` lowers it. If `xgb_pipeline.pkl` is missing the API still works and the explanation panel is hidden.

## Notes
- `loan_percent_income` is computed in the browser as loan amount / income.
- Category values must match the training data: home ownership `RENT/OWN/MORTGAGE/OTHER`, grade `A-G`, default on file `Y/N`.
