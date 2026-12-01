# Implemented mathematical model and boundaries

## Model class

The application computes a reduced-order system-level equivalent. It does
not reproduce the exact shared-switch converter from Liu et al. because the
verified material available for this build does not provide the circuit
figure and switching-state derivation. No converter switch-state or PWM
waveform is generated.

## Coupling estimate

The geometry estimate uses an axial dipole-style ratio, offset attenuation,
and tilt projection:

```text
k = clamp(
    k_ref * ((r^2 + g_ref^2) / (r^2 + g^2))^(3/2)
        * exp(-0.5 * (x/r)^2) * cos(theta),
    0, 0.8
)
M = k * sqrt(Lp * Ls)
```

`r` is the configured coil radius; `g` and `g_ref` are current and reference
gap; `x` is lateral offset; and `theta` is angular misalignment. This is an
uncalibrated estimate and is not an electromagnetic field solution.

## Series-series compensated link

Compensation capacitors are sized for the configured design resonance:

```text
Cp = 1 / ((2*pi*fr)^2 * Lp)
Cs = 1 / ((2*pi*fr)^2 * Ls)
```

At the configured operating frequency `f`, the backend solves the RMS
phasor network:

```text
Z1 = Rp + j*(w*Lp - 1/(w*Cp))
Z2 = Rs + Rload + j*(w*Ls - 1/(w*Cs))
[Z1  jwM] [I1] = [V1]
[jwM Z2 ] [I2]   [ 0]
```

The reported link input, received load power, and coil losses are:

```text
Pprimary = Re(V1 * conjugate(I1))
Pload = |I2|^2 * Rload
Pcoil = |I1|^2 * Rp + |I2|^2 * Rs
```

`V1` is an equivalent RMS drive voltage. It is not a switch-node waveform or a
claim about the cited converter's exact modulation. The configured limit
represents an abstract drive constraint.

## AC input-current equivalent

The AC source is a sinusoid with configured RMS magnitude, phase, frequency,
and optional sag. The PFC-equivalent current loop tracks a conductance-shaped
reference proportional to the source voltage through a first-order bandwidth
model and startup ramp. Its scale is solved from the requested real power;
real power, RMS quantities, true PF, and THD are then calculated from the
generated waveform. THD uses the discrete spectrum of the final simulated
grid cycle, not a PF/THD slider.

This is not topology-specific PFC control or switched PWM.

## Battery approximation

The open-circuit voltage is linear in SOC between 90% of nominal voltage at
zero SOC and the configured maximum charge voltage at full SOC. A CC current
command is bounded by the selected power rating. In the CV region, current
tapers according to the voltage headroom and internal resistance. SOC uses
ampere-hour integration:

```text
Vterminal = Voc + I * Rinternal
Pterminal = I * Vterminal
SOC_next = min(1, SOC + I*dt/(3600*capacity_Ah))
```

This is a simple equivalent battery model, not an electrochemical or
temperature model.

## Power boundary

The current model assumes an ideal integrated converter and excludes
semiconductor/filter losses. At the final operating point, the balance is:

```text
Pgrid = Pchemical + Pcoil_copper + Pbattery_internal
Pchemical = Voc * I
Pbattery_internal = I^2 * Rinternal
```

The calculated balance error is reported. This boundary does not include
converter loss, transient field-energy storage, thermal effects, or
rectifier-specific harmonics.
