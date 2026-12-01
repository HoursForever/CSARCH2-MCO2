/**
 * IEEE 754 Decimal64 GRS (Guard, Round, Sticky) Arithmetic Engine & UI Controller
 * Operations: Subtraction (A - B) and Division (A ÷ B)
 * Inputs: Decimal or IEEE 754 Decimal64 Hexadecimal
 * Outputs: Step-by-step GRS solution + Final Result (Decimal, Spaced Binary, Hexadecimal)
 */
(function (root, factory) {
    const D64 =
        typeof module === "object" && module.exports
            ? require("./decimal64.js")
            : root.Decimal64;

    const api = factory(D64);

    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.GRSArithmetic = api;
    }

    if (typeof document !== "undefined") {
        document.addEventListener("DOMContentLoaded", () => {
            const formatEl = document.getElementById("arith-format");
            const opEl = document.getElementById("arith-op");
            const op1El = document.getElementById("arith-op1");
            const op2El = document.getElementById("arith-op2");
            const btnEl = document.getElementById("arith-btn");
            const clearEl = document.getElementById("arith-clear-btn");
            const errEl = document.getElementById("arith-error");
            const stepsEl = document.getElementById("arith-steps");

            const classEl = document.getElementById("arith-class");
            const decEl = document.getElementById("arith-dec");
            const binEl = document.getElementById("arith-bin");
            const hexEl = document.getElementById("arith-hex");
            const flagsEl = document.getElementById("arith-flags");

            if (!btnEl) return;

            function syncPlaceholders() {
                const isHex = formatEl.value === "hex";
                op1El.placeholder = isHex ? "e.g., 2234000000000099 (16 hex digits)" : "e.g., 12.5 or -1.25e3";
                op2El.placeholder = isHex ? "e.g., 2234000000000025 (16 hex digits)" : "e.g., 3.75 or 0.1";
            }

            function resetOutputs() {
                stepsEl.textContent = "-";
                classEl.textContent = "-";
                decEl.textContent = "-";
                binEl.textContent = "-";
                hexEl.textContent = "-";
                if (flagsEl) flagsEl.innerHTML = "";
            }

            function renderBinaryVisual(res) {
                const parts = [
                    `<span class="bit-sign" title="Sign bit (1 bit)">${res.signBit}</span>`,
                    `<span class="bit-comb" title="Combination field (5 bits)">${res.combination}</span>`,
                    `<span class="bit-exp" title="Exponent continuation (8 bits)">${res.expCont}</span>`,
                    ...res.dpdDeclets.map(
                        (d, i) => `<span class="bit-dpd" title="DPD Declet ${i + 1} (10 bits)">${d}</span>`
                    )
                ];
                binEl.innerHTML = parts.join(" ");
                binEl.dataset.raw = res.binarySpaced;
            }

            function renderFlags(res, specialFlags) {
                if (!flagsEl) return;
                const badges = [];
                if (specialFlags.invalidOp) badges.push('<span class="badge badge-danger">Invalid Operation</span>');
                if (specialFlags.divByZero) badges.push('<span class="badge badge-danger">Division by Zero</span>');
                if (res.flags.overflow) badges.push('<span class="badge badge-warn">Overflow → Infinity</span>');
                if (res.flags.underflow) badges.push('<span class="badge badge-warn">Underflow</span>');
                if (res.flags.inexact) badges.push('<span class="badge badge-info">Inexact (RTTE Rounded)</span>');
                flagsEl.innerHTML = badges.join(" ");
            }

            function runSolve() {
                errEl.textContent = "";
                try {
                    const out = api.computeGRS(
                        op1El.value,
                        op2El.value,
                        formatEl.value,
                        opEl.value
                    );
                    stepsEl.textContent = out.steps.join("\n");
                    classEl.textContent = out.result.classification;
                    decEl.textContent = out.result.decimalString;
                    renderBinaryVisual(out.result);
                    hexEl.textContent = out.result.hex;
                    hexEl.dataset.raw = out.result.hex;
                    renderFlags(out.result, out.specialFlags);
                } catch (err) {
                    resetOutputs();
                    errEl.textContent = err.message;
                }
            }

            formatEl.addEventListener("change", syncPlaceholders);
            syncPlaceholders();

            btnEl.addEventListener("click", runSolve);
            [op1El, op2El].forEach((el) => {
                el.addEventListener("keydown", (e) => {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        runSolve();
                    }
                });
            });

            if (clearEl) {
                clearEl.addEventListener("click", () => {
                    op1El.value = "";
                    op2El.value = "";
                    errEl.textContent = "";
                    resetOutputs();
                    op1El.focus();
                });
            }

            // Preset buttons
            document.querySelectorAll("[data-arith-preset]").forEach((chip) => {
                chip.addEventListener("click", () => {
                    formatEl.value = chip.getAttribute("data-arith-format") || "decimal";
                    opEl.value = chip.getAttribute("data-arith-op") || "sub";
                    syncPlaceholders();
                    op1El.value = chip.getAttribute("data-arith-op1") || "";
                    op2El.value = chip.getAttribute("data-arith-op2") || "";
                    runSolve();
                });
            });

            // Copy buttons
            document.querySelectorAll("[data-copy-target]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const target = document.getElementById(btn.getAttribute("data-copy-target"));
                    if (!target) return;
                    const text = target.dataset.raw || target.textContent.trim();
                    if (!text || text === "-") return;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(text).then(() => {
                            const prev = btn.textContent;
                            btn.textContent = "Copied!";
                            setTimeout(() => { btn.textContent = prev; }, 1200);
                        }).catch(() => {});
                    }
                });
            });
        });
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function (D64) {
    "use strict";

    const PRECISION = D64.PRECISION; // 16
    const EMIN = D64.EMIN;           // -383
    const EMAX = D64.EMAX;           // 384
    const Q_MIN = D64.Q_MIN;         // -398
    const Q_MAX = D64.Q_MAX;         // 369
    const TEN = 10n;
    const POW10_16 = D64.pow10(16);
    const POW10_17 = D64.pow10(17);

    function signChar(s) {
        return s ? "-" : "+";
    }

    function fmtMantissa16(str16) {
        return `${str16[0]}.${str16.slice(1)}`;
    }

    function fmtGRS(sign, str16, g, r, s, exp) {
        return `${signChar(sign)}${fmtMantissa16(str16)} [G=${g}, R=${r}, S=${s}] × 10^${exp}`;
    }

    /**
     * Normalize a finite non-zero Decimal64 operand into 16-digit scientific form:
     * (-1)^sign * m16 * 10^(E - 15), where 10^15 <= m16 < 10^16.
     */
    function normalize16(op) {
        const raw = op.coefficient.toString();
        const E = op.exponent + raw.length - 1;
        const str16 = raw.padEnd(PRECISION, "0");
        const m16 = BigInt(str16);
        return {
            sign: op.sign,
            m16,
            str16,
            E,
            q: op.exponent
        };
    }

    /**
     * Shift a 16-digit unsigned mantissa string right by `shift` decimal positions
     * into a 19-digit GRS register (16 mantissa digits + G + R + S).
     */
    function shiftRightToGRS(str16, shift) {
        if (shift === 0) {
            return {
                mant16: str16,
                G: 0,
                R: 0,
                S: 0,
                grsInt: BigInt(str16 + "000")
            };
        }
        if (shift >= 18) {
            const nonZero = /[1-9]/.test(str16);
            const S = nonZero ? 1 : 0;
            return {
                mant16: "0000000000000000",
                G: 0,
                R: 0,
                S,
                grsInt: BigInt(S)
            };
        }
        const shifted = "0".repeat(shift) + str16;
        const first18 = shifted.slice(0, 18).padEnd(18, "0");
        const tail = shifted.slice(18);
        const mant16 = first18.slice(0, 16);
        const G = Number(first18[16]);
        const R = Number(first18[17]);
        const S = /[1-9]/.test(tail) ? 1 : 0;
        const grsInt = BigInt(first18 + String(S));
        return { mant16, G, R, S, grsInt };
    }

    /**
     * Shift a (mant16, G, R, S) tuple right by `subShift` positions for subnormal alignment.
     */
    function shiftTupleRight(mant16, G, R, S, subShift) {
        if (subShift <= 0) {
            return { mant16, G, R, S };
        }
        const full18 = mant16 + String(G) + String(R);
        if (subShift >= 18) {
            const anyNonZero = S !== 0 || /[1-9]/.test(full18);
            return {
                mant16: "0000000000000000",
                G: 0,
                R: 0,
                S: anyNonZero ? 1 : 0
            };
        }
        const shifted = "0".repeat(subShift) + full18;
        const newMant16 = shifted.slice(0, 16);
        const newG = Number(shifted[16]);
        const newR = Number(shifted[17]);
        const tail = shifted.slice(18);
        const newS = (S !== 0 || /[1-9]/.test(tail)) ? 1 : 0;
        return { mant16: newMant16, G: newG, R: newR, S: newS };
    }

    /**
     * Apply IEEE 754 Round-to-Nearest Ties-to-Even using Guard, Round, Sticky digits.
     */
    function applyGRSRounding(mant16, G, R, S) {
        const coeff = BigInt(mant16);
        const inexact = G !== 0 || R !== 0 || S !== 0;
        let roundUp = false;
        let reason;

        if (!inexact) {
            reason = "G = 0, R = 0, S = 0 → Exact result (no rounding needed).";
        } else if (G > 5) {
            roundUp = true;
            reason = `G = ${G} > 5 → Round up magnitude (+1 to LSB).`;
        } else if (G < 5) {
            roundUp = false;
            reason = `G = ${G} < 5 → Truncate (keep magnitude).`;
        } else {
            // G === 5
            if (R > 0 || S > 0) {
                roundUp = true;
                reason = `G = 5 with R = ${R}, S = ${S} (> exact half) → Round up magnitude (+1 to LSB).`;
            } else if (coeff % 2n !== 0n) {
                roundUp = true;
                reason = `G = 5, R = 0, S = 0 (exact tie) and LSB (${mant16[15]}) is ODD → Round up to even.`;
            } else {
                roundUp = false;
                reason = `G = 5, R = 0, S = 0 (exact tie) and LSB (${mant16[15]}) is EVEN → Keep magnitude.`;
            }
        }

        const rounded = roundUp ? coeff + 1n : coeff;
        return { rounded, roundUp, inexact, reason };
    }

    function parseOperand(raw, format, label) {
        try {
            if (format === "hex") {
                return D64.decodeDecimal64Hex(raw);
            }
            return D64.convertDecimalToDecimal64(raw);
        } catch (err) {
            throw new Error(`${label}: ${err.message}`);
        }
    }

    function describeOperand(label, op, rawInput, format) {
        const lines = [];
        if (format === "hex") {
            lines.push(`  ${label} (Hex):    ${op.hex}`);
            lines.push(`    → Binary:      ${op.binarySpaced}`);
            lines.push(`    → Decoded:     ${op.decimalString}  [${op.classification}]`);
        } else {
            lines.push(`  ${label} (Input):  ${rawInput.trim()}`);
            lines.push(`    → Decimal64:   ${op.decimalString}  [${op.classification}]`);
            lines.push(`    → Hex:         ${op.hex}`);
            if (op.flags.overflow || op.flags.underflow || op.flags.inexact) {
                const notes = [];
                if (op.flags.overflow) notes.push("overflowed to Infinity");
                if (op.flags.underflow) notes.push("underflowed");
                if (op.flags.inexact) notes.push("rounded to 16 digits");
                lines.push(`    → Note:        Input ${notes.join(", ")} when converted to Decimal64.`);
            }
        }
        return lines;
    }

    function appendFinalStep(steps, stepNum, result) {
        steps.push(`Step ${stepNum}: Final IEEE 754 Decimal64 Encoding`);
        steps.push(`  Classification:  ${result.classification}`);
        steps.push(`  Decimal:         ${result.decimalString}`);
        steps.push(`  Binary (Spaced): ${result.binarySpaced}`);
        steps.push(`  Hexadecimal:     ${result.hex}`);
    }

    /**
     * Perform GRS Subtraction: A - B
     */
    function subtractGRS(opA, opB, rawA, rawB, format) {
        const steps = [];
        const specialFlags = { invalidOp: false, divByZero: false };

        steps.push("Step 1: Parse / Decode Operands to IEEE 754 Decimal64");
        steps.push(...describeOperand("Operand 1 (A)", opA, rawA, format));
        steps.push(...describeOperand("Operand 2 (B)", opB, rawB, format));
        steps.push("");

        // --- Special Case 1: NaN ---
        if (opA.kind === "snan" || opB.kind === "snan" || opA.kind === "qnan" || opB.kind === "qnan") {
            const hadSNaN = opA.kind === "snan" || opB.kind === "snan";
            if (hadSNaN) specialFlags.invalidOp = true;
            steps.push("Step 2: Special Case — NaN Propagation");
            steps.push(
                hadSNaN
                    ? "  At least one operand is a signaling NaN (sNaN) → Invalid Operation → Quiet NaN (qNaN)."
                    : "  At least one operand is a quiet NaN (qNaN) → Result is Quiet NaN (qNaN)."
            );
            steps.push("");
            const result = D64.encodeNaN(0, false);
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        const sB_eff = 1 - opB.sign; // A - B = A + (-B)

        // --- Special Case 2: Infinities ---
        if (opA.kind === "infinity" || opB.kind === "infinity") {
            steps.push("Step 2: Special Case — Infinity Arithmetic (A - B = A + (-B))");
            if (opA.kind === "infinity" && opB.kind === "infinity") {
                if (opA.sign !== sB_eff) {
                    specialFlags.invalidOp = true;
                    steps.push(`  (${opA.decimalString}) - (${opB.decimalString}) is an indeterminate form (∞ - ∞).`);
                    steps.push("  Invalid Operation → Quiet NaN (qNaN).");
                    steps.push("");
                    const result = D64.encodeNaN(0, false);
                    appendFinalStep(steps, 3, result);
                    return { result, steps, specialFlags };
                }
                const result = D64.encodeInfinity(opA.sign);
                steps.push(`  (${opA.decimalString}) - (${opB.decimalString}) = ${result.decimalString}.`);
                steps.push("");
                appendFinalStep(steps, 3, result);
                return { result, steps, specialFlags };
            }
            if (opA.kind === "infinity") {
                const result = D64.encodeInfinity(opA.sign);
                steps.push(`  Infinity minus finite number preserves Infinity → ${result.decimalString}.`);
                steps.push("");
                appendFinalStep(steps, 3, result);
                return { result, steps, specialFlags };
            }
            // opB is infinity, opA is finite
            const result = D64.encodeInfinity(sB_eff);
            steps.push(`  Finite number minus (${opB.decimalString}) negates Infinity → ${result.decimalString}.`);
            steps.push("");
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        const qPref = Math.min(opA.exponent, opB.exponent);

        // --- Special Case 3: Zeros ---
        if (opA.kind === "zero" || opB.kind === "zero") {
            steps.push("Step 2: Special Case — Zero Operand (A - B = A + (-B))");
            let result;
            if (opA.kind === "zero" && opB.kind === "zero") {
                // Under RTTE: (-0) - (+0) = (-0) + (-0) = -0; all other zero combos yield +0
                const resSign = opA.sign === 1 && sB_eff === 1 ? 1 : 0;
                steps.push(`  (${opA.decimalString}) - (${opB.decimalString}) under RTTE yields ${resSign ? "-0" : "+0"} with quantum q = min(${opA.exponent}, ${opB.exponent}) = ${qPref}.`);
                result = D64.encodeFiniteDecimal64(resSign, 0n, qPref);
            } else if (opA.kind === "zero") {
                const adj = D64.applyPreferredQuantum(opB.coefficient, opB.exponent, qPref);
                steps.push(`  A is zero → Result is -B with preferred quantum q = min(${opA.exponent}, ${opB.exponent}) = ${qPref}.`);
                result = D64.encodeFiniteDecimal64(sB_eff, adj.coefficient, adj.exponent);
            } else {
                const adj = D64.applyPreferredQuantum(opA.coefficient, opA.exponent, qPref);
                steps.push(`  B is zero → Result is A with preferred quantum q = min(${opA.exponent}, ${opB.exponent}) = ${qPref}.`);
                result = D64.encodeFiniteDecimal64(opA.sign, adj.coefficient, adj.exponent);
            }
            steps.push("");
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        // --- Finite Non-Zero GRS Subtraction ---
        const normA = normalize16(opA);
        const normB = normalize16(opB);
        normB.sign = sB_eff; // Effective sign for A + (-B)

        steps.push("Step 2: Rewrite Subtraction as Signed Addition & Normalize (16 Significant Digits)");
        steps.push(`  A      = ${signChar(normA.sign)}${fmtMantissa16(normA.str16)} × 10^${normA.E}  (qA = ${opA.exponent})`);
        steps.push(`  (-B)   = ${signChar(normB.sign)}${fmtMantissa16(normB.str16)} × 10^${normB.E}  (qB = ${opB.exponent}, sign flipped from ${signChar(opB.sign)} to ${signChar(sB_eff)})`);
        steps.push("");

        // Order so L has larger magnitude (higher exponent, or larger mantissa if exponents tie)
        let L, S_op;
        if (normA.E > normB.E || (normA.E === normB.E && normA.m16 >= normB.m16)) {
            L = normA;
            S_op = normB;
        } else {
            L = normB;
            S_op = normA;
        }

        const shift = L.E - S_op.E;
        const L_grs = shiftRightToGRS(L.str16, 0);
        const S_grs = shiftRightToGRS(S_op.str16, shift);

        steps.push("Step 3: Align Exponents Using Guard (G), Round (R), and Sticky (S) Digits");
        steps.push(`  Common Exponent: E = max(${normA.E}, ${normB.E}) = ${L.E}  (Shift smaller operand right by ${shift} digit(s))`);
        steps.push(`  Larger  (aligned): ${fmtGRS(L.sign, L_grs.mant16, L_grs.G, L_grs.R, L_grs.S, L.E)}`);
        steps.push(`  Smaller (shifted): ${fmtGRS(S_op.sign, S_grs.mant16, S_grs.G, S_grs.R, S_grs.S, L.E)}`);
        steps.push("");

        // Step 4: Add or subtract 19-digit GRS integers
        const sameSign = L.sign === S_op.sign;
        const resSign = L.sign;
        const rawResult = sameSign ? L_grs.grsInt + S_grs.grsInt : L_grs.grsInt - S_grs.grsInt;

        steps.push(`Step 4: Perform Effective Mantissa ${sameSign ? "Addition (Same Signs)" : "Subtraction (Opposite Signs)"}`);
        steps.push(`  Sign of result: ${signChar(resSign)} (follows larger-magnitude operand)`);

        if (rawResult === 0n) {
            steps.push("  Exact cancellation: mantissa difference = 0.");
            steps.push(`  Under RTTE, exact cancellation yields +0 with preferred quantum q = min(${opA.exponent}, ${opB.exponent}) = ${qPref}.`);
            steps.push("");
            const result = D64.encodeFiniteDecimal64(0, 0n, qPref);
            appendFinalStep(steps, 5, result);
            return { result, steps, specialFlags };
        }

        let E_res = L.E;
        const rawStr = rawResult.toString();
        let mant16, G, R, S;

        if (rawStr.length === 20) {
            // Addition carry-out (e.g., 9.99... + 0.01... = 10.00...)
            const rawMant17 = `${rawStr.slice(0, 2)}.${rawStr.slice(2, 17)}`;
            steps.push(`  Raw 20-digit sum: ${signChar(resSign)}${rawMant17} [G=${rawStr[17]}, R=${rawStr[18]}, S=${rawStr[19]}] × 10^${E_res}`);
            mant16 = rawStr.slice(0, 16);
            G = Number(rawStr[16]);
            R = Number(rawStr[17]);
            S = (rawStr[18] !== "0" || rawStr[19] !== "0") ? 1 : 0;
            E_res += 1;
            steps.push("");
            steps.push("Step 5: Normalize Result");
            steps.push(`  Carry-out occurred → shift right by 1 digit, increment exponent to E = ${E_res}:`);
            steps.push(`  Normalized: ${fmtGRS(resSign, mant16, G, R, S, E_res)}`);
        } else if (rawStr.length === 19) {
            mant16 = rawStr.slice(0, 16);
            G = Number(rawStr[16]);
            R = Number(rawStr[17]);
            S = rawStr[18] !== "0" ? 1 : 0;
            steps.push(`  Raw result: ${fmtGRS(resSign, mant16, G, R, S, E_res)}`);
            steps.push("");
            steps.push("Step 5: Normalize Result");
            steps.push(`  Already normalized (MSD = ${mant16[0]}, E = ${E_res}).`);
        } else {
            // Left shift due to leading-digit cancellation
            const leftShift = 19 - rawStr.length;
            const rawPadded19 = rawStr.padStart(19, "0");
            steps.push(`  Raw difference: ${signChar(resSign)}${fmtMantissa16(rawPadded19.slice(0, 16))} [G=${rawPadded19[16]}, R=${rawPadded19[17]}, S=${rawPadded19[18]}] × 10^${E_res}`);
            const normalized19 = rawStr.padEnd(19, "0");
            mant16 = normalized19.slice(0, 16);
            G = Number(normalized19[16]);
            R = Number(normalized19[17]);
            S = normalized19[18] !== "0" ? 1 : 0;
            E_res -= leftShift;
            steps.push("");
            steps.push("Step 5: Normalize Result");
            steps.push(`  Leading cancellation → shift left by ${leftShift} digit(s), decrement exponent to E = ${E_res}:`);
            steps.push(`  Normalized: ${fmtGRS(resSign, mant16, G, R, S, E_res)}`);
        }

        // Subnormal alignment if E_res < EMIN (-383)
        if (E_res < EMIN) {
            const subShift = EMIN - E_res;
            const shifted = shiftTupleRight(mant16, G, R, S, subShift);
            mant16 = shifted.mant16;
            G = shifted.G;
            R = shifted.R;
            S = shifted.S;
            E_res = EMIN;
            steps.push(`  Exponent below Emin (${EMIN}) → shift right by ${subShift} digit(s) for subnormal alignment (E = ${EMIN}, q = ${Q_MIN}):`);
            steps.push(`  Aligned:    ${fmtGRS(resSign, mant16, G, R, S, E_res)}`);
        }
        steps.push("");

        // Step 6: GRS Rounding (RTTE)
        steps.push("Step 6: GRS Rounding (Round-to-Nearest Ties-to-Even)");
        const r = applyGRSRounding(mant16, G, R, S);
        steps.push(`  ${r.reason}`);

        let roundedCoeff = r.rounded;
        if (roundedCoeff >= POW10_16) {
            roundedCoeff = roundedCoeff / TEN;
            E_res += 1;
            steps.push(`  Rounding carry-out → re-normalize to 1.000000000000000 × 10^${E_res}.`);
        }

        // Overflow check
        if (E_res > EMAX) {
            steps.push(`  Exponent E = ${E_res} exceeds Emax (${EMAX}) → OVERFLOW to ${resSign ? "-Infinity" : "+Infinity"}.`);
            steps.push("");
            const result = D64.encodeInfinity(resSign, { overflow: true, inexact: true });
            appendFinalStep(steps, 7, result);
            return { result, steps, specialFlags };
        }

        const qRes = E_res - (PRECISION - 1);
        const adj = D64.applyPreferredQuantum(roundedCoeff, qRes, qPref);
        const isSubnormal = adj.coefficient !== 0n && (adj.coefficient.toString().length - 1 + adj.exponent) < EMIN;
        const result = D64.encodeFiniteDecimal64(resSign, adj.coefficient, adj.exponent, {
            inexact: r.inexact,
            underflow: r.inexact && (adj.coefficient === 0n || isSubnormal)
        });

        steps.push(`  Rounded significand: ${signChar(resSign)}${adj.coefficient.toString()} × 10^${adj.exponent} (preferred quantum target: min(${opA.exponent}, ${opB.exponent}) = ${qPref})`);
        steps.push("");

        appendFinalStep(steps, 7, result);
        return { result, steps, specialFlags };
    }

    /**
     * Perform GRS Division: A ÷ B
     */
    function divideGRS(opA, opB, rawA, rawB, format) {
        const steps = [];
        const specialFlags = { invalidOp: false, divByZero: false };

        steps.push("Step 1: Parse / Decode Operands to IEEE 754 Decimal64");
        steps.push(...describeOperand("Operand 1 (A / Dividend)", opA, rawA, format));
        steps.push(...describeOperand("Operand 2 (B / Divisor)", opB, rawB, format));
        steps.push("");

        // --- Special Case 1: NaN ---
        if (opA.kind === "snan" || opB.kind === "snan" || opA.kind === "qnan" || opB.kind === "qnan") {
            const hadSNaN = opA.kind === "snan" || opB.kind === "snan";
            if (hadSNaN) specialFlags.invalidOp = true;
            steps.push("Step 2: Special Case — NaN Propagation");
            steps.push(
                hadSNaN
                    ? "  At least one operand is a signaling NaN (sNaN) → Invalid Operation → Quiet NaN (qNaN)."
                    : "  At least one operand is a quiet NaN (qNaN) → Result is Quiet NaN (qNaN)."
            );
            steps.push("");
            const result = D64.encodeNaN(0, false);
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        const resSign = opA.sign ^ opB.sign;

        // --- Special Case 2: 0/0 or ∞/∞ ---
        if ((opA.kind === "zero" && opB.kind === "zero") || (opA.kind === "infinity" && opB.kind === "infinity")) {
            specialFlags.invalidOp = true;
            steps.push("Step 2: Special Case — Indeterminate Form");
            steps.push(`  (${opA.decimalString}) ÷ (${opB.decimalString}) is indeterminate (${opA.kind === "zero" ? "0 ÷ 0" : "∞ ÷ ∞"}).`);
            steps.push("  Invalid Operation → Quiet NaN (qNaN).");
            steps.push("");
            const result = D64.encodeNaN(0, false);
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        // --- Special Case 3: Division by Zero (non-zero ÷ ±0) ---
        if (opB.kind === "zero") {
            if (opA.kind !== "infinity") {
                specialFlags.divByZero = true;
            }
            const result = D64.encodeInfinity(resSign);
            steps.push("Step 2: Special Case — Division by Zero");
            steps.push(`  Result sign: ${opA.sign} XOR ${opB.sign} = ${resSign} (${signChar(resSign)}).`);
            steps.push(`  (${opA.decimalString}) ÷ (${opB.decimalString}) → ${result.decimalString}.`);
            steps.push("");
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        // --- Special Case 4: Infinity ÷ finite non-zero ---
        if (opA.kind === "infinity") {
            const result = D64.encodeInfinity(resSign);
            steps.push("Step 2: Special Case — Infinity Divided by Finite Non-Zero");
            steps.push(`  Result sign: ${opA.sign} XOR ${opB.sign} = ${resSign} (${signChar(resSign)}).`);
            steps.push(`  (${opA.decimalString}) ÷ (${opB.decimalString}) → ${result.decimalString}.`);
            steps.push("");
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        // --- Special Case 5: Finite ÷ Infinity ---
        if (opB.kind === "infinity") {
            const result = D64.encodeFiniteDecimal64(resSign, 0n, Q_MIN);
            steps.push("Step 2: Special Case — Finite Divided by Infinity");
            steps.push(`  Result sign: ${opA.sign} XOR ${opB.sign} = ${resSign} (${signChar(resSign)}).`);
            steps.push(`  Preferred quantum: clamp(qA - ∞) = Q_min = ${Q_MIN}.`);
            steps.push(`  (${opA.decimalString}) ÷ (${opB.decimalString}) → ${result.decimalString}.`);
            steps.push("");
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        // --- Special Case 6: ±0 ÷ finite non-zero ---
        if (opA.kind === "zero") {
            const qPref = Math.max(Q_MIN, Math.min(Q_MAX, opA.exponent - opB.exponent));
            const result = D64.encodeFiniteDecimal64(resSign, 0n, qPref);
            steps.push("Step 2: Special Case — Zero Divided by Finite Non-Zero");
            steps.push(`  Result sign: ${opA.sign} XOR ${opB.sign} = ${resSign} (${signChar(resSign)}).`);
            steps.push(`  Preferred quantum: clamp(qA - qB) = clamp(${opA.exponent} - (${opB.exponent})) = ${qPref}.`);
            steps.push("");
            appendFinalStep(steps, 3, result);
            return { result, steps, specialFlags };
        }

        // --- Finite Non-Zero GRS Division ---
        const normA = normalize16(opA);
        const normB = normalize16(opB);
        const qPref = opA.exponent - opB.exponent;

        steps.push("Step 2: Determine Sign & Normalize Operands (16 Significant Digits)");
        steps.push(`  Result Sign: S = ${opA.sign} XOR ${opB.sign} = ${resSign} (${signChar(resSign)})`);
        steps.push(`  Dividend (A): ${fmtMantissa16(normA.str16)} × 10^${normA.E}  (qA = ${opA.exponent})`);
        steps.push(`  Divisor  (B): ${fmtMantissa16(normB.str16)} × 10^${normB.E}  (qB = ${opB.exponent})`);
        steps.push("");

        let E_res = normA.E - normB.E;
        let num = normA.m16;
        const den = normB.m16;

        steps.push("Step 3: Compute Preliminary Exponent & Align Dividend");
        steps.push(`  Preliminary Exponent: E = EA - EB = ${normA.E} - (${normB.E}) = ${E_res}`);
        if (num < den) {
            num = num * TEN;
            E_res -= 1;
            steps.push(`  Since mA < mB (${fmtMantissa16(normA.str16)} < ${fmtMantissa16(normB.str16)}), multiply dividend by 10 and decrement exponent: E = ${E_res}.`);
        } else {
            steps.push(`  Since mA >= mB (${fmtMantissa16(normA.str16)} >= ${fmtMantissa16(normB.str16)}), quotient lies in [1, 10) directly (E = ${E_res}).`);
        }
        steps.push("");

        // Compute 18 exact quotient digits (16 mantissa + G + R) + remainder for Sticky (S)
        const scaledDividend = num * POW10_17;
        const Q18 = scaledDividend / den;
        const rem = scaledDividend % den;
        const qStr = Q18.toString(); // Guaranteed 18 digits since 1 <= num/den < 10

        let mant16 = qStr.slice(0, 16);
        let G = Number(qStr[16]);
        let R = Number(qStr[17]);
        let S = rem !== 0n ? 1 : 0;

        steps.push("Step 4: Perform Mantissa Division to Obtain 16 Digits + G, R, S");
        steps.push(`  Quotient (16 digits + G, R): ${fmtMantissa16(mant16)} [G=${G}, R=${R}]`);
        steps.push(`  Remainder after R digit:     ${rem === 0n ? "0 (exact termination → S = 0)" : `${rem.toString()} ≠ 0 (non-zero remainder → S = 1)`}`);
        steps.push(`  Pre-rounding GRS value:      ${fmtGRS(resSign, mant16, G, R, S, E_res)}`);
        steps.push("");

        // Subnormal alignment if E_res < EMIN (-383)
        let stepNum = 5;
        if (E_res < EMIN) {
            const subShift = EMIN - E_res;
            steps.push(`Step ${stepNum}: Subnormal Alignment`);
            const shifted = shiftTupleRight(mant16, G, R, S, subShift);
            mant16 = shifted.mant16;
            G = shifted.G;
            R = shifted.R;
            S = shifted.S;
            E_res = EMIN;
            steps.push(`  Exponent is below Emin (${EMIN}) → shift right by ${subShift} digit(s) to E = ${EMIN} (q = ${Q_MIN}):`);
            steps.push(`  Subnormal GRS value:         ${fmtGRS(resSign, mant16, G, R, S, E_res)}`);
            steps.push("");
            stepNum += 1;
        }

        // GRS Rounding (RTTE)
        steps.push(`Step ${stepNum}: GRS Rounding (Round-to-Nearest Ties-to-Even)`);
        const r = applyGRSRounding(mant16, G, R, S);
        steps.push(`  ${r.reason}`);

        let roundedCoeff = r.rounded;
        if (roundedCoeff >= POW10_16) {
            roundedCoeff = roundedCoeff / TEN;
            E_res += 1;
            steps.push(`  Rounding carry-out → re-normalize to 1.000000000000000 × 10^${E_res}.`);
        }

        // Overflow check
        if (E_res > EMAX) {
            steps.push(`  Exponent E = ${E_res} exceeds Emax (${EMAX}) → OVERFLOW to ${resSign ? "-Infinity" : "+Infinity"}.`);
            steps.push("");
            const result = D64.encodeInfinity(resSign, { overflow: true, inexact: true });
            appendFinalStep(steps, stepNum + 1, result);
            return { result, steps, specialFlags };
        }

        // Underflow to zero check
        if (roundedCoeff === 0n) {
            steps.push(`  Result rounded to 0 below subnormal minimum → UNDERFLOW to ${resSign ? "-0" : "+0"} (q = ${Q_MIN}).`);
            steps.push("");
            const result = D64.encodeFiniteDecimal64(resSign, 0n, Q_MIN, { underflow: true, inexact: true });
            appendFinalStep(steps, stepNum + 1, result);
            return { result, steps, specialFlags };
        }

        const qRes = E_res - (PRECISION - 1);
        let finalCoeff = roundedCoeff;
        let finalQ = qRes;

        // Per IEEE 754-2008: when division is exact, adjust trailing zeros toward preferred exponent qA - qB.
        // When inexact, keep full 16-digit precision (unless clamping qRes > Q_MAX).
        if (!r.inexact) {
            const adj = D64.applyPreferredQuantum(roundedCoeff, qRes, qPref);
            finalCoeff = adj.coefficient;
            finalQ = adj.exponent;
            steps.push(`  Exact quotient adjusted toward preferred quantum (qA - qB = ${qPref}): ${signChar(resSign)}${finalCoeff.toString()} × 10^${finalQ}`);
        } else {
            steps.push(`  Inexact quotient retains 16-digit precision: ${signChar(resSign)}${finalCoeff.toString()} × 10^${finalQ}`);
        }

        const isSubnormal = (finalCoeff.toString().length - 1 + finalQ) < EMIN;
        const result = D64.encodeFiniteDecimal64(resSign, finalCoeff, finalQ, {
            inexact: r.inexact,
            underflow: r.inexact && isSubnormal
        });
        steps.push("");

        appendFinalStep(steps, stepNum + 1, result);
        return { result, steps, specialFlags };
    }

    /**
     * Main entry point for GRS Arithmetic.
     */
    function computeGRS(rawOp1, rawOp2, format = "decimal", operation = "sub") {
        const fmt = format === "hex" ? "hex" : "decimal";
        const op1 = parseOperand(rawOp1, fmt, "Operand 1");
        const op2 = parseOperand(rawOp2, fmt, "Operand 2");

        if (operation === "div") {
            return divideGRS(op1, op2, rawOp1, rawOp2, fmt);
        }
        return subtractGRS(op1, op2, rawOp1, rawOp2, fmt);
    }

    return {
        computeGRS,
        subtractGRS,
        divideGRS
    };
});
