from __future__ import annotations

import csv
import json
from contextlib import asynccontextmanager
from io import StringIO
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from scipy.optimize import minimize_scalar
from starlette.concurrency import run_in_threadpool

from backend.reports import create_pdf_report
from backend.schemas import SaveExperimentRequest, SimulationConfig, SweepRequest
from backend.simulation import MODEL_ID, estimate_coupling, run_simulation, run_sweep
from backend.store import (
    create_experiment,
    get_experiment,
    initialize_database,
    list_experiments,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    yield


app = FastAPI(
    title="WPT-PFC Project",
    description="Reduced-order wireless EV charging engineering simulator.",
    version=MODEL_ID,
    lifespan=lifespan,
)
FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
RESEARCH_DIR = Path(__file__).resolve().parents[1] / "research"
if (FRONTEND_DIST / "assets").exists():
    app.mount(
        "/assets",
        StaticFiles(directory=FRONTEND_DIST / "assets"),
        name="assets",
    )
if RESEARCH_DIR.exists():
    app.mount(
        "/research",
        StaticFiles(directory=RESEARCH_DIR),
        name="research",
    )


@app.get("/api/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "model_id": MODEL_ID,
        "model_class": "reduced-order fundamental-frequency equivalent",
    }


@app.get("/api/validation")
def validation_boundary() -> dict[str, Any]:
    return {
        "selected_direction": "single-stage integrated PFC-WPT",
        "model_id": MODEL_ID,
        "averaged_equivalent_available": True,
        "topology_specific_switching_available": False,
        "ngspice_available": False,
        "physical_validation": False,
        "reason": (
            "The available primary-source abstract does not provide the circuit "
            "figure and switching-state derivation needed for a topology-faithful "
            "switched model."
        ),
        "required_evidence": (
            "Verified primary circuit, operating modes, switch functions, and "
            "state equations."
        ),
        "coupling_model": "uncalibrated dipole-style geometry estimate",
    }


@app.post("/api/simulate")
def simulate(config: SimulationConfig) -> dict[str, Any]:
    return run_simulation(config)


@app.post("/api/sweep")
def sweep(request: SweepRequest) -> dict[str, Any]:
    return run_sweep(
        request.config,
        request.axis,
        request.start,
        request.stop,
        request.points,
    )


@app.post("/api/optimize")
def optimize(config: SimulationConfig) -> dict[str, Any]:
    lower = max(30_000, config.resonant_frequency_hz * 0.7)
    upper = min(200_000, config.resonant_frequency_hz * 1.3)

    def objective(frequency_hz: float) -> float:
        trial = config.model_copy(update={"operating_frequency_hz": frequency_hz})
        return -float(run_simulation(trial)["metrics"]["wireless_link_efficiency"])

    result = minimize_scalar(
        objective,
        bounds=(lower, upper),
        method="bounded",
        options={"xatol": 1.0, "maxiter": 80},
    )
    best_config = config.model_copy(
        update={"operating_frequency_hz": float(result.x)}
    )
    return {
        "objective": "maximize modelled SS-link efficiency over frequency",
        "frequency_hz": float(result.x),
        "optimizer_success": bool(result.success),
        "simulation": run_simulation(best_config),
    }


EXPERIMENTS: list[dict[str, Any]] = [
    {"slug": "input-voltage-sag", "name": "Input voltage sag", "description": "Evaluate a 10% simulated AC voltage sag.", "overrides": {"voltage_sag_percent": 10}},
    {"slug": "pfc-current-tracking", "name": "PFC current tracking", "description": "Compare tracking with a 500 Hz current-loop bandwidth.", "overrides": {"current_loop_bandwidth_hz": 500}},
    {"slug": "power-quality-bandwidth", "name": "PFC bandwidth response", "description": "Evaluate input waveform quality at a 300 Hz loop bandwidth.", "overrides": {"current_loop_bandwidth_hz": 300}},
    {"slug": "power-rating-250w", "name": "250 W operating point", "description": "Evaluate the 250 W nominal profile.", "overrides": {"nominal_power_w": 250}},
    {"slug": "power-rating-1000w", "name": "1000 W operating point", "description": "Evaluate the 1000 W nominal profile.", "overrides": {"nominal_power_w": 1000}},
    {"slug": "frequency-detuning", "name": "Resonance frequency detuning", "description": "Evaluate operation at 80 kHz with compensation tuned at the configured resonance.", "overrides": {"operating_frequency_hz": 80_000}},
    {"slug": "coil-inductance-variation", "name": "Coil inductance variation", "description": "Increase the primary coil inductance by 15%.", "overrides": {"primary_inductance_h": 230e-6}},
    {"slug": "weak-coupling", "name": "Weak coupling", "description": "Evaluate a reduced reference coupling coefficient.", "overrides": {"coupling_at_reference": 0.12}},
    {"slug": "air-gap-variation", "name": "Air-gap variation", "description": "Increase the coil gap to 200 mm.", "overrides": {"air_gap_mm": 200}},
    {"slug": "lateral-misalignment", "name": "Lateral coil misalignment", "description": "Offset coils laterally by 80 mm.", "overrides": {"lateral_misalignment_mm": 80}},
    {"slug": "angular-misalignment", "name": "Angular coil misalignment", "description": "Tilt the receiver coil by 15 degrees.", "overrides": {"angular_misalignment_deg": 15}},
    {"slug": "battery-cv-transition", "name": "Battery CV transition", "description": "Start at 96% SOC to observe current taper.", "overrides": {"battery_initial_soc": 0.96}},
    {"slug": "load-step-profile", "name": "High-power demand", "description": "Evaluate the 1000 W load limit.", "overrides": {"nominal_power_w": 1000, "battery_cc_current_a": 18}},
    {"slug": "coil-loss-sensitivity", "name": "Coil resistance sensitivity", "description": "Increase both coil resistances for loss sensitivity.", "overrides": {"primary_resistance_ohm": 0.35, "secondary_resistance_ohm": 0.35}},
    {"slug": "integrated-vs-two-stage", "name": "Single-stage vs two-stage comparison", "description": "Unavailable: no topology-matched two-stage comparison model is implemented.", "overrides": {}, "available": False},
]


@app.get("/api/experiments/catalog")
def experiment_catalog() -> list[dict[str, Any]]:
    return EXPERIMENTS


@app.post("/api/experiments")
def save_experiment(request: SaveExperimentRequest) -> dict[str, Any]:
    result = run_simulation(request.config)
    experiment = create_experiment(
        request.name,
        MODEL_ID,
        request.config.model_dump_json(),
        json.dumps(result, separators=(",", ":")),
    )
    return _experiment_summary(experiment, result)


@app.post("/api/experiments/run/{slug}")
def run_named_experiment(slug: str, config: SimulationConfig) -> dict[str, Any]:
    experiment_template = next(
        (item for item in EXPERIMENTS if item["slug"] == slug), None
    )
    if experiment_template is None:
        raise HTTPException(status_code=404, detail="Experiment template not found")
    if not experiment_template.get("available", True):
        raise HTTPException(
            status_code=409,
            detail=experiment_template["description"],
        )
    updated = config.model_copy(update=experiment_template["overrides"])
    result = run_simulation(updated)
    experiment = create_experiment(
        experiment_template["name"],
        MODEL_ID,
        updated.model_dump_json(),
        json.dumps(result, separators=(",", ":")),
    )
    return _experiment_summary(experiment, result)


def _experiment_summary(experiment: Any, result: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": experiment.id,
        "name": experiment.name,
        "created_at": experiment.created_at.isoformat(),
        "model_id": experiment.model_id,
        "metrics": result["metrics"],
        "result": result,
    }


@app.get("/api/experiments")
def experiments() -> list[dict[str, Any]]:
    return [
        {
            "id": item.id,
            "name": item.name,
            "created_at": item.created_at.isoformat(),
            "model_id": item.model_id,
        }
        for item in list_experiments()
    ]


@app.get("/api/experiments/{experiment_id}")
def experiment_detail(experiment_id: int) -> dict[str, Any]:
    item = get_experiment(experiment_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return json.loads(item.result_json)


@app.get("/api/experiments/{experiment_id}/csv")
def experiment_csv(experiment_id: int) -> StreamingResponse:
    item = get_experiment(experiment_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Experiment not found")
    result = json.loads(item.result_json)
    stream = StringIO()
    writer = csv.writer(stream)
    writer.writerow(["time_s", "ac_voltage_v", "ac_current_a", "current_reference_a"])
    waveforms = result["waveforms"]
    writer.writerows(
        zip(
            waveforms["ac_time_s"],
            waveforms["ac_voltage_v"],
            waveforms["ac_current_a"],
            waveforms["ac_current_reference_a"],
        )
    )
    stream.seek(0)
    return StreamingResponse(
        iter([stream.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="experiment-{item.id}.csv"'},
    )


@app.get("/api/experiments/{experiment_id}/report")
def experiment_report(experiment_id: int) -> Response:
    item = get_experiment(experiment_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Experiment not found")
    pdf = create_pdf_report(item.name, json.loads(item.result_json))
    return Response(
        content=pdf.getvalue(),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="wpt-report-{item.id}.pdf"'
        },
    )


@app.websocket("/ws/simulate")
async def websocket_simulate(websocket: WebSocket) -> None:
    await websocket.accept()
    try:
        config = SimulationConfig.model_validate_json(await websocket.receive_text())
        result = await run_in_threadpool(run_simulation, config)
        waveforms = result["waveforms"]
        length = len(waveforms["ac_time_s"])
        stride = max(1, length // 100)
        for index in range(0, length, stride):
            await websocket.send_json(
                {
                    "type": "sample",
                    "time_s": waveforms["ac_time_s"][index],
                    "voltage_v": waveforms["ac_voltage_v"][index],
                    "current_a": waveforms["ac_current_a"][index],
                }
            )
        await websocket.send_json({"type": "complete", "result": result})
    except WebSocketDisconnect:
        return
    except Exception as exc:
        await websocket.send_json({"type": "error", "message": str(exc)})
        await websocket.close(code=1011)


@app.get("/", include_in_schema=False)
def frontend_root() -> Response:
    index = FRONTEND_DIST / "index.html"
    if index.exists():
        return FileResponse(index)
    return Response(
        "Frontend build not found. Run the Vite build or open /docs for the API.",
        media_type="text/plain",
        status_code=503,
    )


@app.get("/{path:path}", include_in_schema=False)
def frontend_fallback(path: str) -> Response:
    if path.startswith("api/") or path.startswith("ws/"):
        raise HTTPException(status_code=404, detail="Not found")
    file_path = (FRONTEND_DIST / path).resolve()
    if FRONTEND_DIST.resolve() in file_path.parents and file_path.is_file():
        return FileResponse(file_path)
    index = FRONTEND_DIST / "index.html"
    if index.exists():
        return FileResponse(index)
    raise HTTPException(status_code=404, detail="Not found")
