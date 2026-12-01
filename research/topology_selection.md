# Topology selection gate

## Decision

**Direction approved; exact topology not frozen.** The user approved the
integrated single-stage PFC-WPT direction and authorized removing
"buck-derived" from the title if necessary. The sources inspected support
integrated single-stage PFC-WPT architectures, but the cited abstract is not
sufficient to establish the detailed switch states and equations for that
circuit.

## Closest supported direction

Candidate A, the integrated single-phase AC-DC WPT converter described by Liu
et al. (2023), is the closest match to the integrated PFC and wireless power
transfer requirements. Its abstract reports a shared four-switch full bridge
and four diodes. It does not establish buck-derived operation. The actual
circuit figure, operating modes, switch functions, and equations must be
checked before deriving a model.

The review by Huynh et al. documents a buck-derived full-bridge matrix
converter using four bidirectional switches. It directly converts the grid
frequency to the resonant frequency, but the review explicitly notes
compromised line-current regulation. This is not a suitable substitute for
Candidate A if integrated active PFC is required.

## Implementation boundary

The user selected the integrated single-stage direction. The application
implements an averaged system-level equivalent, not Candidate A's exact
switch network. The primary circuit figure and switching description are
still required for a topology-faithful switched model. Until then the project
cannot claim a topology-specific switch model or ngspice validation.

The title should remove "buck-derived" unless a primary source establishes
that property for Candidate A. Suggested title:

> Design and Simulation of a Single-Stage AC-DC Wireless EV Charging System
> with Integrated Power Factor Correction

Until circuit-level evidence is available, topology-specific switching
models, ngspice netlists, and claimed averaged-versus-switched validation are
intentionally not implemented. See
[mathematical_model.md](mathematical_model.md) for the implemented equivalent.

## Render deployment note

Render can host a static React frontend and a FastAPI web service. Any
simulation database must use a persistent storage strategy; a local SQLite
file on an ephemeral service filesystem is not durable across restarts. The
deployment configuration will be selected after the application architecture
and storage requirements are frozen.
