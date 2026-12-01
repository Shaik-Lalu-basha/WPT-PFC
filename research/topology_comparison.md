# Candidate topology comparison

This comparison is limited to claims supported by the references listed in
[literature_review.md](literature_review.md). It distinguishes evidence about
an architecture class from a fully specified circuit.

| Candidate | Architecture and power path | PFC / buck-derived status | Evidence and limitations |
|---|---|---|---|
| A. Integrated single-phase AC-DC WPT | Shared active switches perform input rectification/PFC and WPT conversion in one integrated power stage; the cited Liu paper reports four active switches and four diodes. | Active PFC is explicitly described. The inspected source abstract does not identify this as buck-derived. | Closest match to "single-stage" and "integrated PFC." Exact switching states, circuit values, and control equations must be verified from the primary paper before implementation. |
| B. Single-stage matrix-converter IPT | The review describes a buck-derived full-bridge matrix converter using four bidirectional switches to convert line-frequency AC directly to resonant-frequency excitation. | Buck-derived, single-stage AC-AC conversion is supported. The review flags compromised line-current regulation; it does not establish integrated active PFC. | Good evidence for the buck-derived phrase alone, but it does not meet the integrated-PFC requirement without an independently sourced input-current-control topology. |
| C. Two-stage PFC plus WPT baseline | Separate AC-DC PFC front end followed by a DC-DC WPT stage. | PFC and DC-DC conversion are explicit but not integrated. A buck stage could be used only as a clearly named baseline if separately specified. | Useful comparator and easiest to model independently; it does not satisfy the proposed single-stage title and must never be labelled as the integrated converter. |

## Selection status

Candidate A is the closest cited primary-source architecture for an
integrated single-phase AC-DC PFC-WPT system. Candidate B supports
buck-derived single-stage AC-AC conversion, but its line-current regulation
is compromised and the reviewed design is not evidence of integrated active
PFC. Candidate C is suitable only as a comparison baseline.

No switching-state table or circuit diagram is included here because doing so
without verifying the primary topology would amount to inventing a circuit.
