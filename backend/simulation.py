from __future__ import annotations

import math
from typing import Any

import numpy as np

from backend.schemas import SimulationConfig


MODEL_ID = "wpt-pfc-reduced-order-0.1"


def estimate_coupling(config: SimulationConfig) -> float:
    """Uncalibrated dipole-style geometry estimate, not an EM field solution."""
    radius = config.coil_radius_mm / 1000
    gap = config.air_gap_mm / 1000
    reference_gap = config.reference_gap_mm / 1000
    offset = config.lateral_misalignment_mm / 1000
    radius_squared = radius * radius
    axial_ratio = (
        (radius_squared + reference_gap * reference_gap)
        / (radius_squared + gap * gap)
    ) ** 1.5
    offset_factor = math.exp(-0.5 * (offset / radius) ** 2)
    tilt_factor = math.cos(math.radians(config.angular_misalignment_deg))
    return float(
        min(
            0.8,
            max(
                0.0,
                config.coupling_at_reference
                * axial_ratio
                * offset_factor
                * tilt_factor,
            ),
        )
    )


def series_capacitance(inductance_h: float, frequency_hz: float) -> float:
    angular_frequency = 2 * math.pi * frequency_hz
    return 1 / (angular_frequency * angular_frequency * inductance_h)


def solve_ss_link(
    config: SimulationConfig,
    load_resistance_ohm: float,
    primary_voltage_rms_v: float,
    coupling: float,
) -> dict[str, complex | float]:
    """Solve the fundamental-frequency series-series compensated link."""
    frequency = config.operating_frequency_hz
    omega = 2 * math.pi * frequency
    lp = config.primary_inductance_h
    ls = config.secondary_inductance_h
    cp = series_capacitance(lp, config.resonant_frequency_hz)
    cs = series_capacitance(ls, config.resonant_frequency_hz)
    mutual = coupling * math.sqrt(lp * ls)

    z_primary = complex(
        config.primary_resistance_ohm,
        omega * lp - 1 / (omega * cp),
    )
    z_secondary = complex(
        config.secondary_resistance_ohm + load_resistance_ohm,
        omega * ls - 1 / (omega * cs),
    )
    mutual_reactance = 1j * omega * mutual
    matrix = np.asarray(
        [[z_primary, mutual_reactance], [mutual_reactance, z_secondary]],
        dtype=complex,
    )
    currents = np.linalg.solve(
        matrix,
        np.asarray([complex(primary_voltage_rms_v), 0j], dtype=complex),
    )
    primary_current, secondary_current = currents
    input_power = float(
        (complex(primary_voltage_rms_v) * np.conj(primary_current)).real
    )
    load_power = float(abs(secondary_current) ** 2 * load_resistance_ohm)
    primary_loss = float(abs(primary_current) ** 2 * config.primary_resistance_ohm)
    secondary_loss = float(abs(secondary_current) ** 2 * config.secondary_resistance_ohm)
    return {
        "primary_current_rms_a": float(abs(primary_current)),
        "secondary_current_rms_a": float(abs(secondary_current)),
        "primary_power_w": input_power,
        "load_power_w": load_power,
        "coil_copper_loss_w": primary_loss + secondary_loss,
        "primary_loss_w": primary_loss,
        "secondary_loss_w": secondary_loss,
        "mutual_inductance_h": mutual,
        "primary_compensation_f": cp,
        "secondary_compensation_f": cs,
    }


def _battery_command(
    config: SimulationConfig, state_of_charge: float
) -> tuple[float, float, float, str]:
    voltage_rise_per_soc = (
        config.battery_max_charge_voltage_v / config.battery_nominal_voltage_v
        - 0.9
    )
    open_circuit_voltage = config.battery_nominal_voltage_v * (
        0.9 + voltage_rise_per_soc * state_of_charge
    )
    power_limited_current = (
        -open_circuit_voltage
        + math.sqrt(
            open_circuit_voltage**2
            + 4
            * config.battery_internal_resistance_ohm
            * config.nominal_power_w
        )
    ) / (2 * config.battery_internal_resistance_ohm)
    current_limit = min(config.battery_cc_current_a, power_limited_current)
    cv_current = max(
        0.0,
        (config.battery_max_charge_voltage_v - open_circuit_voltage)
        / config.battery_internal_resistance_ohm,
    )
    current_command = min(current_limit, cv_current)
    mode = "CV" if cv_current < current_limit else "CC"
    terminal_voltage = (
        open_circuit_voltage
        + current_command * config.battery_internal_resistance_ohm
    )
    if terminal_voltage > config.battery_max_charge_voltage_v:
        current_command = max(
            0.0,
            (config.battery_max_charge_voltage_v - open_circuit_voltage)
            / config.battery_internal_resistance_ohm,
        )
        terminal_voltage = (
            open_circuit_voltage
            + current_command * config.battery_internal_resistance_ohm
        )
        mode = "CV"
    return open_circuit_voltage, terminal_voltage, current_command, mode


def _battery_profile(config: SimulationConfig, coupling: float) -> dict[str, Any]:
    times = np.linspace(
        0, config.simulation_duration_s, config.battery_samples, dtype=float
    )
    dt = float(times[1] - times[0])
    state_of_charge = config.battery_initial_soc
    soc_values: list[float] = []
    voltage_values: list[float] = []
    current_values: list[float] = []
    power_values: list[float] = []
    mode_values: list[str] = []
    final_link: dict[str, complex | float] | None = None
    final_load_resistance = 1e12
    final_drive_voltage = 0.0
    final_open_circuit_voltage = 0.0
    final_terminal_voltage = 0.0
    final_mode = "idle"

    for _time_s in times:
        open_circuit_voltage, terminal_voltage, command_current, mode = (
            _battery_command(config, state_of_charge)
        )
        terminal_power_command = terminal_voltage * command_current
        load_resistance = (
            terminal_voltage / command_current if command_current > 1e-12 else 1e12
        )
        unit_link = solve_ss_link(config, load_resistance, 1.0, coupling)
        power_per_volt_squared = float(unit_link["load_power_w"])
        if power_per_volt_squared <= 1e-15 or terminal_power_command <= 0:
            drive_voltage = 0.0
            link = solve_ss_link(config, load_resistance, 0.0, coupling)
            charge_current = 0.0
            mode = "idle"
        else:
            requested_drive = math.sqrt(
                terminal_power_command / power_per_volt_squared
            )
            drive_voltage = min(
                requested_drive, config.equivalent_drive_limit_rms_v
            )
            link = solve_ss_link(config, load_resistance, drive_voltage, coupling)
            delivered_power = max(0.0, float(link["load_power_w"]))
            battery_power_current = (
                -open_circuit_voltage
                + math.sqrt(
                    open_circuit_voltage**2
                    + 4
                    * config.battery_internal_resistance_ohm
                    * delivered_power
                )
            ) / (2 * config.battery_internal_resistance_ohm)
            charge_current = min(command_current, battery_power_current)
            if charge_current + 1e-8 < command_current:
                mode = "power-limited"

        actual_terminal_voltage = (
            open_circuit_voltage
            + charge_current * config.battery_internal_resistance_ohm
        )
        soc_values.append(state_of_charge)
        voltage_values.append(actual_terminal_voltage)
        current_values.append(charge_current)
        power_values.append(actual_terminal_voltage * charge_current)
        mode_values.append(mode)
        final_link = link
        final_load_resistance = load_resistance
        final_drive_voltage = drive_voltage
        final_open_circuit_voltage = open_circuit_voltage
        final_terminal_voltage = actual_terminal_voltage
        final_mode = mode

        state_of_charge = min(
            1.0,
            state_of_charge
            + charge_current * dt / (config.battery_capacity_ah * 3600),
        )

    assert final_link is not None
    return {
        "time_s": times,
        "soc": np.asarray(soc_values),
        "voltage_v": np.asarray(voltage_values),
        "current_a": np.asarray(current_values),
        "power_w": np.asarray(power_values),
        "mode": mode_values,
        "final_soc": float(soc_values[-1]),
        "final_current_a": float(current_values[-1]),
        "final_terminal_voltage_v": float(final_terminal_voltage),
        "final_open_circuit_voltage_v": float(final_open_circuit_voltage),
        "final_mode": final_mode,
        "final_link": final_link,
        "final_load_resistance_ohm": float(final_load_resistance),
        "final_drive_voltage_rms_v": float(final_drive_voltage),
    }


def _current_waveforms(
    config: SimulationConfig, target_power_w: float
) -> dict[str, np.ndarray | float]:
    samples_per_cycle = config.waveform_samples_per_cycle
    sample_rate = config.line_frequency_hz * samples_per_cycle
    sample_count = config.waveform_cycles * samples_per_cycle
    time_s = np.arange(sample_count, dtype=float) / sample_rate
    effective_voltage_rms = config.ac_voltage_rms_v * (
        1 - config.voltage_sag_percent / 100
    )
    voltage = (
        math.sqrt(2)
        * effective_voltage_rms
        * np.sin(
            2 * math.pi * config.line_frequency_hz * time_s
            + math.radians(config.input_phase_deg)
        )
    )

    ramp_s = config.startup_ramp_ms / 1000
    ramp = (
        np.ones_like(time_s)
        if ramp_s <= 0
        else np.clip(time_s / ramp_s, 0, 1)
    )
    reference_shape = voltage * ramp
    time_constant = 1 / (2 * math.pi * config.current_loop_bandwidth_hz)
    alpha = 1 - math.exp(-1 / (sample_rate * time_constant))
    tracked = np.zeros_like(reference_shape)
    for index in range(1, sample_count):
        tracked[index] = tracked[index - 1] + alpha * (
            reference_shape[index] - tracked[index - 1]
        )

    last_cycle = slice(-samples_per_cycle, None)
    shape_power = float(np.mean(voltage[last_cycle] * tracked[last_cycle]))
    if shape_power <= 1e-12 or target_power_w <= 0:
        scale = 0.0
    else:
        scale = target_power_w / shape_power
    current_reference = scale * reference_shape
    current = scale * tracked
    return {
        "time_s": time_s,
        "voltage_v": voltage,
        "current_reference_a": current_reference,
        "current_a": current,
        "last_cycle": last_cycle,
        "effective_voltage_rms_v": effective_voltage_rms,
    }


def _waveform_metrics(
    voltage: np.ndarray,
    current: np.ndarray,
    samples_per_cycle: int,
    line_frequency_hz: float,
) -> dict[str, Any]:
    v = voltage[-samples_per_cycle:]
    i = current[-samples_per_cycle:]
    active_power = float(np.mean(v * i))
    voltage_rms = float(np.sqrt(np.mean(v * v)))
    current_rms = float(np.sqrt(np.mean(i * i)))
    apparent_power = voltage_rms * current_rms
    power_factor = (
        min(1.0, max(0.0, active_power / apparent_power))
        if apparent_power > 1e-12
        else 0.0
    )
    spectrum = np.fft.rfft(i)
    amplitudes = np.abs(spectrum) / len(i)
    fundamental = float(amplitudes[1]) if len(amplitudes) > 1 else 0.0
    max_harmonic = min(25, len(amplitudes) - 1)
    harmonic_rms = float(
        np.sqrt(np.sum(amplitudes[2 : max_harmonic + 1] ** 2))
    )
    thd_percent = (
        100 * harmonic_rms / fundamental if fundamental > 1e-12 else 0.0
    )
    harmonics = []
    for order in range(1, min(15, max_harmonic) + 1):
        harmonics.append(
            {
                "order": order,
                "frequency_hz": order * line_frequency_hz,
                "relative_percent": (
                    100 * float(amplitudes[order]) / fundamental
                    if fundamental > 1e-12
                    else 0.0
                ),
            }
        )
    return {
        "active_power_w": active_power,
        "voltage_rms_v": voltage_rms,
        "current_rms_a": current_rms,
        "apparent_power_va": apparent_power,
        "power_factor": power_factor,
        "current_thd_percent": thd_percent,
        "harmonics": harmonics,
    }


def run_simulation(config: SimulationConfig) -> dict[str, Any]:
    coupling = estimate_coupling(config)
    battery = _battery_profile(config, coupling)
    link = battery["final_link"]
    waveform = _current_waveforms(
        config, float(link["primary_power_w"])
    )
    waveform_metrics = _waveform_metrics(
        np.asarray(waveform["voltage_v"]),
        np.asarray(waveform["current_a"]),
        config.waveform_samples_per_cycle,
        config.line_frequency_hz,
    )

    terminal_power = (
        battery["final_terminal_voltage_v"] * battery["final_current_a"]
    )
    battery_internal_loss = (
        battery["final_current_a"] ** 2
        * config.battery_internal_resistance_ohm
    )
    chemical_power = (
        battery["final_open_circuit_voltage_v"] * battery["final_current_a"]
    )
    primary_power = float(link["primary_power_w"])
    load_power = float(link["load_power_w"])
    coil_loss = float(link["coil_copper_loss_w"])
    input_power = float(waveform_metrics["active_power_w"])
    balance_error = input_power - chemical_power - coil_loss - battery_internal_loss
    link_efficiency = load_power / primary_power if primary_power > 1e-12 else 0.0
    battery_efficiency = chemical_power / input_power if input_power > 1e-12 else 0.0

    return {
        "model_id": MODEL_ID,
        "model_boundary": (
            "Reduced-order, fundamental-frequency equivalent. The integrated "
            "converter is not a topology-specific switch-level recreation."
        ),
        "config": config.model_dump(),
        "metrics": {
            "estimated_coupling": coupling,
            "mutual_inductance_h": float(link["mutual_inductance_h"]),
            "primary_compensation_f": float(link["primary_compensation_f"]),
            "secondary_compensation_f": float(link["secondary_compensation_f"]),
            "primary_drive_rms_v": battery["final_drive_voltage_rms_v"],
            "equivalent_drive_utilization": (
                battery["final_drive_voltage_rms_v"]
                / config.equivalent_drive_limit_rms_v
            ),
            "primary_coil_current_rms_a": float(link["primary_current_rms_a"]),
            "secondary_coil_current_rms_a": float(link["secondary_current_rms_a"]),
            "grid_active_power_w": input_power,
            "grid_apparent_power_va": float(waveform_metrics["apparent_power_va"]),
            "grid_voltage_rms_v": float(waveform_metrics["voltage_rms_v"]),
            "grid_current_rms_a": float(waveform_metrics["current_rms_a"]),
            "power_factor": float(waveform_metrics["power_factor"]),
            "current_thd_percent": float(waveform_metrics["current_thd_percent"]),
            "primary_power_w": primary_power,
            "wireless_received_power_w": load_power,
            "battery_terminal_power_w": terminal_power,
            "battery_chemical_power_w": chemical_power,
            "battery_voltage_v": battery["final_terminal_voltage_v"],
            "battery_current_a": battery["final_current_a"],
            "battery_soc": battery["final_soc"],
            "battery_mode": battery["final_mode"],
            "coil_copper_loss_w": coil_loss,
            "battery_internal_loss_w": battery_internal_loss,
            "converter_loss_w": 0.0,
            "converter_loss_status": "not_modelled; power stage treated as ideal",
            "wireless_link_efficiency": link_efficiency,
            "battery_chemical_efficiency": battery_efficiency,
            "power_balance_error_w": balance_error,
            "power_balance_relative_percent": (
                100 * abs(balance_error) / max(input_power, 1e-9)
            ),
        },
        "waveforms": {
            "ac_time_s": np.asarray(waveform["time_s"]).tolist(),
            "ac_voltage_v": np.asarray(waveform["voltage_v"]).tolist(),
            "ac_current_reference_a": np.asarray(
                waveform["current_reference_a"]
            ).tolist(),
            "ac_current_a": np.asarray(waveform["current_a"]).tolist(),
            "battery_time_s": battery["time_s"].tolist(),
            "battery_soc": battery["soc"].tolist(),
            "battery_voltage_v": battery["voltage_v"].tolist(),
            "battery_current_a": battery["current_a"].tolist(),
            "battery_power_w": battery["power_w"].tolist(),
        },
        "harmonics": waveform_metrics["harmonics"],
        "warnings": [
            "Coupling-versus-gap is an uncalibrated geometry estimate.",
            "The integrated converter is modelled as an equivalent drive and averaged input-current loop.",
            "Semiconductor switching, converter losses, topology-specific control, and ngspice validation are unavailable until the primary circuit states are verified.",
            "This is software-only analysis, not a physical mains or EV charger.",
        ],
    }


def run_sweep(
    config: SimulationConfig, axis: str, start: float, stop: float, points: int
) -> dict[str, Any]:
    values = np.linspace(start, stop, points)
    output = []
    for value in values:
        updated = config.model_copy(update={axis: float(value)})
        result = run_simulation(updated)
        output.append(
            {
                "x": float(value),
                "power_w": result["metrics"]["wireless_received_power_w"],
                "efficiency_percent": (
                    100 * result["metrics"]["wireless_link_efficiency"]
                ),
                "coupling": result["metrics"]["estimated_coupling"],
                "power_factor": result["metrics"]["power_factor"],
            }
        )
    return {"axis": axis, "points": output}

