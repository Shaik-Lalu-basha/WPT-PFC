import math

import pytest

from backend.schemas import SimulationConfig
from backend.simulation import (
    estimate_coupling,
    run_simulation,
    series_capacitance,
)


def test_series_compensation_calculates_target_resonance() -> None:
    inductance = 200e-6
    frequency = 85_000
    capacitance = series_capacitance(inductance, frequency)
    calculated_frequency = 1 / (2 * math.pi * math.sqrt(inductance * capacitance))
    assert calculated_frequency == pytest.approx(frequency, rel=1e-12)


def test_geometry_estimate_decreases_with_gap_and_offset() -> None:
    aligned = SimulationConfig()
    large_gap = aligned.model_copy(update={"air_gap_mm": 250})
    offset = aligned.model_copy(update={"lateral_misalignment_mm": 100})
    assert estimate_coupling(aligned) > estimate_coupling(large_gap)
    assert estimate_coupling(aligned) > estimate_coupling(offset)


@pytest.mark.parametrize("power", [250, 500, 1000])
def test_power_balance_and_battery_limits(power: int) -> None:
    result = run_simulation(
        SimulationConfig(nominal_power_w=power, battery_samples=80)
    )
    metrics = result["metrics"]
    assert metrics["power_balance_relative_percent"] < 1e-6
    assert metrics["grid_active_power_w"] >= 0
    assert 0 <= metrics["power_factor"] <= 1
    assert 0 <= metrics["battery_soc"] <= 1
    assert metrics["battery_current_a"] <= (
        power / max(metrics["battery_voltage_v"], 1e-9) + 1e-8
    )


def test_air_gap_changes_coupling_and_transfer() -> None:
    close = run_simulation(
        SimulationConfig(
            nominal_power_w=1000,
            air_gap_mm=120,
            equivalent_drive_limit_rms_v=80,
            battery_samples=40,
        )
    )
    far = run_simulation(
        SimulationConfig(
            nominal_power_w=1000,
            air_gap_mm=350,
            equivalent_drive_limit_rms_v=80,
            battery_samples=40,
        )
    )
    assert far["metrics"]["estimated_coupling"] < close["metrics"]["estimated_coupling"]
    assert far["metrics"]["wireless_received_power_w"] != pytest.approx(
        close["metrics"]["wireless_received_power_w"]
    )


def test_zero_coupling_transfers_no_battery_power() -> None:
    result = run_simulation(
        SimulationConfig(coupling_at_reference=0, battery_samples=40)
    )
    assert result["metrics"]["wireless_received_power_w"] == pytest.approx(0)
    assert result["metrics"]["battery_current_a"] == pytest.approx(0)


def test_high_soc_enters_cv_and_tapers_current() -> None:
    result = run_simulation(
        SimulationConfig(
            battery_initial_soc=0.99,
            battery_samples=40,
            simulation_duration_s=60,
        )
    )
    assert result["metrics"]["battery_mode"] in {"CV", "power-limited"}
    assert result["metrics"]["battery_current_a"] < 2


def test_waveform_arrays_are_backend_generated_and_consistent() -> None:
    result = run_simulation(SimulationConfig(battery_samples=40))
    waveforms = result["waveforms"]
    assert len(waveforms["ac_time_s"]) == 6 * 256
    assert len(waveforms["ac_current_a"]) == len(waveforms["ac_voltage_v"])
    assert result["metrics"]["current_thd_percent"] >= 0

