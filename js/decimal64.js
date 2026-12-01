/**
 * Core IEEE 754-2008 Decimal64 (Densely Packed Decimal) Engine
 * Precision: 16 decimal digits | Bias: 398 | Quantum range: [-398, 369]
 * Works as a plain browser script (window.Decimal64) and in Node.js (module.exports).
 */
(function (root, factory) {
    if (typeof module === "object" && module.exports) {
        module.exports = factory();
    } else {
        root.Decimal64 = factory();
    }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    const PRECISION = 16;
    const BIAS = 398;
    const EMIN = -383;
    const EMAX = 384;
    const Q_MIN = -398; // EMIN - (PRECISION - 1)
    const Q_MAX = 369;  // EMAX - (PRECISION - 1)
    const TEN = 10n;

    function pow10(n) {
        if (n <= 0) return 1n;
        return TEN ** BigInt(n);
    }

    /**
     * Encode 3 decimal digits ("000".."999") into a 10-bit DPD binary string.
     */
    function decimalToDPD(threeDigitStr) {
        if (!/^\d{3}$/.test(threeDigitStr)) {
            throw new Error(`Invalid 3-digit declet: "${threeDigitStr}"`);
        }
        const bcd = [...threeDigitStr]
            .map((ch) => Number(ch).toString(2).padStart(4, "0"))
            .join("");

        // Digit 0: a(0) b(1) c(2) d(3)
        // Digit 1: e(4) f(5) g(6) h(7)
        // Digit 2: i(8) j(9) k(10) m(11)
        const aei = bcd[0] + bcd[4] + bcd[8];
        const bcd0 = bcd.slice(1, 4);
        const d = bcd[3];
        const fgh = bcd.slice(5, 8);
        const fg = bcd.slice(5, 7);
        const h = bcd[7];
        const jkm = bcd.slice(9, 12);
        const jk = bcd.slice(9, 11);
        const m = bcd[11];

        switch (aei) {
            case "000": return `${bcd0}${fgh}0${jkm}`;
            case "001": return `${bcd0}${fgh}100${m}`;
            case "010": return `${bcd0}${jk}${h}101${m}`;
            case "011": return `${bcd0}10${h}111${m}`;
            case "100": return `${jk}${d}${fgh}110${m}`;
            case "101": return `${fg}${d}01${h}111${m}`;
            case "110": return `${jk}${d}00${h}111${m}`;
            case "111": return `00${d}11${h}111${m}`;
            default:
                throw new Error(`Unexpected DPD pattern: ${aei}`);
        }
    }

    /**
     * Decode a 10-bit DPD binary string into 3 decimal digits ("000".."999").
     */
    function dpdToDecimal(tenBitStr) {
        if (!/^[01]{10}$/.test(tenBitStr)) {
            throw new Error(`Invalid 10-bit DPD declet: "${tenBitStr}"`);
        }
        // Bits: p(0) q(1) r(2) s(3) t(4) u(5) v(6) w(7) x(8) y(9)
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
        if (v === "0") {
            d0Bits = "0" + pqr;
            d1Bits = "0" + stu;
            d2Bits = "0" + wxy;
        } else if (wx === "00") {
            d0Bits = "0" + pqr;
            d1Bits = "0" + stu;
            d2Bits = "100" + y;
        } else if (wx === "01") {
            d0Bits = "0" + pqr;
            d1Bits = "100" + u;
            d2Bits = "0" + st + y;
        } else if (wx === "10") {
            d0Bits = "100" + r;
            d1Bits = "0" + stu;
            d2Bits = "0" + pq + y;
        } else {
            // v === "1" && wx === "11"
            if (st === "00") {
                d0Bits = "100" + r;
                d1Bits = "100" + u;
                d2Bits = "0" + pq + y;
            } else if (st === "01") {
                d0Bits = "100" + r;
                d1Bits = "0" + pq + u;
                d2Bits = "100" + y;
            } else if (st === "10") {
                d0Bits = "0" + pqr;
                d1Bits = "100" + u;
                d2Bits = "100" + y;
            } else {
                // st === "11"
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
     * Exact Round-to-Nearest Ties-to-Even right-shift on an unsigned BigInt.
     * Drops `dropDigits` decimal digits from the right.
     */
    function roundBigIntRightRTTE(val, dropDigits) {
        if (dropDigits <= 0) {
            return { rounded: val, inexact: false };
        }
        if (val === 0n) {
            return { rounded: 0n, inexact: false };
        }
        const s = val.toString();
        if (dropDigits > s.length) {
            // Guard digit is 0, so strictly less than 0.5
            return { rounded: 0n, inexact: true };
        }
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
        const roundUp =
            guard > 5 ||
            (guard === 5 && (restNonZero || kept % 2n !== 0n));

        return {
            rounded: roundUp ? kept + 1n : kept,
            inexact
        };
    }

    /**
     * Format a finite Decimal64 value (sign, coefficient, exponent q) into
     * IEEE 754 canonical decimal string and normalized scientific string.
     */
    function formatFiniteStrings(sign, coeff, q) {
        const prefix = sign ? "-" : "";
        const s = coeff.toString();
        const len = s.length;
        const adjExp = q + len - 1;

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

    function buildHexFromBits(binaryCompact) {
        return BigInt("0b" + binaryCompact)
            .toString(16)
            .toUpperCase()
            .padStart(16, "0");
    }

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

    function encodeNaN(sign = 0, signaling = false, payload = 0n, flags = {}) {
        const s = sign ? 1 : 0;
        const signBit = String(s);
        const combination = "11111";
        const expCont = (signaling ? "1" : "0") + "0000000";

        // Canonical payload is 0 (max 15 decimal digits in trailing 5 declets)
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
     * Encode finite value (-1)^sign * coeffBigInt * 10^q into IEEE 754 Decimal64
     * using IEEE 754-2008 rounding (RTTE), clamping, subnormals, overflow, and underflow.
     */
    function encodeFiniteDecimal64(sign, coeffInput, qInput, extraFlags = {}) {
        const s = sign ? 1 : 0;
        let coeff = BigInt(coeffInput);
        if (coeff < 0n) coeff = -coeff;
        let q = Number(qInput);

        let inexact = Boolean(extraFlags.inexact);
        let underflow = Boolean(extraFlags.underflow);

        // Zero handling: clamp quantum to [Q_MIN, Q_MAX]
        if (coeff === 0n) {
            q = Math.max(Q_MIN, Math.min(Q_MAX, q));
            return packFiniteBits(s, 0n, q, { overflow: false, underflow, inexact });
        }

        // Single-step rounding if precision > 16 OR q < Q_MIN (avoids double rounding!)
        const strLen = coeff.toString().length;
        const dropForPrec = Math.max(0, strLen - PRECISION);
        const dropForMinQ = Math.max(0, Q_MIN - q);
        const totalDrop = Math.max(dropForPrec, dropForMinQ);

        if (totalDrop > 0) {
            const res = roundBigIntRightRTTE(coeff, totalDrop);
            coeff = res.rounded;
            q += totalDrop;
            if (res.inexact) inexact = true;

            // Carry-out from 9999999999999999 -> 10000000000000000
            if (coeff >= pow10(PRECISION)) {
                coeff = coeff / TEN;
                q += 1;
            }
        }

        // Check if value underflowed to zero
        if (coeff === 0n) {
            q = Math.max(Q_MIN, Math.min(Q_MAX, q));
            if (inexact) underflow = true;
            return packFiniteBits(s, 0n, q, { overflow: false, underflow, inexact });
        }

        // Clamp / Overflow check when q > Q_MAX (369)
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

        // Check subnormal underflow flag
        const adjExp = coeff.toString().length - 1 + q;
        if (adjExp < EMIN && inexact) {
            underflow = true;
        }

        return packFiniteBits(s, coeff, q, { overflow: false, underflow, inexact });
    }

    /**
     * Pack a validated finite (sign, 0 <= coeff < 10^16, Q_MIN <= q <= Q_MAX) into 64 bits.
     */
    function packFiniteBits(s, coeff, q, flags) {
        const signBit = String(s);
        const coeffPadded = coeff.toString().padStart(PRECISION, "0");
        const msd = Number(coeffPadded[0]);
        const biasedExponent = q + BIAS;
        const expBin = biasedExponent.toString(2).padStart(10, "0");
        const top2 = expBin.slice(0, 2);
        const expCont = expBin.slice(2);

        let combination;
        if (msd < 8) {
            combination = top2 + msd.toString(2).padStart(3, "0");
        } else {
            combination = "11" + top2 + (msd === 9 ? "1" : "0");
        }

        const dpdDeclets = [];
        for (let i = 0; i < 5; i++) {
            dpdDeclets.push(decimalToDPD(coeffPadded.slice(1 + i * 3, 1 + (i + 1) * 3)));
        }

        const binarySpaced = [signBit, combination, expCont, ...dpdDeclets].join(" ");
        const binaryCompact = binarySpaced.replace(/ /g, "");
        const hex = buildHexFromBits(binaryCompact);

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
     * Parse a decimal string (including special cases: Infinity, -Infinity, NaN, qNaN, sNaN)
     * and encode it to IEEE 754 Decimal64.
     */
    function convertDecimalToDecimal64(rawInput) {
        if (typeof rawInput !== "string") {
            throw new Error("Input must be a string.");
        }
        const input = rawInput.trim();
        if (input === "") {
            throw new Error("Please enter a decimal number (e.g., -123.45, 0.1, 1.5e-10, Infinity, NaN).");
        }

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

        const rawDigits = (intPart + fracPart).replace(/^0+/, "");
        const fracLen = BigInt(fracPart.length);
        const expBig = expStr !== undefined ? BigInt(expStr) : 0n;
        const qBig = expBig - fracLen;

        // Zero value
        if (rawDigits === "") {
            let qClamped;
            if (qBig < BigInt(Q_MIN)) qClamped = Q_MIN;
            else if (qBig > BigInt(Q_MAX)) qClamped = Q_MAX;
            else qClamped = Number(qBig);
            return encodeFiniteDecimal64(sign, 0n, qClamped);
        }

        // Guard against extreme exponents before creating huge BigInts
        const adjExpBig = qBig + BigInt(rawDigits.length - 1);
        if (adjExpBig > BigInt(EMAX)) {
            return encodeInfinity(sign, { overflow: true, underflow: false, inexact: true });
        }
        if (adjExpBig < BigInt(Q_MIN - 2)) {
            // Strictly smaller than 0.05 * 10^-398 -> guaranteed underflow to signed zero
            return encodeFiniteDecimal64(sign, 0n, Q_MIN, { underflow: true, inexact: true });
        }

        // Trim absurdly long inputs (> 1000 digits) safely while preserving sticky digit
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
     * Decode a 16-digit hexadecimal IEEE 754 Decimal64 (DPD) string.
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

        // Special cases: Infinity (11110) and NaN (11111)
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

        // Finite number
        let top2, msd;
        if (combination.startsWith("11")) {
            top2 = combination.slice(2, 4);
            msd = 8 + Number(combination[4]);
        } else {
            top2 = combination.slice(0, 2);
            msd = parseInt(combination.slice(2, 5), 2);
        }

        const biasedExponent = parseInt(top2 + expCont, 2);
        const exponent = biasedExponent - BIAS;
        const coeffPadded = String(msd) + dpdDeclets.map(dpdToDecimal).join("");
        const coefficient = BigInt(coeffPadded);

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
     * Adjust a finite coefficient & quantum toward a preferred quantum qPref
     * by trimming trailing zeros without losing precision (IEEE 754 cohort rule).
     */
    function applyPreferredQuantum(coeff, q, qPref) {
        let c = coeff;
        let exp = q;
        const targetQ = Math.max(Q_MIN, Math.min(Q_MAX, qPref));
        if (c === 0n) {
            return { coefficient: 0n, exponent: targetQ };
        }
        // Trim trailing zeros while exp < targetQ
        while (exp < targetQ && c % TEN === 0n) {
            c /= TEN;
            exp += 1;
        }
        // Or add trailing zeros if exp > targetQ and room exists within 16 digits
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
