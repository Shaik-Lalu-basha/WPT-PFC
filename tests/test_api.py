from fastapi.testclient import TestClient

from backend.main import app


def test_health_and_validation_boundary() -> None:
    with TestClient(app) as client:
        health = client.get("/api/health")
        validation = client.get("/api/validation")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert validation.json()["topology_specific_switching_available"] is False
    assert validation.json()["physical_validation"] is False


def test_simulation_rejects_invalid_input() -> None:
    with TestClient(app) as client:
        response = client.post(
            "/api/simulate",
            json={"nominal_power_w": 500, "air_gap_mm": 0},
        )
    assert response.status_code == 422


def test_experiment_catalog_contains_supported_and_unavailable_scenarios() -> None:
    with TestClient(app) as client:
        response = client.get("/api/experiments/catalog")
    assert response.status_code == 200
    catalog = response.json()
    assert len(catalog) == 15
    assert any(item.get("available") is False for item in catalog)


def test_saved_experiment_supports_csv_and_pdf_exports() -> None:
    config = {
        "nominal_power_w": 250,
        "battery_samples": 30,
        "waveform_cycles": 2,
        "waveform_samples_per_cycle": 128,
    }
    with TestClient(app) as client:
        saved = client.post(
            "/api/experiments",
            json={"name": "API export check", "config": config},
        )
        assert saved.status_code == 200
        experiment_id = saved.json()["id"]
        csv_response = client.get(f"/api/experiments/{experiment_id}/csv")
        pdf_response = client.get(f"/api/experiments/{experiment_id}/report")

    assert csv_response.status_code == 200
    assert csv_response.text.startswith("time_s,ac_voltage_v")
    assert pdf_response.status_code == 200
    assert pdf_response.content.startswith(b"%PDF")

