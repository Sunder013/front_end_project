# Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
"""Review the current simulator reading for a previously denied response."""
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException


MAX_READING_AGE = timedelta(minutes=5)
SCENARIO_FEATURES = {
    'traffic_spike': {'request_rate'},
    'slow_endpoint': {'latency_ms', 'error_rate'},
    'failed_logins': {'failed_logins'},
}


def require_denied(incident):
    if not incident:
        raise HTTPException(404, 'Incident not found')
    if incident['status'] != 'denied':
        raise HTTPException(409, 'Only a denied incident can be re-verified')


def assess(incident, denial, reading, detector):
    require_denied(incident)
    if not denial:
        raise HTTPException(409, 'This incident has no recorded denial')
    checked = datetime.now(timezone.utc)
    result = {
        'incident_id': incident['id'],
        'denial_id': denial['id'],
        'checked_at': checked.isoformat(),
        'reading': reading,
        'status': 'unavailable',
    }
    if not reading:
        return result
    sampled = datetime.fromisoformat(reading['timestamp'])
    first_sample = datetime.fromisoformat(
        incident.get('metrics', {}).get('timestamp') or incident['timestamp']
    )
    if not max(first_sample, checked - MAX_READING_AGE) <= sampled <= checked:
        return result
    prediction = detector.predict(reading)
    relevant = any(
        item['feature'] in SCENARIO_FEATURES[incident['scenario']]
        and item['observed'] > item['expected_max']
        for item in prediction['deviations']
    )
    result['status'] = 'active' if prediction['prediction'] == 'anomaly' and relevant else 'normal'
    return result


def require_current_active(review, request):
    if (
        review['status'] != 'active'
        or review['reading']['id'] != str(request.reading_id)
        or review['denial_id'] != str(request.denial_id)
    ):
        raise HTTPException(409, 'The incident or reading changed. Re-verify the incident before requesting approval.')
