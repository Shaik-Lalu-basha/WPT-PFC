from typing import Literal

from pydantic import BaseModel, Field, model_validator


class SimulationConfig(BaseModel):
    nominal_power_w: Literal[250, 500, 1000] = 500
    ac_voltage_rms_v: float = Field(230, ge=80, le=265)
    line_frequency_hz: float = Field(50, ge=45, le=65)
    voltage_sag_percent: float = Field(0, ge=0, le=30)
    input_phase_deg: float = Field(0, ge=-45, le=45)

    resonant_frequency_hz: float = Field(85_000, ge=30_000, le=200_000)
    operating_frequency_hz: float = Field(85_000, ge=30_000, le=200_000)
    primary_inductance_h: float = Field(200e-6, gt=0, le=0.01)
    secondary_inductance_h: float = Field(200e-6, gt=0, le=0.01)
    primary_resistance_ohm: float = Field(0.18, gt=0, le=20)
    secondary_resistance_ohm: float = Field(0.18, gt=0, le=20)
    coupling_at_reference: float = Field(0.25, ge=0, le=0.8)
    reference_gap_mm: float = Field(120, gt=0, le=1000)
    air_gap_mm: float = Field(120, ge=0, le=1000)
    coil_radius_mm: float = Field(150, gt=1, le=1000)
    lateral_misalignment_mm: float = Field(0, ge=0, le=1000)
    angular_misalignment_deg: float = Field(0, ge=0, le=90)
    equivalent_drive_limit_rms_v: float = Field(180, gt=0, le=1000)

    battery_nominal_voltage_v: float = Field(96, gt=0, le=1000)
    battery_max_charge_voltage_v: float = Field(109.2, gt=0, le=1200)
    battery_capacity_ah: float = Field(50, gt=0, le=1000)
    battery_initial_soc: float = Field(0.45, ge=0, le=1)
    battery_internal_resistance_ohm: float = Field(0.15, gt=0, le=10)
    battery_cc_current_a: float = Field(15, ge=0, le=500)

    current_loop_bandwidth_hz: float = Field(1200, gt=0, le=20_000)
    startup_ramp_ms: float = Field(50, ge=0, le=5000)
    simulation_duration_s: float = Field(1800, gt=0, le=86_400)
    battery_samples: int = Field(361, ge=20, le=2000)
    waveform_cycles: int = Field(6, ge=2, le=20)
    waveform_samples_per_cycle: int = Field(256, ge=128, le=1024)

    @model_validator(mode="after")
    def validate_related_parameters(self) -> "SimulationConfig":
        if self.battery_max_charge_voltage_v < self.battery_nominal_voltage_v:
            raise ValueError(
                "battery_max_charge_voltage_v must be at least "
                "battery_nominal_voltage_v"
            )
        if self.air_gap_mm == 0:
            raise ValueError("air_gap_mm must be greater than zero")
        return self


class SweepRequest(BaseModel):
    config: SimulationConfig
    axis: Literal["air_gap_mm", "operating_frequency_hz", "coupling_at_reference"]
    start: float
    stop: float
    points: int = Field(25, ge=2, le=101)

    @model_validator(mode="after")
    def validate_sweep(self) -> "SweepRequest":
        if self.start == self.stop:
            raise ValueError("Sweep start and stop must differ")
        if self.axis == "air_gap_mm" and self.start <= 0:
            raise ValueError("Air gap sweep values must be positive")
        if self.axis == "operating_frequency_hz":
            if self.start < 30_000 or self.stop > 200_000:
                raise ValueError("Frequency sweep must remain in 30-200 kHz")
        if self.axis == "coupling_at_reference":
            if min(self.start, self.stop) < 0 or max(self.start, self.stop) > 0.8:
                raise ValueError("Coupling sweep must remain in 0-0.8")
        return self


class SaveExperimentRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    config: SimulationConfig

