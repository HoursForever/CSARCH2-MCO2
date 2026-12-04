/**
 * ============================================================================
 * Exact Arbitrary-Precision Rounding Engine & UI Controller
 * ============================================================================
 * CSARCH2 — Machine 5: Decimal 64-bit Floating-Point Machine (Group 5)
 * Specification 2: Demonstrate Rounding Methods
 *
 * Accepts a number in either Decimal (Base 10) or Binary (Base 2) format,
 * plus a target number of digits (in either Significant Digits or Fractional
 * Digits mode), and computes all four IEEE 754 rounding methods simultaneously:
 *   1. Chopping (Truncation / Round toward zero)
 *   2. Round-Up (Ceiling / Round toward +Infinity)
 *   3. Round-Down (Floor / Round toward -Infinity)
 *   4. Round-to-Nearest Ties-to-Even (RTTE)
 *
 * Uses exact BigInt integer arithmetic in both base 10 and base 2 to eliminate
 * binary IEEE float representation artifacts (e.g., 1.005 * 100 != 100.5).
 * Works in browsers (window.RoundingEngine) and Node.js (module.exports).
 * ============================================================================
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.RoundingEngine = api;
    }

    // Attach browser UI listeners only when executing inside a DOM environment
    if (typeof document !== "undefined") {
        document.addEventListener("DOMContentLoaded", () => {
            const baseEl = document.getElementById("round-base");
            const modeEl = document.getElementById("round-mode");
            const numEl = document.getElementById("round-num");
            const digitsEl = document.getElementById("round-digits");
            const btnEl = document.getElementById("round-btn");
            const clearEl = document.getElementById("round-clear-btn");
            const errEl = document.getElementById("round-error");

            const chopEl = document.getElementById("res-chop");
            const upEl = document.getElementById("res-up");
            const downEl = document.getElementById("res-down");
            const rtteEl = document.getElementById("res-rtte");
            const detailsEl = document.getElementById("round-details");

            if (!btnEl) return;

            /**
             * Synchronize placeholder text and minimum digit constraints when the user
             * switches between Decimal/Binary or Significant/Fractional precision modes.
             */
            function syncInputs() {
                const isBin = baseEl.value === "binary";
                const isFrac = modeEl && modeEl.value === "fractional";
                numEl.placeholder = isBin
                    ? "e.g., 101.1101 or -0.01101"
                    : "e.g., 12.345 or -0.00456";
                digitsEl.min = isFrac ? "0" : "1";
                if (!isFrac && Number(digitsEl.value) < 1) {
                    digitsEl.value = "1";
                }
            }

            /**
             * Clear all 4 output cells and the Guard/Sticky diagnostic banner.
             */
            function resetOutputs() {
                chopEl.textContent = "-";
                upEl.textContent = "-";
                downEl.textContent = "-";
                rtteEl.textContent = "-";
                if (detailsEl) detailsEl.textContent = "";
            }

            /**
             * Compute all four rounding results and render them in the table.
             */
            function runRounding() {
                errEl.textContent = "";
                try {
                    const mode = modeEl ? modeEl.value : "significant";
                    const res = api.roundAll(numEl.value, baseEl.value, digitsEl.value, mode);
                    chopEl.textContent = res.chopping;
                    upEl.textContent = res.roundUp;
                    downEl.textContent = res.roundDown;
                    rtteEl.textContent = res.rtte;
                    if (detailsEl) {
                        detailsEl.textContent = res.summary;
                    }
                } catch (err) {
                    resetOutputs();
                    errEl.textContent = err.message;
                }
            }

            baseEl.addEventListener("change", syncInputs);
            if (modeEl) modeEl.addEventListener("change", syncInputs);
            syncInputs();

            // Trigger calculation on button click or Enter key
            btnEl.addEventListener("click", runRounding);
            [numEl, digitsEl].forEach((el) => {
                el.addEventListener("keydown", (e) => {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        runRounding();
                    }
                });
            });

            if (clearEl) {
                clearEl.addEventListener("click", () => {
                    numEl.value = "";
                    errEl.textContent = "";
                    resetOutputs();
                    numEl.focus();
                });
            }

            // Bind one-click test-case preset chips (auto-switches format, mode, value, digits)
            document.querySelectorAll("[data-round-preset]").forEach((chip) => {
                chip.addEventListener("click", () => {
                    baseEl.value = chip.getAttribute("data-round-base") || "decimal";
                    if (modeEl && chip.getAttribute("data-round-mode")) {
                        modeEl.value = chip.getAttribute("data-round-mode");
                    }
                    syncInputs();
                    numEl.value = chip.getAttribute("data-round-preset");
                    digitsEl.value = chip.getAttribute("data-round-digits") || "3";
                    runRounding();
                });
            });
        });
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    /**
     * Parse an unsigned digit string in base 10 or base 2 into a BigInt.
     * @param {string} str - Unsigned digits in the given radix.
     * @param {2|10} base - Radix (2 or 10).
     * @returns {bigint}
     */
    function parseBigIntBase(str, base) {
        if (!str) return 0n;
        if (base === 10) return BigInt(str);
        if (base === 2) return BigInt("0b" + str);
        throw new Error(`Unsupported base: ${base}`);
    }

    /**
     * Convert a non-negative BigInt to a string in base 10 or base 2.
     * @param {bigint} val
     * @param {2|10} base
     * @returns {string}
     */
    function bigIntToBase(val, base) {
        return val.toString(base);
    }

    /**
     * Parse a decimal or binary number string into an exact normalized representation:
     *   exact value = (-1)^negative * parseBigIntBase(digits, base) * base^exp
     * Supports signed fixed-point numbers (e.g., -12.345, -101.1101) as well as
     * scientific notation (e.g., 1.25e-3 for decimal; 1.011p-2 or 1.011 * 2^-2 for binary).
     *
     * @param {string} rawInput - Input string from user.
     * @param {2|10} base - Number base (2 = binary, 10 = decimal).
     * @returns {{ negative: boolean, digits: string, exp: number, isZero: boolean, usedScientific: boolean }}
     */
    function parseRadixNumber(rawInput, base) {
        if (typeof rawInput !== "string") {
            throw new Error("Number input must be a string.");
        }
        const trimmed = rawInput.trim();
        if (trimmed === "") {
            throw new Error(
                base === 2
                    ? "Please enter a binary number (e.g., 101.1101 or -0.01101)."
                    : "Please enter a decimal number (e.g., 12.345 or -0.00456)."
            );
        }

        // Normalize binary power-of-2 shorthand ("* 2^k", "x 2^k", "× 2^k") to "p<k>"
        let input = trimmed;
        if (base === 2) {
            input = input.replace(/\s*(?:\*|x|×)\s*2\^\s*([+-]?\d+)$/i, "p$1");
        }

        // Strict character validation per radix (rejects e.g. digit '2' in binary mode)
        const pattern =
            base === 2
                ? /^([+-]?)(?:([01]+)(?:\.([01]*))?|\.([01]+))(?:[eEpP]([+-]?\d+))?$/
                : /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/;

        const match = pattern.exec(input);
        if (!match) {
            throw new Error(
                base === 2
                    ? `Invalid binary number "${trimmed}". Use only 0 and 1 (e.g., 101.1101, -0.0101, 1.011p-2).`
                    : `Invalid decimal number "${trimmed}". Use digits 0-9 (e.g., 12.345, -0.00456, 1.25e-3).`
            );
        }

        const negative = match[1] === "-";
        const intPart = match[2] || "";
        const fracPart = match[3] !== undefined ? match[3] : (match[4] || "");
        const expPart = match[5];

        const expOffset = expPart !== undefined ? Number(expPart) : 0;
        if (!Number.isSafeInteger(expOffset)) {
            throw new Error("Exponent is out of supported range.");
        }

        // Strip leading zeros; track place value of the rightmost digit via exp
        const rawDigits = (intPart + fracPart).replace(/^0+/, "");
        const exp = expOffset - fracPart.length;

        if (rawDigits === "") {
            return {
                negative,
                digits: "0",
                exp: 0,
                isZero: true,
                usedScientific: expPart !== undefined
            };
        }

        return {
            negative,
            digits: rawDigits,
            exp,
            isZero: false,
            usedScientific: expPart !== undefined
        };
    }

    /**
     * Format an exact rounded result (-1)^negative * mag * base^exp into clean
     * fixed-point notation (or scientific notation for extreme exponents).
     *
     * @param {boolean} negative - Sign flag.
     * @param {bigint} mag - Rounded unsigned magnitude.
     * @param {number} exp - Place-value exponent of the LSB in the given base.
     * @param {2|10} base - Radix (2 or 10).
     * @param {number|null} [forceFracDigits=null] - Exact fractional digit count in fractional mode.
     * @returns {string} Formatted numeric string.
     */
    function formatRadixResult(negative, mag, exp, base, forceFracDigits = null) {
        const prefix = negative ? "-" : "";
        const s = bigIntToBase(mag, base);

        // Zero formatting preserves sign and requested trailing fractional zeros
        if (mag === 0n) {
            if (forceFracDigits !== null && forceFracDigits > 0) {
                return `${prefix}0.${"0".repeat(forceFracDigits)}`;
            }
            if (exp < 0) {
                const fracZeros = Math.min(-exp, 30);
                return `${prefix}0.${"0".repeat(fracZeros)}`;
            }
            return `${prefix}0`;
        }

        const len = s.length;
        const msdExp = exp + len - 1;

        // Fall back to scientific notation only when fixed-point would spam long runs of zeros
        if (exp > 16 || msdExp < -12) {
            const mant = len === 1 ? s : `${s[0]}.${s.slice(1)}`;
            const expSign = msdExp >= 0 ? "+" : "";
            if (base === 2) {
                return `${prefix}${mant} × 2^${msdExp}`;
            }
            return `${prefix}${mant}e${expSign}${msdExp}`;
        }

        // Fixed-point integer (exp >= 0)
        if (exp >= 0) {
            const intStr = s + "0".repeat(exp);
            if (forceFracDigits !== null && forceFracDigits > 0) {
                return `${prefix}${intStr}.${"0".repeat(forceFracDigits)}`;
            }
            return prefix + intStr;
        }

        // Fixed-point with fractional digits (exp < 0)
        const fracCount = -exp;
        if (len > fracCount) {
            return `${prefix}${s.slice(0, len - fracCount)}.${s.slice(len - fracCount)}`;
        }
        return `${prefix}0.${"0".repeat(fracCount - len)}${s}`;
    }

    /**
     * Compute all four IEEE 754 rounding methods for a decimal or binary input.
     *
     * @param {string} initialValue - Raw input number string.
     * @param {"decimal"|"binary"} baseName - Input radix selector.
     * @param {string|number} digitsInput - Target digit count.
     * @param {"significant"|"fractional"} [mode="significant"] - Precision interpretation mode.
     * @returns {{ chopping: string, roundUp: string, roundDown: string, rtte: string, summary: string }}
     */
    function roundAll(initialValue, baseName, digitsInput, mode = "significant") {
        const base = baseName === "binary" ? 2 : 10;
        const modeNorm = mode === "fractional" ? "fractional" : "significant";

        // Validate target digit count
        const digitsStr = String(digitsInput).trim();
        if (digitsStr === "") {
            throw new Error("Please enter the target number of digits.");
        }
        const targetDigits = Number(digitsStr);
        if (!Number.isInteger(targetDigits)) {
            throw new Error("Target number of digits must be an integer.");
        }
        if (modeNorm === "significant" && targetDigits < 1) {
            throw new Error("Significant digits count must be at least 1.");
        }
        if (modeNorm === "fractional" && targetDigits < 0) {
            throw new Error("Fractional digits count cannot be negative.");
        }
        if (targetDigits > 200) {
            throw new Error("Target number of digits cannot exceed 200.");
        }

        const parsed = parseRadixNumber(initialValue, base);
        const unitLabel = base === 2 ? "bit" : "digit";
        const baseLabel = base === 2 ? "Binary (Base 2)" : "Decimal (Base 10)";

        // Zero is exact under every rounding method
        if (parsed.isZero) {
            let zeroFormatted;
            if (modeNorm === "fractional") {
                zeroFormatted = formatRadixResult(parsed.negative, 0n, -targetDigits, base, targetDigits);
            } else {
                const fracZeros = targetDigits > 1 ? targetDigits - 1 : 0;
                zeroFormatted = formatRadixResult(parsed.negative, 0n, -fracZeros, base, fracZeros);
            }
            return {
                chopping: zeroFormatted,
                roundUp: zeroFormatted,
                roundDown: zeroFormatted,
                rtte: zeroFormatted,
                summary: `${baseLabel} | Value is zero (exact; no rounding needed).`
            };
        }

        // Determine the exponent of the target least-significant kept digit (targetExp)
        // and how many digits must be dropped from the right (drop).
        const L = parsed.digits.length;
        const targetExp = modeNorm === "significant" ? parsed.exp + L - targetDigits : -targetDigits;
        const drop = targetExp - parsed.exp;

        // Case 1: Input already fits within target precision (drop <= 0) -> exact, pad trailing zeros
        if (drop <= 0) {
            const padZeros = -drop;
            const paddedStr = parsed.digits + "0".repeat(padZeros);
            const paddedMag = parseBigIntBase(paddedStr, base);
            const exactFormatted = formatRadixResult(
                parsed.negative,
                paddedMag,
                targetExp,
                base,
                modeNorm === "fractional" ? targetDigits : null
            );
            return {
                chopping: exactFormatted,
                roundUp: exactFormatted,
                roundDown: exactFormatted,
                rtte: exactFormatted,
                summary: `${baseLabel} | Exact at ${targetDigits} ${modeNorm} ${unitLabel}(s) (no dropped ${unitLabel}s).`
            };
        }

        // Case 2: Split digits into kept integer part and dropped remainder string
        let keptInt;
        let droppedStr;
        if (drop >= L) {
            // All significant digits are to the right of targetExp (fractional mode on small magnitudes)
            keptInt = 0n;
            droppedStr = "0".repeat(drop - L) + parsed.digits;
        } else {
            const split = L - drop;
            keptInt = parseBigIntBase(parsed.digits.slice(0, split), base);
            droppedStr = parsed.digits.slice(split);
        }

        // Extract Guard (first dropped digit) and Sticky (whether any subsequent digit is non-zero)
        const guardDigit = Number(droppedStr[0]);
        const restStr = droppedStr.slice(1);
        const restNonZero = base === 2 ? restStr.includes("1") : /[1-9]/.test(restStr);
        const anyDroppedNonZero = guardDigit !== 0 || restNonZero;
        const half = base === 2 ? 1 : 5; // Exact midpoint digit: 5 in base 10, 1 in base 2

        // --- Evaluate the 4 IEEE 754 Rounding Decisions (whether to increment |keptInt| by 1) ---

        // 1. Chopping (Round toward zero): never increments magnitude
        const chopInc = false;

        // 2. Round-Up (Round toward +Infinity): increments positive numbers with non-zero remainder;
        //    negative numbers move toward +Infinity simply by truncating magnitude.
        const upInc = !parsed.negative && anyDroppedNonZero;

        // 3. Round-Down (Round toward -Infinity): increments negative numbers with non-zero remainder;
        //    positive numbers move toward -Infinity simply by truncating magnitude.
        const downInc = parsed.negative && anyDroppedNonZero;

        // 4. Round-to-Nearest Ties-to-Even (RTTE):
        //    - > half -> increment magnitude
        //    - < half -> keep magnitude
        //    - exact half -> increment only if kept LSB is odd (making the result even)
        let rtteInc = false;
        if (guardDigit > half) {
            rtteInc = true;
        } else if (guardDigit === half) {
            if (restNonZero) {
                rtteInc = true;
            } else {
                rtteInc = keptInt % 2n !== 0n;
            }
        }

        /**
         * Apply rounding increment and normalize significant-digit carry-outs
         * (e.g., 9.99 rounded to 2 sig digits -> 100 * 10^-1 -> 10 * 10^0 = "10";
         *        1.111_2 rounded to 3 sig bits -> 1000_2 * 2^-2 -> 100_2 * 2^-1 = "10.0").
         */
        function finalize(increment) {
            let mag = increment ? keptInt + 1n : keptInt;
            let exp = targetExp;

            if (modeNorm === "significant" && mag > 0n) {
                const magStr = bigIntToBase(mag, base);
                if (magStr.length > targetDigits) {
                    mag = mag / BigInt(base);
                    exp += 1;
                }
            }

            return formatRadixResult(
                parsed.negative,
                mag,
                exp,
                base,
                modeNorm === "fractional" ? targetDigits : null
            );
        }

        // Build an educational breakdown banner explaining the rounding decision
        const keptDisplay = bigIntToBase(keptInt, base);
        const tieNote =
            guardDigit === half && !restNonZero
                ? `Exact tie (last kept ${unitLabel} is ${keptInt % 2n === 0n ? "even → keep" : "odd → round up"})`
                : guardDigit > half || (guardDigit === half && restNonZero)
                ? "Dropped part > half → RTTE rounds away from zero"
                : anyDroppedNonZero
                ? "Dropped part < half → RTTE truncates"
                : "Dropped part is all zeros (exact)";

        const summary = `${baseLabel} | Mode: ${modeNorm} (${targetDigits}) | Kept: ${keptDisplay} | Dropped: ${droppedStr} (Guard = ${guardDigit}, Sticky = ${restNonZero ? 1 : 0}) | ${tieNote}`;

        return {
            chopping: finalize(chopInc),
            roundUp: finalize(upInc),
            roundDown: finalize(downInc),
            rtte: finalize(rtteInc),
            summary
        };
    }

    return {
        parseRadixNumber,
        formatRadixResult,
        roundAll
    };
});
