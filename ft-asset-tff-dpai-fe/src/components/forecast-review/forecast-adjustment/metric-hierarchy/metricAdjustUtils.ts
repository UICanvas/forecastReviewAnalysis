import type { MetricRow } from "./MetricHierarchy";

/** Round a percentage to 2 decimal places to avoid floating-point drift. */
function roundPct(v: number): number {
  return parseFloat(v.toFixed(2));
}

/** Round an adjustment USD value to 2 decimal places. */
function roundUSD(v: number): number {
  return parseFloat(v.toFixed(2));
}

function toCents(value: number): number {
  return Math.round(value * 100);
}

function fromCents(value: number): number {
  return value / 100;
}

function distributeExactly(rawValues: number[], targetSum: number): number[] {
  const rounded = rawValues.map((value) => Math.round(value));
  const roundedSum = rounded.reduce((sum, value) => sum + value, 0);
  const diff = targetSum - roundedSum;

  if (diff === 0) return rounded;

  // For each value, the "fractional remainder" is how far it is from the
  // already-rounded integer. When we need to add cents (diff > 0) we prefer
  // rows that rounded *down* the most (largest positive remainder, i.e. closest
  // to the next integer up). When we need to subtract (diff < 0) we prefer rows
  // that rounded *up* the most (most negative remainder, i.e. closest to the
  // next integer down). Using Math.abs avoids sign-direction confusion for
  // negative raw values: we always sort by the *magnitude* of the fractional
  // part so that the row whose value was closest to rounding the other way wins.
  const remainders = rawValues.map((value, index) => ({
    index,
    // Remainder = fractional part, signed: positive means rounded down,
    // negative means rounded up.
    remainder: value - Math.round(value),
  }));
  const sorted = diff > 0
    ? [...remainders].sort((a, b) => b.remainder - a.remainder)   // largest positive first
    : [...remainders].sort((a, b) => a.remainder - b.remainder);  // most negative first
  const result = [...rounded];

  for (let step = 0; step < Math.abs(diff); step++) {
    result[sorted[step % sorted.length].index] += diff > 0 ? 1 : -1;
  }

  return result;
}

function derivePctFromCents(amountCents: number, baselineCents: number): number {
  if (baselineCents === 0) return 0;
  return roundPct((amountCents / baselineCents) * 100);
}

/**
 * Given a node whose Propagation % has just been set to `newPct`,
 * derive its new Adjustment USD from the parent's Adjustment USD.
 */
export function pctToUSD(newPct: number, parentUSD: number): number {
  return roundUSD((newPct / 100) * parentUSD);
}

/**
 * Given a node whose Adjustment USD has just been set to `newUSD`,
 * derive its new Propagation % from the parent's Adjustment USD.
 */
export function usdToPct(newUSD: number, parentUSD: number): number {
  if (parentUSD === 0) return 0;
  return roundPct((newUSD / parentUSD) * 100);
}

/**
 * Rescale all children of a node so their Adjustment USD values remain
 * consistent with their existing Propagation % and the node's new USD total.
 * Applied recursively so grandchildren also rescale.
 * Current Share % is never touched.
 */
export function rescaleChildren(row: MetricRow, parentUSD: number): MetricRow {
  if (!row.children?.length) return row;

  const parentCents = toCents(parentUSD);
  const childWeights = row.children.map((child) => child.propagationPct);
  // Use the sum of absolute values to compute each child's proportional share,
  // but preserve the *sign* of each child's original propagationPct so that
  // mixed positive/negative hierarchies are correctly handled (spec §3 Model A:
  // "children keep their existing internal split ratio, rescaled to the
  // parent's new amount").
  const totalAbsWeight = childWeights.reduce((sum, weight) => sum + Math.abs(weight), 0);
  const rawChildCents = row.children.map((child, index) => {
    if (totalAbsWeight === 0) return parentCents / row.children!.length;
    // Signed ratio: preserves direction of each child's propagation %.
    return (childWeights[index] / totalAbsWeight) * parentCents;
  });
  const exactChildCents = distributeExactly(rawChildCents, parentCents);

  // ── Derive percentages via largest-remainder (0.01 % units) ──────────────
  // derivePctFromCents rounds each child independently, which causes the
  // displayed % column to sum to 99.99 % instead of 100.00 % whenever
  // parentCents is not divisible by the number of children (e.g. 3 equal
  // children each show 33.33 % → 99.99 %).  By running distributeExactly on
  // 0.01-% integer units we guarantee the displayed values sum exactly to 100.
  const TARGET_PCT_UNITS = 10_000; // 100.00 % expressed as integer units of 0.01 %
  const rawPctUnits = exactChildCents.map((c) =>
    parentCents !== 0 ? (c / parentCents) * TARGET_PCT_UNITS : TARGET_PCT_UNITS / row.children!.length,
  );
  const exactPctUnits = distributeExactly(rawPctUnits, TARGET_PCT_UNITS);

  const updatedChildren = row.children.map((child, index) => {
    const newUSD = fromCents(exactChildCents[index]);
    const newPct = roundPct(exactPctUnits[index] / 100);
    const rescaled = { ...child, adjustmentUSD: newUSD, propagationPct: newPct };
    return rescaleChildren(rescaled, newUSD);
  });
  return { ...row, children: updatedChildren };
}

/**
 * No-auto-balance path: update a single row's edited field and sync the
 * paired field (USD↔Pct) on that same row using the parent's USD as anchor.
 * Then recursively rescale that row's children.
 * Current Share % is never touched.
 */
export function updateFieldWithSync(
  id: string,
  field: "propagationPct" | "adjustmentUSD",
  value: number,
  rowList: MetricRow[],
  parentUSD: number | null,
): MetricRow[] {
  return rowList.map((row) => {
    if (row.id === id) {
      if (field === "propagationPct") {
        const pct = roundPct(value);
        const newUSD =
          parentUSD !== null ? pctToUSD(pct, parentUSD) : row.adjustmentUSD;
        const updated = { ...row, propagationPct: pct, adjustmentUSD: newUSD };
        return rescaleChildren(updated, newUSD);
      } else {
        const newPct =
          parentUSD !== null ? usdToPct(value, parentUSD) : row.propagationPct;
        const updated = { ...row, adjustmentUSD: value, propagationPct: newPct };
        return rescaleChildren(updated, value);
      }
    }
    if (row.children?.length) {
      const updated = updateFieldWithSync(id, field, value, row.children, row.adjustmentUSD);
      if (updated !== row.children) {
        return { ...row, children: updated };
      }
    }
    return row;
  });
}

/**
 * Auto-balance path:
 * - Update the changed row (syncing both Propagation % and Adjustment USD).
 * - Rebalance siblings' Propagation % pro-rata so they sum to the remainder.
 * - Derive each sibling's Adjustment USD from their new Propagation %.
 * - Recursively rescale children of any affected node.
 * Current Share % is never touched.
 */
export function autoBalanceSiblings(
  changedId: string,
  field: "propagationPct" | "adjustmentUSD",
  newValue: number,
  rowList: MetricRow[],
  parentUSD: number | null,
): MetricRow[] {
  for (let i = 0; i < rowList.length; i++) {
    const row = rowList[i];
    if (!row.children?.length) continue;

    const changedIndex = row.children.findIndex((c) => c.id === changedId);
    if (changedIndex !== -1) {
      const parentCents = toCents(row.adjustmentUSD);
      const editedAmountCents = field === "propagationPct"
        ? toCents((newValue / 100) * row.adjustmentUSD)
        : toCents(newValue);
      const editedPct = derivePctFromCents(editedAmountCents, parentCents);
      const editedUSD = fromCents(editedAmountCents);
      const siblings = row.children.filter((c) => c.id !== changedId);

      if (siblings.length === 0) {
        const editedRow = row.children[changedIndex];
        const editedUpdated = { ...editedRow, propagationPct: editedPct, adjustmentUSD: editedUSD };
        const result = [...rowList];
        result[i] = { ...row, children: [rescaleChildren(editedUpdated, editedUSD)] };
        return result;
      }

      const remainingCents = parentCents - editedAmountCents;
      const currentSiblingSumCents = siblings.reduce((sum, sibling) => sum + toCents(sibling.adjustmentUSD), 0);
      const correctionCents = remainingCents - currentSiblingSumCents;
      const siblingAbsSumCents = siblings.reduce((sum, sibling) => sum + Math.abs(toCents(sibling.adjustmentUSD)), 0);
      const rawSiblingCents = siblings.map((sibling) => {
        const currentCents = toCents(sibling.adjustmentUSD);
        const weight = siblingAbsSumCents === 0
          ? 1 / siblings.length
          : Math.abs(currentCents) / siblingAbsSumCents;
        return currentCents + weight * correctionCents;
      });
      const exactSiblingCents = distributeExactly(rawSiblingCents, remainingCents);

      const rebalancedSiblings = siblings.map((sibling, index) => {
        const nextCents = exactSiblingCents[index];
        const nextUSD = fromCents(nextCents);
        const nextPct = derivePctFromCents(nextCents, parentCents);
        const updated = { ...sibling, propagationPct: nextPct, adjustmentUSD: nextUSD };
        return rescaleChildren(updated, nextUSD);
      });

      const editedRow = row.children[changedIndex];
      const editedUpdated = { ...editedRow, propagationPct: editedPct, adjustmentUSD: editedUSD };
      const editedFinal = rescaleChildren(editedUpdated, editedUSD);

      const newChildren = row.children.map((child) => {
        if (child.id === changedId) return editedFinal;
        return rebalancedSiblings.find((sibling) => sibling.id === child.id) ?? child;
      });

      const result = [...rowList];
      result[i] = { ...row, children: newChildren };
      return result;
    }

    if (row.children?.length) {
      const updated = autoBalanceSiblings(changedId, field, newValue, row.children, row.adjustmentUSD);
      if (updated !== row.children) {
        const result = [...rowList];
        result[i] = { ...row, children: updated };
        return result;
      }
    }
  }
  return rowList;
}

/**
 * Rebalance all sibling groups in the tree so every set of children sums
 * to exactly their parent's Propagation % (100%) and Adjustment USD.
 * Used when the user turns auto-balance ON after having made edits with it OFF.
 *
 * Algorithm (per sibling group):
 *  1. Sum the children's current propagationPct.
 *  2. Scale each child pro-rata so the group sums to 100 — using the
 *     largest-remainder method (working in hundredths-of-a-percent, i.e.
 *     integer units of 0.01%) so the rounding correction is spread fairly
 *     across all siblings rather than dumped on the last row.
 *  3. Derive each child's adjustmentUSD via distributeExactly (cent-level)
 *     so the USD column also sums exactly to the parent's amount.
 *  4. Recurse into grandchildren.
 */
export function rebalanceRows(rowList: MetricRow[]): MetricRow[] {
  return rowList.map((row) => {
    if (!row.children?.length) return row;

    const currentTotal = row.children.reduce((s, c) => s + c.propagationPct, 0);
    const parentUSD   = row.adjustmentUSD;
    const parentCents = toCents(parentUSD);
    const n           = row.children.length;

    // ── Percentage: largest-remainder in 0.01 % units (×10 000 = integer) ───
    // Working in units of 0.01 % means the target sum is 10 000, so every
    // displayed value rounded to 2 dp sums exactly to 100.00 %.
    const TARGET_PCT_UNITS = 10_000;
    const rawPctUnits = row.children.map((child) =>
      currentTotal > 0
        ? (child.propagationPct / currentTotal) * TARGET_PCT_UNITS
        : TARGET_PCT_UNITS / n,
    );
    const exactPctUnits = distributeExactly(rawPctUnits, TARGET_PCT_UNITS);
    const newPcts = exactPctUnits.map((u) => roundPct(u / 100));

    // ── Amount: largest-remainder at cent level ───────────────────────────────
    const rawCents   = newPcts.map((pct) => (pct / 100) * parentCents);
    const exactCents = distributeExactly(rawCents, parentCents);

    const rebalancedChildren = row.children.map((child, idx) => {
      const newPct = newPcts[idx];
      const newUSD = fromCents(exactCents[idx]);
      const updated = { ...child, propagationPct: newPct, adjustmentUSD: newUSD };
      // Recurse so grandchildren are also rebalanced.
      return rebalanceRows([updated])[0];
    });

    return { ...row, children: rebalancedChildren };
  });
}
