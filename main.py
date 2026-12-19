from fastapi import FastAPI
from pydantic import BaseModel
import pandas as pd
import joblib
from contextlib import asynccontextmanager
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path
import logging
import numpy as np

STATIC_DIR = Path(__file__).parent / "static"
log = logging.getLogger("uvicorn.error")

CAT_FIELDS = ["person_home_ownership", "loan_intent", "loan_grade", "cb_person_default_on_file"]

ml_model = {} #{"model":"credit_risk_model.pkl"}


def load_explainer():
    """Load the uncalibrated XGBoost pipeline used for SHAP explanations.
    If anything fails, predictions still work and explanations are skipped."""
    try:
        pipe = joblib.load('xgb_pipeline.pkl')
        clf = pipe.named_steps['classifier']
        ml_model['xgb_pipeline'] = pipe
        try:
            import shap
            ml_model['explainer'] = shap.TreeExplainer(clf)
        except Exception as e:  # shap missing / incompatible -> use XGBoost's built-in TreeSHAP
            log.warning("shap.TreeExplainer unavailable (%s); using XGBoost pred_contribs", e)
            ml_model['explainer'] = None
    except Exception as e:
        log.warning("Explanations disabled: %s", e)
        ml_model.pop('xgb_pipeline', None)


def explain(input_df, top_n=None):
    """SHAP values for one applicant, summed back to the 11 original inputs."""
    pipe = ml_model.get('xgb_pipeline')
    if pipe is None:
        return None
    try:
        transformer = pipe.named_steps['transformer']
        X = transformer.transform(input_df)
        if hasattr(X, "toarray"):
            X = X.toarray()
        X = np.asarray(X, dtype=float)
        names = transformer.get_feature_names_out()

        explainer = ml_model.get('explainer')
        if explainer is not None:
            sv = explainer.shap_values(X)
            if isinstance(sv, list):
                sv = sv[-1]
            sv = np.asarray(sv)
            if sv.ndim == 3:
                sv = sv[..., -1]
            sv = sv[0]
        else:
            import xgboost as xgb
            booster = pipe.named_steps['classifier'].get_booster()
            sv = booster.predict(xgb.DMatrix(X), pred_contribs=True)[0][:-1]

        row = input_df.iloc[0].to_dict()
        grouped = {}
        for name, val in zip(names, sv):
            col = name.split('__', 1)[1]
            if col not in row:  # one-hot column -> original categorical input
                col = next(c for c in CAT_FIELDS if col.startswith(c + '_'))
            grouped[col] = grouped.get(col, 0.0) + float(val)

        total = sum(abs(v) for v in grouped.values()) or 1.0
        factors = [
            {
                "feature": k,
                "value": row[k],
                "shap": round(v, 4),
                "share": round(abs(v) / total * 100, 1),
                "direction": "increases" if v > 0 else "decreases",
            }
            for k, v in sorted(grouped.items(), key=lambda kv: -abs(kv[1]))
        ]
        return {"method": "SHAP (TreeExplainer, XGBoost log-odds)", "factors": factors[:top_n]}
    except Exception as e:
        log.warning("Explanation failed: %s", e)
        return None



@asynccontextmanager
async def lifespan(app: FastAPI):
    ml_model['model'] = joblib.load('credit_risk_model.pkl')
    ml_model['threshold'] = joblib.load('best_threshold.pkl')
    load_explainer()

    yield

    ml_model.clear()

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


#The only columns that user will see and provide inputs.
class LoanApplication(BaseModel): #Pydantic Model (Validation)
    person_age: int
    person_income: float
    person_home_ownership: str
    person_emp_length: float
    loan_intent: str
    loan_grade: str
    loan_amnt: float
    loan_int_rate: float
    loan_percent_income: float
    cb_person_default_on_file: str
    cb_person_cred_hist_length: int



@app.post('/predict')
def predict(data : LoanApplication):
    input_df = pd.DataFrame([data.dict()])

    probability = float(ml_model['model'].predict_proba(input_df)[:, 1][0])

    prediction = int(probability >= ml_model["threshold"])

    return {
        "default_probability": probability,
        "default_prediction": prediction,
        "threshold": float(ml_model["threshold"]),
        "Result": "High Risk" if prediction == 1 else "Low Risk",
        "explanation": explain(input_df),
    }


@app.get('/health')
def health():
    return {"status": "ok"}


# Must stay LAST so it doesn't shadow the API routes above.
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
