# CSARCH2-MCO2 — Machine 5: IEEE 754 Decimal 64-bit Floating-Point Machine

A Web-based GUI application implementing **IEEE 754-2008 Decimal64 (Densely Packed Decimal)** operations for **CSARCH Group 5**.

## Features

1. **Decimal to IEEE 754 Decimal64 Converter** (`index.html`)
   - Converts decimal numbers and special cases (`+0`, `-0`, `Infinity`, `-Infinity`, `qNaN`, `sNaN`, subnormals, overflow, underflow) into IEEE 754 Decimal64 (DPD).
   - Displays Classification, Encoded Decimal Value, Properly Spaced Binary (`1 | 5 | 8 | 10×5` bits), 16-digit Hexadecimal, and full bit-field breakdown.

2. **Rounding Methods Demonstration** (`rounding.html`)
   - Supports both **Decimal (Base 10)** and **Binary (Base 2)** inputs in either **Significant Digits** or **Fractional Digits** mode.
   - Computes all four rounding methods using exact arbitrary-precision arithmetic:
     - Chopping (Truncation / Round toward zero)
     - Round-Up (Ceiling / Round toward +∞)
     - Round-Down (Floor / Round toward −∞)
     - Round-to-Nearest Ties-to-Even (RTTE)

3. **GRS Arithmetic — Subtraction & Division** (`arithmetic.html`)
   - Accepts operands in either **Decimal** or **IEEE 754 Decimal64 Hexadecimal** format.
   - Performs **Subtraction** and **Division** using the 16-digit **Guard, Round, Sticky (GRS)** method with full step-by-step explanations and IEEE 754 special-case handling.
   - Outputs the final result in **Decimal**, **Properly Spaced Binary**, and **Hexadecimal**.

## Running the Web Application

No build step or external packages are required — the app runs 100% client-side offline:

- **Direct file open:** Double-click `index.html` in your file explorer.
- **Local server (optional):**
  ```bash
  python -m http.server 8000
  ```
  Then open `http://localhost:8000` in your browser.
