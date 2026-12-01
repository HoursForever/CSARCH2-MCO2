/**
 * Exact Arbitrary-Precision Rounding Engine & UI Controller
 * Supports Decimal (base 10) and Binary (base 2) inputs across all 4 methods:
 *   1. Chopping (Truncation / Round toward Zero)
 *   2. Round-Up (Ceiling / Round toward +Infinity)
 *   3. Round-Down (Floor / Round toward -Infinity)
 *   4. Round-to-Nearest Ties-to-Even (RTTE)
 * Supports both Significant Digits mode and Fractional Digits (after radix point) mode.
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.RoundingEngine = api;
    }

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

            function resetOutputs() {
                chopEl.textContent = "-";
                upEl.textContent = "-";
                downEl.textContent = "-";
                rtteEl.textContent = "-";
                if (detailsEl) detailsEl.textContent = "";
            }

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

            // Preset buttons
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

    function parseBigIntBase(str, base) {
        if (!str) return 0n;
        if (base === 10) return BigInt(str);
        if (base === 2) return BigInt("0b" + str);
        throw new Error(`Unsupported base: ${base}`);
    }

    function bigIntToBase(val, base) {
        return val.toString(base);
    }

    /**
     * Parse decimal or binary string into exact { negative, digits, exp, isZero, usedScientific }.
     * Exact value = (-1)^negative * parseBigIntBase(digits, base) * base^exp.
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

        let input = trimmed;
        // For binary, also allow "1.011 * 2^-3" or "1.011 x 2^3" syntax
        if (base === 2) {
            input = input.replace(/\s*(?:\*|x|×)\s*2\^\s*([+-]?\d+)$/i, "p$1");
        }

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
     * Format an unsigned BigInt magnitude * base^exp into clean fixed-point or scientific string.
     */
    function formatRadixResult(negative, mag, exp, base, forceFracDigits = null) {
        const prefix = negative ? "-" : "";
        const s = bigIntToBase(mag, base);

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

        // Use scientific notation only for very large or very small exponents to avoid excessive zeros
        if (exp > 16 || msdExp < -12) {
            const mant = len === 1 ? s : `${s[0]}.${s.slice(1)}`;
            const expSign = msdExp >= 0 ? "+" : "";
            if (base === 2) {
                return `${prefix}${mant} × 2^${msdExp}`;
            }
            return `${prefix}${mant}e${expSign}${msdExp}`;
        }

        if (exp >= 0) {
            const intStr = s + "0".repeat(exp);
            if (forceFracDigits !== null && forceFracDigits > 0) {
                return `${prefix}${intStr}.${"0".repeat(forceFracDigits)}`;
            }
            return prefix + intStr;
        }

        // exp < 0
        const fracCount = -exp;
        if (len > fracCount) {
            return `${prefix}${s.slice(0, len - fracCount)}.${s.slice(len - fracCount)}`;
        }
        return `${prefix}0.${"0".repeat(fracCount - len)}${s}`;
    }

    /**
     * Round a number in decimal or binary using all 4 IEEE 754 rounding methods.
     * @param {string} initialValue - Input number string
     * @param {"decimal"|"binary"} baseName - Number base
     * @param {string|number} digitsInput - Target digits count
     * @param {"significant"|"fractional"} mode - Rounding precision mode
     */
    function roundAll(initialValue, baseName, digitsInput, mode = "significant") {
        const base = baseName === "binary" ? 2 : 10;
        const modeNorm = mode === "fractional" ? "fractional" : "significant";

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

        // Zero value: all 4 methods produce the same zero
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

        const L = parsed.digits.length;
        const targetExp = modeNorm === "significant" ? parsed.exp + L - targetDigits : -targetDigits;
        const drop = targetExp - parsed.exp;

        // Case 1: Exact — number already has <= target precision (no digits dropped)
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

        // Case 2: Digits are dropped (drop > 0)
        let keptInt;
        let droppedStr;
        if (drop >= L) {
            keptInt = 0n;
            droppedStr = "0".repeat(drop - L) + parsed.digits;
        } else {
            const split = L - drop;
            keptInt = parseBigIntBase(parsed.digits.slice(0, split), base);
            droppedStr = parsed.digits.slice(split);
        }

        const guardDigit = Number(droppedStr[0]);
        const restStr = droppedStr.slice(1);
        const restNonZero = base === 2 ? restStr.includes("1") : /[1-9]/.test(restStr);
        const anyDroppedNonZero = guardDigit !== 0 || restNonZero;
        const half = base === 2 ? 1 : 5;

        // 1. Chopping (Round toward zero)
        const chopInc = false;

        // 2. Round-Up (Round toward +Infinity)
        const upInc = !parsed.negative && anyDroppedNonZero;

        // 3. Round-Down (Round toward -Infinity)
        const downInc = parsed.negative && anyDroppedNonZero;

        // 4. Round-to-Nearest Ties-to-Even (RTTE)
        let rtteInc = false;
        if (guardDigit > half) {
            rtteInc = true;
        } else if (guardDigit === half) {
            if (restNonZero) {
                rtteInc = true;
            } else {
                // Exact tie -> round to make last kept digit/bit EVEN
                rtteInc = keptInt % 2n !== 0n;
            }
        }

        function finalize(increment) {
            let mag = increment ? keptInt + 1n : keptInt;
            let exp = targetExp;

            // Handle carry-out in significant-digits mode (e.g., 9.99 -> 10, 1.111_2 -> 10.0_2)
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
