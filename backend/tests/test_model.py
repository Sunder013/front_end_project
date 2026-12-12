"""Executable real ML tests independent of the API server."""
import pytest
from app.ml import Detector

@pytest.fixture(scope='module')
def detector(): return Detector()

def test_baseline_is_not_anomaly(detector):
    result=detector.predict({'request_rate':75,'latency_ms':130,'error_rate':1,'failed_logins':2})
    assert result['prediction']=='normal'
    assert result['ml_prediction']=='normal'

@pytest.mark.parametrize('override',[{'request_rate':920},{'latency_ms':1850,'error_rate':31},{'failed_logins':110}])
def test_separate_demo_scenarios_are_detected(detector,override):
    result=detector.predict({'request_rate':75,'latency_ms':130,'error_rate':1,'failed_logins':2,**override})
    assert result['ml_prediction']=='anomaly'
    assert result['prediction']=='anomaly'
    assert result['raw_score']<result['threshold']
    assert result['deviations']
    assert 'not proof of an attack' in result['disclaimer']

def test_held_out_evaluation_is_complete_and_reproducible(detector):
    validation=detector.validation
    assert sum(map(sum,validation['confusion_matrix']))==950
    assert validation['samples']==950
    assert validation['test_seed']!=validation['seed']
    assert validation['precision']>.9
    assert validation['recall']>.9
    assert validation['false_alert_rate']<.05
    assert Detector().validation==validation
