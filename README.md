# CSARCH2-MCO2 — Machine 5: IEEE 754 Decimal 64-bit Floating-Point Machine

**De La Salle University &bull; CSARCH2 &bull; Group 5**  
A client-side Web Application with a Graphical User Interface (GUI) implementing **IEEE 754-2008 Decimal64 (Densely Packed Decimal)** conversion, rounding methods, and Guard-Round-Sticky (GRS) arithmetic.

---

## Live Deployment & Deliverables

* **Live Website:** [https://hoursforever.github.io/CSARCH2-MCO2/](https://hoursforever.github.io/CSARCH2-MCO2/)
* **Video Walkthrough (YouTube, 5–8 mins):** *(Insert YouTube link here once uploaded)*
* **Test-Case Screenshots:** *(Add captured screenshots under `screenshots/` or embed them in the section below)*
* **Repository Visibility:** Public GitHub repository containing complete well-commented source code and analysis write-up.

> **Demo Tip:** Every page of the live web application includes categorized one-click **Examples** buttons covering all normal cases, edge/boundary cases, IEEE hex inputs, special cases, and invalid-input validation cases for fast walkthroughs and screenshot capture.

---

## Project Specifications Covered

1. **Convert Decimal to IEEE 754 Decimal Double-Precision (`index.html`)**
   * **Input:** Any decimal number (fixed-point, scientific notation, or special keywords `Infinity`, `-Infinity`, `NaN`, `qNaN`, `sNaN`).
   * **Output:** Classification, Encoded Decimal Value, IEEE 754 Decimal64 (DPD) representation in **Binary with proper spacing** (`1 | 5 | 8 | 10×5` bits), **16-digit Hexadecimal**, status flags (`Overflow`, `Underflow`, `Inexact`), and a full 6-row bit-field breakdown.
2. **Demonstrate Rounding Methods (`rounding.html`)**
   * **Input:** A number in **Decimal (Base 10)** or **Binary (Base 2)** format, and the target number of digits (supporting both **Significant Digits** and **Fractional Digits** modes).
   * **Output:** Simultaneous rounded results for all four methods — **Chopping** (toward zero), **Round-Up** (toward $+\infty$), **Round-Down** (toward $-\infty$), and **Round-to-Nearest Ties-to-Even (RTTE)** — plus a Guard/Sticky/tie diagnostic banner.
3. **Perform Arithmetic Operations Using the GRS Method (`arithmetic.html`)**
   * **Input:** Two operands in either **Decimal** or **IEEE 754 Decimal64 Hexadecimal** format, and operation type (**Subtraction** or **Division**).
   * **Output:** Detailed **step-by-step GRS solution** and final result (including all special cases) in **Decimal**, **Binary with proper spacing**, and **Hexadecimal**.

---

## Source Code Structure

All source files are thoroughly documented with JSDoc headers, architectural notes, and inline explanations, and run 100% client-side with zero external library dependencies:

| File | Role |
| :--- | :--- |
| `js/decimal64.js` | Core IEEE 754-2008 Decimal64 (DPD) math engine: BCD↔DPD declet codec, 5-bit combination packing, single-step RTTE rounding, exponent clamping, subnormal/overflow/underflow handling, hex decoder, and cohort quantum adjustment. |
| `js/ieee.js` | UI controller for Spec 1 (`index.html`): input handling, color-coded 64-bit DPD rendering, status flags, field breakdown table, preset chips, and clipboard copy controls. |
| `js/rounding.js` | Exact arbitrary-precision `BigInt` rounding engine and UI controller for Spec 2 (`rounding.html`): Base-10 & Base-2 parsing, Significant & Fractional digit targeting, all 4 rounding modes, and carry-out normalization. |
| `js/arithmetic.js` | 16-digit GRS Subtraction & Division engine and UI controller for Spec 3 (`arithmetic.html`): 19-digit GRS alignment/borrow math, 18-digit+remainder long division, subnormal shifting, all IEEE 754 special cases, and step-by-step log generation. |
| `index.html` | Page 1 GUI — IEEE 754 Decimal64 Converter with 25 categorized one-click test cases. |
| `rounding.html` | Page 2 GUI — Rounding Methods Demonstrator with 22 categorized one-click test cases. |
| `arithmetic.html` | Page 3 GUI — GRS Arithmetic Solver with 34 categorized one-click test cases. |
| `styles.css` | De La Salle University (DLSU) themed responsive stylesheet (Forest Green `#006633`/`#00592D`, Alabaster `#F8FAF9`, Sage `#E6F2EC`, Charcoal `#1E293B`, Gold `#C5A059`). |

---

## Analysis Write-Up

### 1. Why Pure Arbitrary-Precision `BigInt` Instead of JavaScript `Number`
JavaScript's native `Number` type uses IEEE 754 **binary64** (~15.95 decimal digits and base-2 fractions), which introduces representation drift on exact decimal values (e.g., `0.1 + 0.2 !== 0.3`, `1.005 * 100 = 100.49999999999999`) and cannot faithfully represent 16-digit decimal64 significands or exact exponents up to $10^{\pm 398}$. By implementing all Decimal64 conversion, base-10/base-2 rounding, and GRS arithmetic directly on native JavaScript **`BigInt`** integers, our machine achieves exact decimal and binary precision with zero external CDN dependencies and full offline compatibility.

### 2. IEEE 754-2008 Decimal64 (Densely Packed Decimal) Design
A 64-bit Decimal64 word encodes $(-1)^S \times C \times 10^q$ across four bit fields (`1 | 5 | 8 | 50`):
* **Sign (`S`, 1 bit):** `0` for positive, `1` for negative (preserved even on `-0`, `-Infinity`, and underflowed zeros).
* **Combination Field (`G0..G4`, 5 bits):**
  * Special values: `11110` denotes $\pm\infty$; `11111` denotes NaN (`expCont[0] = 0` for canonical `qNaN`, `1` for `sNaN`).
  * Finite values with leading digit $\text{MSD} \in \{0..7\}$: `G0..G1` store the top 2 bits of the 10-bit biased exponent ($E_{\text{biased}} = q + 398 \in [0, 767]$) and `G2..G4` store the 3-bit MSD.
  * Finite values with $\text{MSD} \in \{8, 9\}$: `G0..G1 = 11`, `G2..G3` store the top 2 biased exponent bits, and `G4 = \text{MSD} - 8`.
* **Exponent Continuation (`E_cont`, 8 bits):** Stores the lower 8 bits of $E_{\text{biased}} = q + 398$, giving quantum range $q \in [-398, +369]$ and scientific exponent range $E \in [-383, +384]$.
* **Coefficient Continuation (50 bits):** Encodes the remaining 15 decimal digits as five 10-bit **Densely Packed Decimal (DPD)** declets (3 decimal digits per 10 bits, compressing 12-bit BCD losslessly via the 3 indicator bits `a, e, i`).
* **Edge-Case Accuracy:**
  * *Avoiding Double Rounding:* When an input has $> 16$ digits *and* $q < -398$, the encoder combines precision reduction and subnormal alignment into a **single** RTTE right-shift so midpoint ties near $10^{-398}$ are never double-rounded.
  * *Exponent Clamping:* Values with $369 < q \le 384$ and fewer than 16 digits (e.g., `1e370`) shift trailing zeros into the 16-digit significand (`10 × 10^369`) rather than falsely overflowing.
  * *Normal vs. Subnormal Classification:* Per IEEE 754-2008 Section 3.5.2, a non-zero finite number is classified as **Subnormal** iff $0 < |x| < 10^{-383}$ and **Normal** otherwise.

### 3. Rounding Methods Design (Decimal & Binary)
Both Base-10 and Base-2 inputs are parsed into an exact signed integer mantissa and radix exponent $(-1)^s \times M \times B^e$. Given the target digit count (in either **Significant Digits** or **Fractional Digits** mode), digits past the target least-significant position are split into a **Guard** digit ($G$) and a **Sticky** flag ($S$):
* **Chopping (Toward Zero):** Always truncates dropped digits without incrementing $|M|$.
* **Round-Up (Toward $+\infty$):** Increments $|M|$ iff the number is positive and any dropped digit is non-zero; negative numbers move toward $+\infty$ by truncating.
* **Round-Down (Toward $-\infty$):** Increments $|M|$ iff the number is negative and any dropped digit is non-zero; positive numbers move toward $-\infty$ by truncating.
* **Round-to-Nearest Ties-to-Even (RTTE):** Compares against exact midpoint ($5$ in Base 10, $1$ in Base 2). Strict ties ($G = B/2, S = 0$) increment $|M|$ iff the last kept digit/bit is odd. In Significant Digits mode, carry-outs (e.g., `9.99` $\to$ `10`, `1.111₂` $\to$ `10.0₂`) re-normalize cleanly to preserve the exact target digit count.

### 4. GRS Arithmetic Method Analysis (Subtraction & Division)
* **Subtraction ($A - B = A + (-B)$):** Operands are normalized to 16 significant digits. The larger operand is placed into a 19-digit integer register (`16 mantissa digits + G + R + S`) with `G=0, R=0, S=0`, while the smaller operand is right-shifted by $\Delta E = E_{\text{large}} - E_{\text{small}}$ with any non-zero digit past position 17 collapsed into sticky `S = 1`.
  * *Why 3 Digits Suffice:* If opposite-sign subtraction cancels 1 leading digit (when $\Delta E \ge 2$, cancellation is bounded by at most 1 digit), `G` shifts into the 16th mantissa digit, `R` becomes the new `G`, and borrow propagation across `S = 1` automatically turns an exact half `5` into `49...`, preserving bit-for-bit exact RTTE rounding even when operands differ by 30+ orders of magnitude (e.g., `1 - 5e-17` vs `1 - 5.000000000000001e-17`).
  * *Cohort Preferred Quantum:* After RTTE rounding, trailing zeros are adjusted toward IEEE 754's preferred exponent $\min(q_A, q_B)$.
* **Division ($A \div B$):** Result sign is $S_A \oplus S_B$. Normalized 16-digit mantissas are aligned so $1 \le \text{num}/\text{den} < 10$, then exact `BigInt` integer division `(num * 10^17) / den` yields 18 exact quotient digits (`16 significand + G + R`) and the exact remainder `rem` sets `S = (rem !== 0n ? 1 : 0)`. Subnormal results ($E < -383$) shift `(mant16, G, R, S)` right before RTTE rounding. Exact quotients adjust toward preferred quantum $q_A - q_B$; inexact quotients retain full 16-digit precision.
* **Special Cases:** All IEEE 754-2008 rules for `qNaN`/`sNaN` propagation, $\infty - \infty$, $0 \div 0$, $\infty \div \infty$, division by $\pm 0$, finite $\div \pm\infty$ ($q = -398$), signed zeros under RTTE (`(-0) - (+0) = -0`), overflow ($\to \pm\infty$), and underflow ($\to \pm 0$) are explicitly handled and explained step-by-step.

### 5. Automated Reference Verification
The JavaScript engine was cross-checked directly against **Python 3.13's `decimal` module (`libmpdec`)** configured with the official IEEE 754-2008 Decimal64 context (`prec=16, Emin=-383, Emax=384, clamp=1, rounding=ROUND_HALF_EVEN`):
* **1,000 / 1,000** exhaustive DPD declet encode/decode round-trips (`000`–`999`) — **0 failures**
* **1,507 / 1,507** deterministic conversion, hex round-trip, GRS subtraction, GRS division, rounding, and error-validation assertions — **0 failures**
* **1,000 / 1,000** randomized fuzz test operations (500 subtractions + 500 divisions spanning normal, subnormal, tie-to-even, overflow, and underflow edge cases) — **0 failures**

---

## Complete Test-Case Matrix (Matches In-App "Examples" Buttons)

### Specification 1 — Decimal to IEEE 754 Decimal64 (`index.html`)

| Category | Input | Classification | Encoded Value | Hexadecimal |
| :--- | :--- | :--- | :--- | :--- |
| Normal | `123.45` | Positive Normal | `123.45` | `22300000000049C5` |
| Normal | `-123.45` | Negative Normal | `-123.45` | `A2300000000049C5` |
| Normal | `0.1` | Positive Normal | `0.1` | `2234000000000001` |
| Normal | `100` | Positive Normal | `100` | `2238000000000080` |
| Normal (Sci) | `1.25e-5` | Positive Normal | `0.0000125` | `221C0000000000A5` |
| Normal (MSD 8/9) | `9876543210987654` | Positive Normal | `9876543210987654` | `6E3B7CB0D10E3F54` |
| Cohort Quantum | `1.500` | Positive Normal | `1.500` | `222C000000000680` |
| Edge (>16 Digits Tie) | `12345678901234565` | Positive Normal (Inexact) | `1.234567890123456E+16` | `263D34B9C1E28E56` |
| Edge (Clamped Exp) | `1e370` | Positive Normal | `1.0E+370` | `43FC000000000010` |
| Edge (Max Normal) | `9.999999999999999e384` | Positive Normal | `9.999999999999999E+384` | `77FCFF3FCFF3FCFF` |
| Edge (Min Normal) | `1e-383` | Positive Normal | `1E-383` | `003C000000000001` |
| Edge (Subnormal) | `1e-390` | Positive Subnormal | `1E-390` | `0020000000000001` |
| Edge (Neg Subnormal) | `-5e-395` | Negative Subnormal | `-5E-395` | `800C000000000005` |
| Edge (Min Subnormal) | `1e-398` | Positive Subnormal | `1E-398` | `0000000000000001` |
| Special (+0 / -0) | `0` / `-0` | Pos / Neg Zero | `0` / `-0` | `2238000000000000` / `A238000000000000` |
| Special (Overflow) | `1e385` / `-1e385` | Pos / Neg Infinity | `Infinity` / `-Infinity` | `7800000000000000` / `F800000000000000` |
| Special (Underflow) | `1e-400` / `-1e-400` | Pos / Neg Zero | `0E-398` / `-0E-398` | `0000000000000000` / `8000000000000000` |
| Special (Infinity) | `Infinity` / `-Infinity` | Pos / Neg Infinity | `Infinity` / `-Infinity` | `7800000000000000` / `F800000000000000` |
| Special (NaN) | `NaN` / `sNaN` | Quiet / Signaling NaN | `qNaN` / `sNaN` | `7C00000000000000` / `7E00000000000000` |
| Validation Error | `abc` | Error Alert | — | Validation message displayed |

### Specification 2 — Rounding Methods (`rounding.html`)

| Category | Input | Base / Mode / Digits | Chopping | Round-Up | Round-Down | RTTE |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Dec Normal | `12.346` | Decimal / Sig / 4 | `12.34` | `12.35` | `12.34` | `12.35` |
| Dec Negative | `-12.345` | Decimal / Sig / 3 | `-12.3` | `-12.3` | `-12.4` | `-12.3` |
| Dec Tie (Odd) | `12.35` | Decimal / Sig / 3 | `12.3` | `12.4` | `12.3` | `12.4` |
| Dec Tie (Even) | `12.45` | Decimal / Sig / 3 | `12.4` | `12.5` | `12.4` | `12.4` |
| Dec Over Tie | `12.4501` | Decimal / Sig / 3 | `12.4` | `12.5` | `12.4` | `12.5` |
| Dec Carry-Out | `9.99` | Decimal / Sig / 2 | `9.9` | `10` | `9.9` | `10` |
| Dec Whole Scale | `1234.5` | Decimal / Sig / 2 | `1200` | `1300` | `1200` | `1200` |
| Dec Scientific | `1.2345e-3` | Decimal / Sig / 3 | `0.00123` | `0.00124` | `0.00123` | `0.00123` |
| Dec Frac Tie | `0.05` | Decimal / Frac / 1 | `0.0` | `0.1` | `0.0` | `0.0` |
| Dec Neg Frac | `-0.004` | Decimal / Frac / 1 | `-0.0` | `-0.0` | `-0.1` | `-0.0` |
| Bin Normal | `101.101` | Binary / Sig / 4 | `101.1` | `110.0` | `101.1` | `101.1` |
| Bin Tie (Odd) | `101.11` | Binary / Sig / 4 | `101.1` | `110.0` | `101.1` | `110.0` |
| Bin Tie (Even) | `101.01` | Binary / Sig / 4 | `101.0` | `101.1` | `101.0` | `101.0` |
| Bin Over Half | `101.011` | Binary / Sig / 4 | `101.0` | `101.1` | `101.0` | `101.1` |
| Bin Neg Tie | `-101.11` | Binary / Sig / 4 | `-101.1` | `-101.1` | `-110.0` | `-110.0` |
| Bin Carry-Out | `1.111` | Binary / Sig / 3 | `1.11` | `10.0` | `1.11` | `10.0` |
| Bin Scientific | `1.01101p-2` | Binary / Sig / 4 | `0.01011` | `0.01100` | `0.01011` | `0.01011` |
| Bin Neg Frac | `-101.1101` | Binary / Frac / 2 | `-101.11` | `-101.11` | `-110.00` | `-101.11` |
| Bin Zero Frac | `101.1` | Binary / Frac / 0 | `101` | `110` | `101` | `110` |
| Exact Padding | `12.3` | Decimal / Sig / 5 | `12.300` | `12.300` | `12.300` | `12.300` |
| Signed Zero | `-0` | Decimal / Sig / 3 | `-0.00` | `-0.00` | `-0.00` | `-0.00` |
| Validation Error | `102.1` | Binary / Sig / 3 | — | — | — | Error alert |

### Specification 3 — GRS Arithmetic (`arithmetic.html`)

| Category | Format / Op | Operands (`A`, `B`) | Classification | Decimal Result | Hexadecimal |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Normal Sub | Dec `−` | `12.5`, `0.00375` | Positive Normal | `12.49625` | `2224000000152725` |
| Negative Sub | Dec `−` | `3.75`, `12.5` | Negative Normal | `-8.75` | `A23000000000027D` |
| Effective Add | Dec `−` | `12.5`, `-3.75` | Positive Normal | `16.25` | `2230000000000725` |
| Exact Cancel | Dec `−` | `10.5`, `10.5` | Positive Zero | `0.0` | `2234000000000000` |
| GRS Tie Sub | Dec `−` | `1`, `5e-17` | Positive Normal | `1.000000000000000` | `25FC000000000000` |
| Sticky Borrow | Dec `−` | `1`, `5.000000000000001e-17` | Positive Normal | `0.9999999999999999` | `6DF8FF3FCFF3FCFF` |
| Carry-Out Sub | Dec `−` | `9.999999999999999`, `-1e-15` | Positive Normal | `10.00000000000000` | `2600000000000000` |
| Subnormal Sub | Dec `−` | `1.23e-390`, `0.03e-390` | Positive Subnormal | `1.20E-390` | `00180000000000A0` |
| Sub Overflow | Dec `−` | `9.999999999999999e384`, `-1e369` | Positive Infinity | `Infinity` | `7800000000000000` |
| Exact Div | Dec `÷` | `10`, `2` | Positive Normal | `5` | `2238000000000005` |
| Repeating Div | Dec `÷` | `1`, `3` | Positive Normal | `0.3333333333333333` | `2DF9B36CDB36CDB3` |
| Round-Up Div | Dec `÷` | `2`, `3` | Positive Normal | `0.6666666666666667` | `39FB66D9B66D9B67` |
| Negative Div | Dec `÷` | `-22`, `7` | Negative Normal | `-3.142857142857143` | `ADFCC2D74C2D74C3` |
| Div Tie (Odd) | Dec `÷` | `3000000000000003`, `2` | Positive Normal | `1500000000000002` | `263A800000000002` |
| Div Tie (Even) | Dec `÷` | `3000000000000001`, `2` | Positive Normal | `1500000000000000` | `263A800000000000` |
| Subnormal Div | Dec `÷` | `1e-385`, `100` | Positive Subnormal | `1E-387` | `002C000000000001` |
| Div Overflow | Dec `÷` | `9e384`, `0.1` | Positive Infinity | `Infinity` | `7800000000000000` |
| Div Underflow | Dec `÷` | `1e-390`, `1e20` | Positive Zero | `0E-398` | `0000000000000000` |
| Hex Sub | Hex `−` | `22340000000000A5`, `22300000000001F5` | Positive Normal | `8.75` | `223000000000027D` |
| Hex Sub Neg | Hex `−` | `A2300000000049C5`, `2234000000000001` | Negative Normal | `-123.55` | `A2300000000049D5` |
| Hex Div | Hex `÷` | `2238000000000010`, `2238000000000003` | Positive Normal | `3.333333333333333` | `2DFDB36CDB36CDB3` |
| Hex Div Neg | Hex `÷` | `A2300000000049C5`, `2238000000000010` | Negative Normal | `-12.345` | `A22C0000000049C5` |
| Hex `∞ − ∞` | Hex `−` | `7800000000000000`, `7800000000000000` | Quiet NaN (qNaN) | `qNaN` | `7C00000000000000` |
| Hex `sNaN ÷ 2` | Hex `÷` | `7E00000000000000`, `2238000000000002` | Quiet NaN (qNaN) | `qNaN` | `7C00000000000000` |
| Signed Zero | Dec `−` | `-0`, `0` | Negative Zero | `-0` | `A238000000000000` |
| Indeterminate | Dec `−` / `÷` | `∞ − ∞`, `0 ÷ 0`, `∞ ÷ ∞` | Quiet NaN (qNaN) | `qNaN` | `7C00000000000000` |
| `∞ − (−∞)` | Dec `−` | `Infinity`, `-Infinity` | Positive Infinity | `Infinity` | `7800000000000000` |
| Div by Zero | Dec `÷` | `10 ÷ 0` / `10 ÷ -0` | Pos / Neg Infinity | `Infinity` / `-Infinity` | `7800000000000000` / `F800000000000000` |
| Finite ÷ `∞` | Dec `÷` | `5`, `Infinity` | Positive Zero | `0E-398` | `0000000000000000` |
| NaN Propagation | Dec `−` | `NaN`, `5` | Quiet NaN (qNaN) | `qNaN` | `7C00000000000000` |
| Validation Error | Hex `−` | `1234`, `2238000000000001` | Error Alert | — | Invalid 16-digit hex alert |

---

## Running Locally

No build step, bundler, or external packages are required:

1. **Direct Browser Open:** Double-click `index.html` in your file explorer (works 100% offline).
2. **Local HTTP Server (Optional):**
   ```bash
   python -m http.server 8000
   ```
   Then visit `http://localhost:8000`.

   Test cases screenhots google drive like: https://drive.google.com/drive/folders/1wcv2-O7xjpGz_1UBb6hHrSnKZizjP2pV?usp=sharing
   Youtube demo link: https://www.youtube.com/watch?v=v4D8RvwvRd4
