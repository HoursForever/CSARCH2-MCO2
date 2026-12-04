/**
 * ============================================================================
 * Core IEEE 754-2008 Decimal64 (Densely Packed Decimal) Engine
 * ============================================================================
 * CSARCH2 — Machine 5: Decimal 64-bit Floating-Point Machine (Group 5)
 *
 * Bit Layout (64 bits total, MSB bit 63 down to LSB bit 0):
 *   - Sign bit (S):               1 bit   [bit 63]      0 = +, 1 = -
 *   - Combination field (G0..G4): 5 bits  [bits 62..58] encodes top 2 exp bits + MSD (or Inf/NaN)
 *   - Exponent continuation:      8 bits  [bits 57..50] lower 8 bits of 10-bit biased exponent
 *   - Coefficient continuation:  50 bits  [bits 49..0]  five 10-bit DPD declets (15 decimal digits)
 *
 * Format Parameters (IEEE 754-2008 Section 3.5.2):
 *   - Precision (p):   16 significant decimal digits (MSD + 15 trailing digits)
 *   - Exponent Bias:   398 (biased exponent E_biased in [0, 767])
 *   - Quantum range:   q in [-398, +369]  (value = (-1)^S * coefficient * 10^q)
 *   - Scientific exp:  Emin = -383, Emax = +384
 *
 * Uses native JavaScript BigInt for exact arbitrary-precision integer math
 * with zero external dependencies. Supports both browser globals (window.Decimal64)
 * and Node.js CommonJS (module.exports) for automated testing.
 * ============================================================================
 */
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.Decimal64 = factory();
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    // IEEE 754-2008 Decimal64 architectural constants
    const PRECISION = 16; // Total decimal digits in significand (1 MSD + 5 * 3 DPD digits)
    const BIAS = 398;     // Added to unbiased quantum q to produce 10-bit biased exponent
    const EMIN = -383;    // Minimum normal scientific exponent (smallest normal = 1.0 * 10^-383)
    const EMAX = 384;     // Maximum normal scientific exponent (largest normal = 9.999...9 * 10^384)
    const Q_MIN = -398;   // Minimum quantum exponent: EMIN - (PRECISION - 1)
    const Q_MAX = 369;    // Maximum quantum exponent: EMAX - (PRECISION - 1)
    const TEN = 10n;

    /**
     * Compute exact BigInt power of 10 (10^n).
     * @param {number} n - Non-negative integer exponent.
     * @returns {bigint} 10n ** BigInt(n) (or 1n if n <= 0).
     */
    function pow10(n) {
        if (n <= 0) return 1n;
        return TEN ** BigInt(n);
    }

    /**
     * Encode 3 decimal digits ("000".."999") into a 10-bit Densely Packed Decimal (DPD) declet.
     *
     * Each decimal digit is first expanded to 4-bit BCD:
     *   Digit 0 = (a, b, c, d), Digit 1 = (e, f, g, h), Digit 2 = (i, j, k, m).
     * Because digits 0..7 have leading bit 0 and digits 8..9 have leading bits 100x,
     * the 3 indicator bits (a, e, i) classify how many digits are >= 8 and compress
     * 12 BCD bits losslessly into 10 DPD bits (p, q, r, s, t, u, v, w, x, y).
     *
     * @param {string} threeDigitStr - Exactly 3 decimal digits.
     * @returns {string} 10-character binary string representing the DPD declet.
     */
    function decimalToDPD(threeDigitStr) {
        if (!/^\d{3}$/.test(threeDigitStr)) {
            throw new Error(`Invalid 3-digit declet: "${threeDigitStr}"`);
        }

        // Convert the 3 decimal digits into a 12-bit BCD string
        const bcd = [...threeDigitStr]
            .map((ch) => Number(ch).toString(2).padStart(4, "0"))
            .join("");

        // Extract individual BCD bit groups:
        // Digit 0: a(0) b(1) c(2) d(3)
        // Digit 1: e(4) f(5) g(6) h(7)
        // Digit 2: i(8) j(9) k(10) m(11)
        const aei = bcd[0] + bcd[4] + bcd[8]; // Indicator bits for digits >= 8
        const bcd0 = bcd.slice(1, 4);        // b c d
        const d = bcd[3];                    // LSB of digit 0
        const fgh = bcd.slice(5, 8);         // f g h
        const fg = bcd.slice(5, 7);          // f g
        const h = bcd[7];                    // LSB of digit 1
        const jkm = bcd.slice(9, 12);        // j k m
        const jk = bcd.slice(9, 11);         // j k
        const m = bcd[11];                   // LSB of digit 2

        // IEEE 754-2008 Table 3.3 — BCD-to-DPD compression mapping
        switch (aei) {
            case "000": return `${bcd0}${fgh}0${jkm}`;       // All three digits in 0..7 (v=0)
            case "001": return `${bcd0}${fgh}100${m}`;       // Only digit 2 in 8..9 (v=1, wx=00)
            case "010": return `${bcd0}${jk}${h}101${m}`;    // Only digit 1 in 8..9 (v=1, wx=01)
            case "011": return `${bcd0}10${h}111${m}`;       // Digits 1 & 2 in 8..9 (v=1, wx=11, st=10)
            case "100": return `${jk}${d}${fgh}110${m}`;     // Only digit 0 in 8..9 (v=1, wx=10)
            case "101": return `${fg}${d}01${h}111${m}`;     // Digits 0 & 2 in 8..9 (v=1, wx=11, st=01)
            case "110": return `${jk}${d}00${h}111${m}`;     // Digits 0 & 1 in 8..9 (v=1, wx=11, st=00)
            case "111": return `00${d}11${h}111${m}`;        // All three digits in 8..9 (v=1, wx=11, st=11)
            default:
                throw new Error(`Unexpected DPD pattern: ${aei}`);
        }
    }

    /**
     * Decode a 10-bit Densely Packed Decimal (DPD) declet back into 3 decimal digits.
     * Implements IEEE 754-2008 Table 3.4 using indicator bits v, w, x, s, t.
     *
     * @param {string} tenBitStr - Exactly 10 binary digits ('0' or '1').
     * @returns {string} 3-digit decimal string ("000".."999").
     */
    function dpdToDecimal(tenBitStr) {
        if (!/^[01]{10}$/.test(tenBitStr)) {
            throw new Error(`Invalid 10-bit DPD declet: "${tenBitStr}"`);
        }

        // DPD bit labels: p(0) q(1) r(2) s(3) t(4) u(5) v(6) w(7) x(8) y(9)
        const pqr = tenBitStr.slice(0, 3);
        const pq = tenBitStr.slice(0, 2);
        const r = tenBitStr[2];
        const stu = tenBitStr.slice(3, 6);
        const st = tenBitStr.slice(3, 5);
        const u = tenBitStr[5];
        const v = tenBitStr[6];
        const wx = tenBitStr.slice(7, 9);
        const wxy = tenBitStr.slice(7, 10);
        const y = tenBitStr[9];

        let d0Bits, d1Bits, d2Bits;

        // Reconstruct 4-bit BCD for each of the 3 decimal digits
        if (v === "0") {
            // Case 000: all three digits < 8
            d0Bits = "0" + pqr;
            d1Bits = "0" + stu;
            d2Bits = "0" + wxy;
        } else if (wx === "00") {
            // Case 001: digit 2 is 8 or 9
            d0Bits = "0" + pqr;
            d1Bits = "0" + stu;
            d2Bits = "100" + y;
        } else if (wx === "01") {
            // Case 010: digit 1 is 8 or 9
            d0Bits = "0" + pqr;
            d1Bits = "100" + u;
            d2Bits = "0" + st + y;
        } else if (wx === "10") {
            // Case 100: digit 0 is 8 or 9
            d0Bits = "100" + r;
            d1Bits = "0" + stu;
            d2Bits = "0" + pq + y;
        } else {
            // v === "1" && wx === "11": two or three digits are 8 or 9; inspect s,t
            if (st === "00") {
                // Case 110: digits 0 & 1 are 8 or 9
                d0Bits = "100" + r;
                d1Bits = "100" + u;
                d2Bits = "0" + pq + y;
            } else if (st === "01") {
                // Case 101: digits 0 & 2 are 8 or 9
                d0Bits = "100" + r;
                d1Bits = "0" + pq + u;
                d2Bits = "100" + y;
            } else if (st === "10") {
                // Case 011: digits 1 & 2 are 8 or 9
                d0Bits = "0" + pqr;
                d1Bits = "100" + u;
                d2Bits = "100" + y;
            } else {
                // Case 111 (st === "11"): all three digits are 8 or 9
                d0Bits = "100" + r;
                d1Bits = "100" + u;
                d2Bits = "100" + y;
            }
        }

        const d0 = parseInt(d0Bits, 2);
        const d1 = parseInt(d1Bits, 2);
        const d2 = parseInt(d2Bits, 2);
        return `${d0}${d1}${d2}`;
    }

    /**
     * Perform exact Round-to-Nearest Ties-to-Even (RTTE) right-shift on an unsigned BigInt.
     * Drops `dropDigits` decimal digits from the right in a single rounding step
     * (preventing double-rounding errors near subnormal boundaries).
     *
     * @param {bigint} val - Non-negative integer significand.
     * @param {number} dropDigits - Number of base-10 digits to discard from the right.
     * @returns {{ rounded: bigint, inexact: boolean }} Rounded integer and inexact flag.
     */
    function roundBigIntRightRTTE(val, dropDigits) {
        if (dropDigits <= 0) {
            return { rounded: val, inexact: false };
        }
        if (val === 0n) {
            return { rounded: 0n, inexact: false };
        }
        const s = val.toString();

        // If dropping more digits than exist, the guard digit is 0 (< 0.5), so value rounds to 0
        if (dropDigits > s.length) {
            return { rounded: 0n, inexact: true };
        }

        // Partition digits into kept prefix, guard digit (first dropped), and trailing sticky digits
        let kept, guard, restStr;
        if (dropDigits === s.length) {
            kept = 0n;
            guard = Number(s[0]);
            restStr = s.slice(1);
        } else {
            const split = s.length - dropDigits;
            kept = BigInt(s.slice(0, split));
            guard = Number(s[split]);
            restStr = s.slice(split + 1);
        }

        const restNonZero = /[1-9]/.test(restStr);
        const inexact = guard !== 0 || restNonZero;

        // IEEE 754 RTTE rule: round up if > 0.5, or if exact 0.5 and kept LSB is odd
        const roundUp =
            guard > 5 ||
            (guard === 5 && (restNonZero || kept % 2n !== 0n));

        return {
            rounded: roundUp ? kept + 1n : kept,
            inexact
        };
    }

    /**
     * Format a finite Decimal64 value (-1)^sign * coeff * 10^q into:
     *   1. IEEE 754-2008 canonical decimal string (matches libmpdec / Python Decimal),
     *   2. Human-readable scientific form (e.g., "-1.2345 × 10^2").
     *
     * @param {number} sign - 0 for positive, 1 for negative.
     * @param {bigint} coeff - Unsigned integer significand (0 <= coeff < 10^16).
     * @param {number} q - Unbiased quantum exponent in [-398, 369].
     * @returns {{ decimalString: string, scientificString: string }}
     */
    function formatFiniteStrings(sign, coeff, q) {
        const prefix = sign ? "-" : "";
        const s = coeff.toString();
        const len = s.length;
        const adjExp = q + len - 1; // Scientific exponent of the leading digit

        // IEEE 754-2008 Section 5.12.2 conversion-to-character display threshold
        let decimalString;
        if (q <= 0 && adjExp >= -6) {
            if (q === 0) {
                decimalString = prefix + s;
            } else if (len > -q) {
                decimalString = prefix + s.slice(0, len + q) + "." + s.slice(len + q);
            } else {
                decimalString = prefix + "0." + "0".repeat(-q - len) + s;
            }
        } else {
            const mant = len === 1 ? s : `${s[0]}.${s.slice(1)}`;
            const expSign = adjExp >= 0 ? "+" : "";
            decimalString = `${prefix}${mant}E${expSign}${adjExp}`;
        }

        // Compact scientific display for the Field Breakdown table
        let scientificString;
        if (coeff === 0n) {
            scientificString = `${prefix}0 × 10^${q}`;
        } else {
            const trimmed = s.replace(/0+$/, "");
            const mant = trimmed.length === 1 ? trimmed : `${trimmed[0]}.${trimmed.slice(1)}`;
            scientificString = `${prefix}${mant} × 10^${adjExp}`;
        }

        return { decimalString, scientificString };
    }

    /**
     * Convert a compact 64-bit binary string into a zero-padded 16-character uppercase hex string.
     * @param {string} binaryCompact - 64 binary characters.
     * @returns {string} 16-char uppercase hexadecimal string.
     */
    function buildHexFromBits(binaryCompact) {
        return BigInt("0b" + binaryCompact)
            .toString(16)
            .toUpperCase()
            .padStart(16, "0");
    }

    /**
     * Construct a canonical IEEE 754 Decimal64 Infinity representation.
     * Encoding: Combination = 11110, Exponent Continuation = 00000000, Declets = all 0s.
     *   +Infinity -> 7800000000000000 | -Infinity -> F800000000000000
     *
     * @param {number|boolean} sign - 0/false for +Infinity, 1/true for -Infinity.
     * @param {object} [flags] - Optional IEEE 754 status flags (overflow, underflow, inexact).
     * @returns {object} Encoded Decimal64 descriptor object.
     */
    function encodeInfinity(sign, flags = {}) {
        const s = sign ? 1 : 0;
        const signBit = String(s);
        const combination = "11110";
        const expCont = "00000000";
        const dpdDeclets = Array(5).fill("0000000000");
        const binarySpaced = [signBit, combination, expCont, ...dpdDeclets].join(" ");
        const binaryCompact = binarySpaced.replace(/ /g, "");
        return {
            kind: "infinity",
            classification: s ? "Negative Infinity" : "Positive Infinity",
            sign: s,
            signBit,
            coefficient: null,
            coeffPadded: null,
            exponent: null,
            biasedExponent: null,
            combination,
            expCont,
            dpdDeclets,
            binarySpaced,
            binaryCompact,
            hex: buildHexFromBits(binaryCompact),
            decimalString: s ? "-Infinity" : "Infinity",
            scientificString: s ? "-∞" : "+∞",
            payload: null,
            flags: {
                overflow: Boolean(flags.overflow),
                underflow: Boolean(flags.underflow),
                inexact: Boolean(flags.inexact)
            }
        };
    }

    /**
     * Construct a canonical IEEE 754 Decimal64 Quiet NaN (qNaN) or Signaling NaN (sNaN).
     * Encoding: Combination = 11111; Bit 57 (G5 / expCont[0]) = 0 for qNaN, 1 for sNaN.
     *   +qNaN -> 7C00000000000000 | +sNaN -> 7E00000000000000
     *
     * @param {number|boolean} [sign=0] - Sign bit (0 or 1).
     * @param {boolean} [signaling=false] - True for sNaN, false for qNaN.
     * @param {bigint} [payload=0n] - Optional 15-digit diagnostic payload.
     * @param {object} [flags] - Optional status flags.
     * @returns {object} Encoded Decimal64 descriptor object.
     */
    function encodeNaN(sign = 0, signaling = false, payload = 0n, flags = {}) {
        const s = sign ? 1 : 0;
        const signBit = String(s);
        const combination = "11111";
        const expCont = (signaling ? "1" : "0") + "0000000";

        // Pack optional 15-digit decimal payload across the five 10-bit DPD declets
        const payloadVal = payload > 0n ? payload % pow10(15) : 0n;
        const payloadStr = payloadVal.toString().padStart(15, "0");
        const dpdDeclets = [];
        for (let i = 0; i < 5; i++) {
            dpdDeclets.push(decimalToDPD(payloadStr.slice(i * 3, i * 3 + 3)));
        }

        const binarySpaced = [signBit, combination, expCont, ...dpdDeclets].join(" ");
        const binaryCompact = binarySpaced.replace(/ /g, "");
        const label = signaling ? "sNaN" : "qNaN";

        return {
            kind: signaling ? "snan" : "qnan",
            classification: signaling ? "Signaling NaN (sNaN)" : "Quiet NaN (qNaN)",
            sign: s,
            signBit,
            coefficient: null,
            coeffPadded: null,
            exponent: null,
            biasedExponent: null,
            combination,
            expCont,
            dpdDeclets,
            binarySpaced,
            binaryCompact,
            hex: buildHexFromBits(binaryCompact),
            decimalString: (s ? "-" : "") + label,
            scientificString: (s ? "-" : "") + label,
            payload: payloadVal,
            flags: {
                overflow: Boolean(flags.overflow),
                underflow: Boolean(flags.underflow),
                inexact: Boolean(flags.inexact)
            }
        };
    }

    /**
     * Encode an arbitrary finite decimal value (-1)^sign * coeffInput * 10^qInput
     * into IEEE 754-2008 Decimal64 with RTTE rounding, exponent clamping,
     * subnormal handling, overflow (-> ±Infinity), and underflow (-> ±0).
     *
     * @param {number|boolean} sign - 0 (+) or 1 (-).
     * @param {bigint|number|string} coeffInput - Unsigned significand integer.
     * @param {number} qInput - Unbiased power-of-10 quantum exponent.
     * @param {object} [extraFlags] - Upstream flags to propagate.
     * @returns {object} Encoded Decimal64 descriptor object.
     */
    function encodeFiniteDecimal64(sign, coeffInput, qInput, extraFlags = {}) {
        const s = sign ? 1 : 0;
        let coeff = BigInt(coeffInput);
        if (coeff < 0n) coeff = -coeff;
        let q = Number(qInput);

        let inexact = Boolean(extraFlags.inexact);
        let underflow = Boolean(extraFlags.underflow);

        // Zero value: clamp quantum exponent into representable range [Q_MIN, Q_MAX]
        if (coeff === 0n) {
            q = Math.max(Q_MIN, Math.min(Q_MAX, q));
            return packFiniteBits(s, 0n, q, { overflow: false, underflow, inexact });
        }

        // Combine precision truncation (>16 digits) and subnormal floor (q < Q_MIN) into ONE
        // single right-shift rounding step so values near 10^-398 are never double-rounded.
        const strLen = coeff.toString().length;
        const dropForPrec = Math.max(0, strLen - PRECISION);
        const dropForMinQ = Math.max(0, Q_MIN - q);
        const totalDrop = Math.max(dropForPrec, dropForMinQ);

        if (totalDrop > 0) {
            const res = roundBigIntRightRTTE(coeff, totalDrop);
            coeff = res.rounded;
            q += totalDrop;
            if (res.inexact) inexact = true;

            // Carry-out from 9999999999999999 + 1 -> 10000000000000000 (17 digits):
            // divide by 10 exactly and increment quantum q.
            if (coeff >= pow10(PRECISION)) {
                coeff = coeff / TEN;
                q += 1;
            }
        }

        // Check whether rounding down/subnormal underflowed completely to zero
        if (coeff === 0n) {
            q = Math.max(Q_MIN, Math.min(Q_MAX, q));
            if (inexact) underflow = true;
            return packFiniteBits(s, 0n, q, { overflow: false, underflow, inexact });
        }

        // Exponent clamping (IEEE 754-2008): when q > Q_MAX (369), absorb excess exponent
        // by appending trailing zeros to the significand if it still fits within 16 digits;
        // otherwise, the value exceeds 9.999999999999999e384 and overflows to ±Infinity.
        if (q > Q_MAX) {
            const len = coeff.toString().length;
            const shift = q - Q_MAX;
            if (len + shift <= PRECISION) {
                coeff = coeff * pow10(shift);
                q = Q_MAX;
            } else {
                return encodeInfinity(s, { overflow: true, underflow: false, inexact: true });
            }
        }

        // Flag IEEE 754 underflow when an inexact result lands in the subnormal range (< 10^-383)
        const adjExp = coeff.toString().length - 1 + q;
        if (adjExp < EMIN && inexact) {
            underflow = true;
        }

        return packFiniteBits(s, coeff, q, { overflow: false, underflow, inexact });
    }

    /**
     * Pack a validated finite Decimal64 triple (sign, 0 <= coeff < 10^16, -398 <= q <= 369)
     * into the 64-bit DPD binary layout and compute its classification and hex encoding.
     *
     * Combination field (G0..G4) packing rules:
     *   - If MSD in 0..7: G0..G1 = top 2 bits of biased exponent, G2..G4 = 3-bit MSD
     *   - If MSD in 8..9: G0..G1 = "11", G2..G3 = top 2 bits of biased exponent, G4 = MSD - 8
     */
    function packFiniteBits(s, coeff, q, flags) {
        const signBit = String(s);
        const coeffPadded = coeff.toString().padStart(PRECISION, "0");
        const msd = Number(coeffPadded[0]);

        // Bias quantum q by +398 to obtain a 10-bit unsigned exponent in [0, 767]
        const biasedExponent = q + BIAS;
        const expBin = biasedExponent.toString(2).padStart(10, "0");
        const top2 = expBin.slice(0, 2);   // Top 2 exponent bits stored in Combination field
        const expCont = expBin.slice(2);   // Lower 8 exponent bits stored in Exponent Continuation

        let combination;
        if (msd < 8) {
            combination = top2 + msd.toString(2).padStart(3, "0");
        } else {
            combination = "11" + top2 + (msd === 9 ? "1" : "0");
        }

        // Encode the remaining 15 coefficient digits as five 3-digit DPD declets (50 bits)
        const dpdDeclets = [];
        for (let i = 0; i < 5; i++) {
            dpdDeclets.push(decimalToDPD(coeffPadded.slice(1 + i * 3, 1 + (i + 1) * 3)));
        }

        // Proper spacing: 1 (Sign) | 5 (Combination) | 8 (Exp Cont.) | 10 x 5 (DPD Declets)
        const binarySpaced = [signBit, combination, expCont, ...dpdDeclets].join(" ");
        const binaryCompact = binarySpaced.replace(/ /g, "");
        const hex = buildHexFromBits(binaryCompact);

        // Classify finite value per IEEE 754-2008: subnormal iff 0 < |x| < 10^Emin (10^-383)
        let kind, classification;
        if (coeff === 0n) {
            kind = "zero";
            classification = s ? "Negative Zero" : "Positive Zero";
        } else {
            const adjExp = coeff.toString().length - 1 + q;
            if (adjExp < EMIN) {
                kind = "subnormal";
                classification = s ? "Negative Subnormal" : "Positive Subnormal";
            } else {
                kind = "normal";
                classification = s ? "Negative Normal" : "Positive Normal";
            }
        }

        const { decimalString, scientificString } = formatFiniteStrings(s, coeff, q);

        return {
            kind,
            classification,
            sign: s,
            signBit,
            coefficient: coeff,
            coeffPadded,
            exponent: q,
            biasedExponent,
            combination,
            expCont,
            dpdDeclets,
            binarySpaced,
            binaryCompact,
            hex,
            decimalString,
            scientificString,
            payload: null,
            flags: {
                overflow: Boolean(flags.overflow),
                underflow: Boolean(flags.underflow),
                inexact: Boolean(flags.inexact)
            }
        };
    }

    /**
     * Parse a user-supplied decimal string (including scientific notation and special values
     * Infinity, -Infinity, NaN, qNaN, sNaN) and encode it into IEEE 754 Decimal64.
     *
     * @param {string} rawInput - Decimal input string.
     * @returns {object} Encoded Decimal64 descriptor object.
     */
    function convertDecimalToDecimal64(rawInput) {
        if (typeof rawInput !== "string") {
            throw new Error("Input must be a string.");
        }
        const input = rawInput.trim();
        if (input === "") {
            throw new Error("Please enter a decimal number (e.g., -123.45, 0.1, 1.5e-10, Infinity, NaN).");
        }

        // Recognize IEEE 754 special keywords case-insensitively
        const lower = input.toLowerCase();
        if (lower === "inf" || lower === "+inf" || lower === "infinity" || lower === "+infinity") {
            return encodeInfinity(0);
        }
        if (lower === "-inf" || lower === "-infinity") {
            return encodeInfinity(1);
        }
        if (lower === "nan" || lower === "+nan" || lower === "qnan" || lower === "+qnan") {
            return encodeNaN(0, false);
        }
        if (lower === "-nan" || lower === "-qnan") {
            return encodeNaN(1, false);
        }
        if (lower === "snan" || lower === "+snan") {
            return encodeNaN(0, true);
        }
        if (lower === "-snan") {
            return encodeNaN(1, true);
        }

        // Validate standard decimal syntax: optional sign, integer/fraction digits, optional e/E exponent
        const match = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(input);
        if (!match) {
            throw new Error(
                `Invalid decimal number "${input}". Use decimal format (e.g., -123.45, 0.1, 1.25e-5) or special values (Infinity, -Infinity, NaN, sNaN).`
            );
        }

        const sign = match[1] === "-" ? 1 : 0;
        const intPart = match[2] || "";
        const fracPart = match[3] !== undefined ? match[3] : (match[4] || "");
        const expStr = match[5];

        // Strip leading zeros to obtain the raw unsigned significand digits and quantum q
        const rawDigits = (intPart + fracPart).replace(/^0+/, "");
        const fracLen = BigInt(fracPart.length);
        const expBig = expStr !== undefined ? BigInt(expStr) : 0n;
        const qBig = expBig - fracLen;

        // Handle signed zero while preserving representable quantum (e.g., 0.00 -> q = -2)
        if (rawDigits === "") {
            let qClamped;
            if (qBig < BigInt(Q_MIN)) qClamped = Q_MIN;
            else if (qBig > BigInt(Q_MAX)) qClamped = Q_MAX;
            else qClamped = Number(qBig);
            return encodeFiniteDecimal64(sign, 0n, qClamped);
        }

        // Short-circuit extreme exponents (e.g., 1e999999 or 1e-999999) before allocating huge BigInts
        const adjExpBig = qBig + BigInt(rawDigits.length - 1);
        if (adjExpBig > BigInt(EMAX)) {
            return encodeInfinity(sign, { overflow: true, underflow: false, inexact: true });
        }
        if (adjExpBig < BigInt(Q_MIN - 2)) {
            // Strictly smaller than 0.05 * 10^-398 -> guaranteed underflow to signed zero
            return encodeFiniteDecimal64(sign, 0n, Q_MIN, { underflow: true, inexact: true });
        }

        // Compress ultra-long digit strings (>500 digits) into a sticky tail to preserve exact RTTE
        let digitsToParse = rawDigits;
        let qNum = Number(qBig);
        if (digitsToParse.length > 500) {
            const keepLen = 450;
            const dropped = digitsToParse.slice(keepLen);
            const sticky = /[1-9]/.test(dropped) ? "1" : "0";
            digitsToParse = digitsToParse.slice(0, keepLen - 1) + digitsToParse[keepLen - 1] + sticky;
            qNum += dropped.length - 1;
        }

        const coeff = BigInt(digitsToParse);
        return encodeFiniteDecimal64(sign, coeff, qNum);
    }

    /**
     * Decode a 16-character hexadecimal IEEE 754 Decimal64 (DPD) string back into
     * its sign, exponent, 16-digit coefficient, spaced binary, and classification.
     * Accepts optional "0x" prefix and internal whitespace.
     *
     * @param {string} rawHex - 16-digit hexadecimal string (64 bits).
     * @returns {object} Decoded Decimal64 descriptor object.
     */
    function decodeDecimal64Hex(rawHex) {
        if (typeof rawHex !== "string") {
            throw new Error("Hex input must be a string.");
        }
        let cleaned = rawHex.trim().replace(/\s+/g, "");
        if (cleaned.startsWith("0x") || cleaned.startsWith("0X")) {
            cleaned = cleaned.slice(2);
        }
        if (!/^[0-9a-fA-F]{16}$/.test(cleaned)) {
            throw new Error(
                `Invalid IEEE 754 Decimal64 hex "${rawHex.trim()}". Must be exactly 16 hexadecimal characters (64 bits).`
            );
        }

        // Unpack the 64-bit word into Sign (1) | Combination (5) | Exp Cont (8) | 5 x DPD (50)
        const hex = cleaned.toUpperCase();
        const binaryCompact = BigInt("0x" + hex).toString(2).padStart(64, "0");

        const signBit = binaryCompact[0];
        const sign = Number(signBit);
        const combination = binaryCompact.slice(1, 6);
        const expCont = binaryCompact.slice(6, 14);
        const dpdDeclets = [];
        for (let i = 0; i < 5; i++) {
            dpdDeclets.push(binaryCompact.slice(14 + i * 10, 14 + (i + 1) * 10));
        }
        const binarySpaced = [signBit, combination, expCont, ...dpdDeclets].join(" ");

        // Special Case 1: Infinity (Combination = 11110)
        if (combination === "11110") {
            return {
                kind: "infinity",
                classification: sign ? "Negative Infinity" : "Positive Infinity",
                sign,
                signBit,
                coefficient: null,
                coeffPadded: null,
                exponent: null,
                biasedExponent: null,
                combination,
                expCont,
                dpdDeclets,
                binarySpaced,
                binaryCompact,
                hex,
                decimalString: sign ? "-Infinity" : "Infinity",
                scientificString: sign ? "-∞" : "+∞",
                payload: null,
                flags: { overflow: false, underflow: false, inexact: false }
            };
        }

        // Special Case 2: NaN (Combination = 11111; expCont[0] = 1 -> sNaN, 0 -> qNaN)
        if (combination === "11111") {
            const signaling = expCont[0] === "1";
            const payloadDigits = dpdDeclets.map(dpdToDecimal).join("");
            const payload = BigInt(payloadDigits);
            const label = signaling ? "sNaN" : "qNaN";
            return {
                kind: signaling ? "snan" : "qnan",
                classification: signaling ? "Signaling NaN (sNaN)" : "Quiet NaN (qNaN)",
                sign,
                signBit,
                coefficient: null,
                coeffPadded: null,
                exponent: null,
                biasedExponent: null,
                combination,
                expCont,
                dpdDeclets,
                binarySpaced,
                binaryCompact,
                hex,
                decimalString: (sign ? "-" : "") + label,
                scientificString: (sign ? "-" : "") + label,
                payload,
                flags: { overflow: false, underflow: false, inexact: false }
            };
        }

        // Finite number: decode top 2 exponent bits and MSD from the 5-bit Combination field
        let top2, msd;
        if (combination.startsWith("11")) {
            top2 = combination.slice(2, 4);
            msd = 8 + Number(combination[4]); // MSD is 8 or 9
        } else {
            top2 = combination.slice(0, 2);
            msd = parseInt(combination.slice(2, 5), 2); // MSD is 0..7
        }

        const biasedExponent = parseInt(top2 + expCont, 2);
        const exponent = biasedExponent - BIAS;
        const coeffPadded = String(msd) + dpdDeclets.map(dpdToDecimal).join("");
        const coefficient = BigInt(coeffPadded);

        // Classify decoded finite value (Zero / Subnormal / Normal)
        let kind, classification;
        if (coefficient === 0n) {
            kind = "zero";
            classification = sign ? "Negative Zero" : "Positive Zero";
        } else {
            const adjExp = coefficient.toString().length - 1 + exponent;
            if (adjExp < EMIN) {
                kind = "subnormal";
                classification = sign ? "Negative Subnormal" : "Positive Subnormal";
            } else {
                kind = "normal";
                classification = sign ? "Negative Normal" : "Positive Normal";
            }
        }

        const { decimalString, scientificString } = formatFiniteStrings(sign, coefficient, exponent);

        return {
            kind,
            classification,
            sign,
            signBit,
            coefficient,
            coeffPadded,
            exponent,
            biasedExponent,
            combination,
            expCont,
            dpdDeclets,
            binarySpaced,
            binaryCompact,
            hex,
            decimalString,
            scientificString,
            payload: null,
            flags: { overflow: false, underflow: false, inexact: false }
        };
    }

    /**
     * Adjust a finite (coefficient, quantum) pair toward IEEE 754-2008's preferred cohort
     * quantum `qPref` (e.g., min(qA, qB) for subtraction, qA - qB for exact division)
     * by trimming or appending trailing zeros without altering the numeric value.
     *
     * @param {bigint} coeff - Unsigned significand integer.
     * @param {number} q - Current quantum exponent.
     * @param {number} qPref - Preferred quantum exponent.
     * @returns {{ coefficient: bigint, exponent: number }} Adjusted pair.
     */
    function applyPreferredQuantum(coeff, q, qPref) {
        let c = coeff;
        let exp = q;
        const targetQ = Math.max(Q_MIN, Math.min(Q_MAX, qPref));
        if (c === 0n) {
            return { coefficient: 0n, exponent: targetQ };
        }
        // Trim excess trailing zeros while exponent is still below targetQ
        while (exp < targetQ && c % TEN === 0n) {
            c /= TEN;
            exp += 1;
        }
        // Append trailing zeros if exponent is above targetQ and precision permits
        while (exp > targetQ && c.toString().length < PRECISION) {
            c *= TEN;
            exp -= 1;
        }
        return { coefficient: c, exponent: exp };
    }

    return {
        PRECISION,
        BIAS,
        EMIN,
        EMAX,
        Q_MIN,
        Q_MAX,
        pow10,
        decimalToDPD,
        dpdToDecimal,
        roundBigIntRightRTTE,
        formatFiniteStrings,
        encodeInfinity,
        encodeNaN,
        encodeFiniteDecimal64,
        convertDecimalToDecimal64,
        decodeDecimal64Hex,
        applyPreferredQuantum
    };
});
