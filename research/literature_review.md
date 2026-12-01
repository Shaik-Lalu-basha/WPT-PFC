# WPT-PFC Project literature review

## Scope and evidence standard

This is the topology-selection gate, not a claim that a converter has been
independently validated. The cited works and their bibliographic records and
abstracts were checked. A paper title or abstract is not enough to reproduce
its switching network, state equations, or modulation. Those details must be
checked against the paper's circuit figures and derivations before a switched
model is written.

## Findings

### Single-stage PFC and wireless charging

Purushothaman et al. review single-stage WPT converter families and PFC
methods for EV charging. Their abstract describes AC-input and DC-input
single-stage converters and discusses the input-power-quality challenges.
This is useful for candidate discovery, but is a review, not a circuit
specification for the proposed project.

Liu et al. describe a compact, single-phase, integrated-power-stage AC-DC WPT
converter. The abstract states that four full-bridge active switches and
four diodes perform AC-DC PFC rectification and DC-DC WPT conversion
simultaneously. It also reports a 500 W laboratory prototype. This is the
closest cited primary source to the requested integrated PFC/WPT function.
The available abstract does not establish that this is a buck-derived
converter, nor does it provide enough information to derive its switching
states.

### Matrix-converter IPT systems

Huynh et al. compare single-phase converter topologies for inductive wireless
charging. The abstract notes that single-stage matrix-converter IPT systems
can use sinusoidal-ripple-current charging to remove the intermediate DC-link
capacitors. This supports matrix converters as a single-stage research
candidate, but does not establish the project's specific buck-derived
switching network or PFC control law. The full-text review's section on
single-stage AC-AC conversion further distinguishes buck-derived matrix
converters from boost-derived options. It describes buck-derived full-bridge
matrix conversion using four bidirectional switches for direct line-frequency
to resonant-frequency conversion, and notes compromised line-current
regulation. It also warns that a nonlinear diode-bridge rectifier on the
receiver can worsen line-current distortion and power factor. Thus this
topology cannot be relabelled as integrated active PFC.

### CC-CV control reference

Rezazade and Agamy's 2026 paper is titled *A Hybrid Controller for Constant
Current and Constant Voltage Mode in a Single-Stage Power Factor Corrected
Wireless Power Transfer Converter*. Its abstract describes a shared-switch
single-stage PFC/resonant architecture and a hybrid variable-duty /
variable-frequency controller for CC-CV regulation. It is a relevant
controller reference, but the abstract alone does not establish a
buck-derived power stage or provide a circuit that can be copied into this
model.

## Engineering conclusion

The sources support single-stage PFC-WPT architectures and separately support
buck-derived matrix conversion. The reviewed buck-derived matrix converter
has compromised line-current regulation; it does not demonstrate integrated
active PFC. The evidence inspected does not establish that the full original
title corresponds to one reproducible, source-backed topology. A generic buck
equation cannot fill that gap.

The user selected the integrated single-stage PFC-WPT direction and approved
removing "buck-derived" from the title. This implementation therefore uses a
clearly labelled system-level equivalent. The integrated converter switching
model, switch-state list, and topology-specific ngspice netlist remain blocked
until the primary circuit details can be verified.

## References

1. D. Purushothaman, R. Narayanamoorthi, A. Elrashidi, and H. Kotb,
   "A Comprehensive Review on Single-Stage WPT Converter Topologies and Power
   Factor Correction Methodologies in EV Charging," *IEEE Access*, vol. 11,
   pp. 135529-135555, 2023. DOI:
   [10.1109/ACCESS.2023.3338164](https://doi.org/10.1109/ACCESS.2023.3338164).
2. J. Liu, F. Xu, C. Sun, and K. H. Loo, "A Compact Single-Phase AC-DC
   Wireless Power Transfer Converter With Active Power Factor Correction,"
   *IEEE Transactions on Industrial Electronics*, vol. 70, no. 4,
   pp. 3685-3696, 2023. DOI:
   [10.1109/TIE.2022.3176297](https://doi.org/10.1109/TIE.2022.3176297).
3. P. S. Huynh, D. Ronanki, D. Vincent, and S. S. Williamson, "Overview and
   Comparative Assessment of Single-Phase Power Converter Topologies of
   Inductive Wireless Charging Systems," *Energies*, vol. 13, no. 9, 2150,
   2020, especially sections 2.2 and 4.1. DOI:
   [10.3390/en13092150](https://doi.org/10.3390/en13092150).
4. S. Rezazade and M. S. Agamy, "A Hybrid Controller for Constant Current and
   Constant Voltage Mode in a Single-Stage Power Factor Corrected Wireless
   Power Transfer Converter," *IEEE Transactions on Industrial Electronics*,
   vol. 73, no. 10, pp. 14350-14362, 2026. DOI:
   [10.1109/TIE.2026.3679841](https://doi.org/10.1109/TIE.2026.3679841).

## Validation boundary

This review contains literature-derived claims, not reproduced paper results.
The software must label all computed outputs as simulation. The reported
500 W laboratory prototype in reference 2 is not validation of this software.
