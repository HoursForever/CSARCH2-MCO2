/**
 * ============================================================================
 * UI Controller — Specification 1: Decimal to IEEE 754 Decimal64 Converter
 * ============================================================================
 * CSARCH2 — Machine 5: Decimal 64-bit Floating-Point Machine (Group 5)
 *
 * Connects index.html form controls, preset test-case chips, and clipboard
 * copy buttons to the core window.Decimal64 DPD engine (js/decimal64.js).
 * Renders Classification, Encoded Value, color-coded Spaced Binary (1|5|8|10x5),
 * 16-digit Hexadecimal, IEEE 754 exception flags, and the 6-row Field Breakdown.
 * ============================================================================
 */
(function () {
    "use strict";

    document.addEventListener("DOMContentLoaded", () => {
        // Cache DOM element references for inputs, controls, and output cells
        const inputEl = document.getElementById("ieee-input");
        const btnEl = document.getElementById("ieee-convert-btn");
        const clearEl = document.getElementById("ieee-clear-btn");
        const errEl = document.getElementById("ieee-error");
        const classEl = document.getElementById("ieee-class");
        const decValEl = document.getElementById("ieee-dec-val");
        const binEl = document.getElementById("ieee-bin");
        const hexEl = document.getElementById("ieee-hex");
        const breakdownEl = document.getElementById("ieee-breakdown");
        const flagsEl = document.getElementById("ieee-flags");

        /**
         * Reset all output displays to their default placeholder state (used on Clear or error).
         */
        function resetOutputs() {
            classEl.textContent = "-";
            if (decValEl) decValEl.textContent = "-";
            binEl.textContent = "-";
            delete binEl.dataset.raw;
            hexEl.textContent = "-";
            delete hexEl.dataset.raw;
            if (breakdownEl) {
                breakdownEl.innerHTML =
                    '<tr><td colspan="2" class="mono empty-cell">Enter a decimal number and click Convert to inspect the bit fields.</td></tr>';
            }
            if (flagsEl) flagsEl.innerHTML = "";
        }

        /**
         * Render status badges when Overflow, Underflow, or Inexact rounding occurs.
         * @param {{ overflow: boolean, underflow: boolean, inexact: boolean }} flags
         */
        function renderFlags(flags) {
            if (!flagsEl) return;
            const badges = [];
            if (flags.overflow) badges.push('<span class="badge badge-warn">Overflow → Infinity</span>');
            if (flags.underflow) badges.push('<span class="badge badge-warn">Underflow</span>');
            if (flags.inexact) badges.push('<span class="badge badge-info">Inexact (RTTE Rounded)</span>');
            flagsEl.innerHTML = badges.join(" ");
        }

        /**
         * Render the 64-bit spaced binary string with color-coded bit-field pills
         * (Sign = 1, Combination = 5, Exp Cont = 8, five DPD Declets = 50 bits)
         * while preserving the raw spaced string in data-raw for clean copy-to-clipboard.
         * @param {object} res - Encoded Decimal64 object from window.Decimal64.
         */
        function renderBinaryVisual(res) {
            const parts = [
                `<span class="bit-sign" title="Sign bit (1 bit)">${res.signBit}</span>`,
                `<span class="bit-comb" title="Combination field (5 bits)">${res.combination}</span>`,
                `<span class="bit-exp" title="Exponent continuation (8 bits)">${res.expCont}</span>`,
                ...res.dpdDeclets.map(
                    (declet, idx) =>
                        `<span class="bit-dpd" title="DPD Declet ${idx + 1} (10 bits)">${declet}</span>`
                )
            ];
            binEl.innerHTML = parts.join(" ");
            binEl.dataset.raw = res.binarySpaced;
        }

        /**
         * Populate the component breakdown table detailing sign, combination field,
         * exponent continuation, biased/unbiased exponent, 16-digit coefficient, and scientific form.
         * @param {object} res - Encoded Decimal64 object.
         */
        function renderBreakdown(res) {
            if (!breakdownEl) return;
            const isFinite = res.kind === "normal" || res.kind === "subnormal" || res.kind === "zero";
            const msd = isFinite ? res.coeffPadded[0] : "-";
            const trailing = isFinite
                ? [0, 1, 2, 3, 4].map((i) => res.coeffPadded.slice(1 + i * 3, 4 + i * 3)).join(" ")
                : "-";

            const rows = [
                ["Sign Bit (1 bit)", `${res.signBit} (${res.sign === 1 ? "Negative" : "Positive"})`],
                ["Combination Field (5 bits)", res.combination],
                ["Exponent Continuation (8 bits)", res.expCont],
                [
                    "Exponent (Unbiased / Biased +398)",
                    isFinite
                        ? `q = ${res.exponent}  |  E_biased = ${res.biasedExponent} (${res.biasedExponent.toString(2).padStart(10, "0")})`
                        : "Special Encoding"
                ],
                [
                    "16-Digit Coefficient (MSD + 5 Declets)",
                    isFinite
                        ? `${msd} | ${trailing}`
                        : (res.kind === "infinity" ? "All zeros (Infinity)" : `Payload = ${res.payload}`)
                ],
                ["Scientific Form", res.scientificString]
            ];

            breakdownEl.innerHTML = rows
                .map(([label, val]) => `<tr><td>${label}</td><td class="mono">${val}</td></tr>`)
                .join("");
        }

        /**
         * Execute conversion from the input field and update all result tables or display validation errors.
         */
        function runConvert() {
            errEl.textContent = "";
            try {
                const res = window.Decimal64.convertDecimalToDecimal64(inputEl.value);
                classEl.textContent = res.classification;
                if (decValEl) decValEl.textContent = res.decimalString;
                renderBinaryVisual(res);
                hexEl.textContent = res.hex;
                hexEl.dataset.raw = res.hex;
                renderFlags(res.flags);
                renderBreakdown(res);
            } catch (err) {
                resetOutputs();
                errEl.textContent = err.message;
            }
        }

        // Trigger conversion on button click or Enter key
        btnEl.addEventListener("click", runConvert);
        inputEl.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                runConvert();
            }
        });

        // Clear form and reset outputs
        if (clearEl) {
            clearEl.addEventListener("click", () => {
                inputEl.value = "";
                errEl.textContent = "";
                resetOutputs();
                inputEl.focus();
            });
        }

        // Bind one-click test-case preset chips for quick demo walkthroughs
        document.querySelectorAll("[data-ieee-preset]").forEach((chip) => {
            chip.addEventListener("click", () => {
                inputEl.value = chip.getAttribute("data-ieee-preset");
                runConvert();
            });
        });

        // Bind clipboard copy buttons for spaced binary and hexadecimal outputs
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
})();
