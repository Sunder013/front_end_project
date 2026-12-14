# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
"""Deterministic synthetic monitoring model; no attack-identification claims."""
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.metrics import confusion_matrix, precision_score, recall_score

FEATURES = ['request_rate', 'latency_ms', 'error_rate', 'failed_logins']
BASELINE = {'request_rate': [40, 115], 'latency_ms': [70, 205], 'error_rate': [0, 3], 'failed_logins': [0, 7]}
DISCLAIMER = 'Trained and evaluated on synthetic data only. An anomaly is not proof of an attack. Deviations are descriptive, not causal feature attributions.'

def normal(rng, n):
    return np.maximum(0, rng.normal([75, 130, 1, 2], [13, 24, .5, 1.5], (n, 4)))

class Detector:
    def __init__(self):
        train = normal(np.random.default_rng(42), 2400)
        self.model = IsolationForest(n_estimators=160, contamination=.025, random_state=42, n_jobs=1).fit(self.transform(train))
        rng = np.random.default_rng(751)
        clean = normal(rng, 500)
        bad = normal(rng, 450)
        bad[:150, 0] = rng.uniform(500, 1300, 150)
        bad[150:300, 1:3] = rng.uniform([900, 15], [2300, 40], (150, 2))
        bad[300:, 3] = rng.uniform(70, 170, 150)
        data = np.concatenate([clean, bad]); y = np.concatenate([np.zeros(500), np.ones(450)])
        predicted = (self.model.predict(self.transform(data)) == -1) | (data[:, 3] >= 25)
        self.validation = {'samples': 950, 'training_samples': 2400, 'seed': 42, 'test_seed': 751,
            'confusion_matrix': confusion_matrix(y, predicted).tolist(),
            'precision': float(precision_score(y, predicted, zero_division=0)),
            'recall': float(recall_score(y, predicted)),
            'false_alert_rate': float(predicted[:500].mean()),
            'scope': 'Held-out synthetic baseline and three separated anomaly distributions; includes transparent failed-login rule.'}

    @staticmethod
    def transform(data):
        data = np.asarray(data, dtype=float)
        z = np.abs((data - np.array([75, 130, 1, 2])) / np.array([13, 24, .5, 1.5]))
        return np.column_stack([data, z.max(axis=1), z.mean(axis=1)])

    def is_anomaly(self, row):
        return bool(self.model.predict(self.transform([row]))[0] == -1 or row[3] >= 25)

    def predict(self, values):
        row = [values[f] for f in FEATURES]
        raw = float(self.model.decision_function(self.transform([row]))[0])
        anomaly = raw < 0 or values['failed_logins'] >= 25
        deviations = [{'feature': f, 'observed': values[f], 'expected_min': BASELINE[f][0], 'expected_max': BASELINE[f][1]}
                      for f in FEATURES if not BASELINE[f][0] <= values[f] <= BASELINE[f][1]]
        severity = 'high' if values['failed_logins'] >= 50 or values['error_rate'] >= 20 or values['request_rate'] >= 800 else ('medium' if anomaly else 'low')
        recommendation = ('Enable simulated account protection' if values['failed_logins'] >= 25 else
                          'Apply simulated rate limit' if values['request_rate'] > 200 else
                          'Investigate simulated endpoint latency' if anomaly else 'Continue monitoring')
        return {'prediction': 'anomaly' if anomaly else 'normal', 'anomaly_score': round(float(np.clip(.5 - raw, 0, 1)), 4),
                'raw_score': round(raw, 6), 'threshold': 0, 'score_direction': 'raw_score below zero indicates ML anomaly; higher anomaly_score is more unusual',
                'ml_prediction': 'anomaly' if raw < 0 else 'normal', 'failed_login_rule_triggered': values['failed_logins'] >= 25,
                'deviations': deviations, 'severity': severity, 'recommendation': recommendation, 'disclaimer': DISCLAIMER}

    def info(self):
        return {'name': 'IsolationForest', 'features': FEATURES, 'engineered_features': ['maximum absolute baseline z-score', 'mean absolute baseline z-score'], 'baseline': BASELINE, 'validation': self.validation, 'disclaimer': DISCLAIMER}


