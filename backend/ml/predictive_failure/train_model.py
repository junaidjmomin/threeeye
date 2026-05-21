"""
Predictive Failure — LightGBM Model Trainer.

Trains a multiclass LightGBM classifier on the synthetic vendor dataset
and saves the model as vendor_failure_model.pkl.

Run this script ONCE to pre-train and commit the model:
  cd backend
  python -m ml.predictive_failure.train_model

The trained model is then loaded at API startup by predictor.py.
This avoids any training delay during the hackathon demo.

Output:
  ml/predictive_failure/vendor_failure_model.pkl
  ml/predictive_failure/synthetic_vendor_dataset.csv (if not already present)
"""

import os
import pickle

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split

from ml.predictive_failure.feature_engineering import LABEL_MAP, prepare_training_data
from ml.predictive_failure.generate_synthetic_vendor_data import (
    OUTPUT_CSV,
    generate_dataset,
)

MODEL_PATH = os.path.join(os.path.dirname(__file__), "vendor_failure_model.pkl")


def train_and_save() -> lgb.LGBMClassifier:
    """
    Full training pipeline:
    1. Generate (or load) synthetic dataset
    2. Engineer features
    3. Train LightGBM classifier
    4. Evaluate + print classification report
    5. Save model pkl

    Returns:
        Trained LGBMClassifier instance
    """
    # Step 1: Load or generate dataset
    if os.path.exists(OUTPUT_CSV):
        print(f"Loading existing dataset from {OUTPUT_CSV}")
        df = pd.read_csv(OUTPUT_CSV)
    else:
        print("Generating synthetic vendor dataset...")
        df = generate_dataset()
        df.to_csv(OUTPUT_CSV, index=False)
        print(f"Dataset saved to {OUTPUT_CSV}")

    print(f"\nDataset shape: {df.shape}")
    print(f"Label distribution:\n{df['final_risk_label'].value_counts()}\n")

    # Step 2: Feature engineering
    X, y = prepare_training_data(df)

    # Step 3: Train/test split (80/20, stratified)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y,
        test_size=0.2,
        random_state=42,
        stratify=y,
    )

    print(f"Training set: {len(X_train)} samples | Test set: {len(X_test)} samples")

    # Step 4: Train LightGBM classifier
    # Configuration is tuned for this 4-class, ~500-sample dataset
    model = lgb.LGBMClassifier(
        n_estimators=200,
        num_leaves=31,
        learning_rate=0.05,
        max_depth=6,
        min_child_samples=10,
        subsample=0.8,
        colsample_bytree=0.8,
        reg_alpha=0.1,
        reg_lambda=0.1,
        class_weight="balanced",   # handles label imbalance
        objective="multiclass",
        num_class=4,
        metric="multi_logloss",
        random_state=42,
        verbose=-1,                # suppress LightGBM output during training
    )

    model.fit(
        X_train,
        y_train,
        eval_set=[(X_test, y_test)],
        callbacks=[lgb.early_stopping(20, verbose=False)],
    )

    # Step 5: Evaluate
    y_pred = model.predict(X_test)
    label_names = ["STABLE", "WATCH", "HIGH", "CRITICAL"]
    # Only report on classes that actually appear in the test set
    present_classes = sorted(set(y_test) | set(y_pred))
    present_names = [label_names[c] for c in present_classes]
    print("\n=== Classification Report ===")
    print(classification_report(y_test, y_pred, labels=present_classes, target_names=present_names))

    # Feature importance for demo explainability
    print("=== Top Feature Importances ===")
    from ml.predictive_failure.feature_engineering import FEATURE_COLUMNS
    importances = dict(zip(FEATURE_COLUMNS, model.feature_importances_))
    for feat, imp in sorted(importances.items(), key=lambda x: -x[1])[:5]:
        print(f"  {feat}: {imp}")

    # Step 6: Save model
    with open(MODEL_PATH, "wb") as f:
        pickle.dump(model, f)
    print(f"\nModel saved to: {MODEL_PATH}")

    return model


if __name__ == "__main__":
    train_and_save()
