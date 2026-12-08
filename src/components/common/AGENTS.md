# Shared presentation boundaries

- Horizontal navigation strips use ScrollableStrip for measured edge controls and contained native touch/mouse scrolling; preserve each caller's selection handlers and domain scope.
- AdaptiveDialog desktop sizing uses CSS :has(editable controls/form) and an explicit sizing override for action-only forms; keep sizing rules at the lg breakpoint so phone sheets and tablet dimensions do not change.