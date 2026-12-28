# Data science standards

No model involved? Apply only 1, 2, 3, 7 and 8.

1. **Look first.** Before any modeling, check row counts, types, missing values, duplicates,
   ranges, units, date coverage and the target distribution. Record surprises in `PLAN.md`.
2. **Never change raw data.** Clean in code. Report how many rows each filter removes.
3. **Check joins.** Compare row counts before and after, and check key uniqueness.
4. **Prevent leakage.** Split before fitting anything. Split by time or by entity when rows
   are related. Drop features not known at prediction time. Suspect very good scores.
5. **Start with a baseline** (majority, mean, last value or a simple rule). A model must beat
   it on held-out data to be worth including.
6. **Match the metric to the decision.** Accuracy is misleading on imbalanced classes. Show
   the sample size, and the error for important segments.
7. **Make it reproducible.** Fixed seeds, one command from raw data to results, and no number
   in the README that the code does not produce.
8. **Conclude carefully.** Separate finding from interpretation, and correlation from cause.
   End with what the user should do and how confident we are.
