import Decimal from 'https://esm.sh/decimal.js@10';
Decimal.set({rounding: Decimal.ROUND_HALF_EVEN});

document.addEventListener("DOMContentLoaded", () => {
    const baseEl = document.getElementById("round-base");
    const numEl = document.getElementById("round-num");
    const digitsEl = document.getElementById("round-digits");
    const btnEl = document.getElementById("round-btn");
    const errEl = document.getElementById("round-error");

    const chopEl = document.getElementById("res-chop");
    const upEl = document.getElementById("res-up");
    const downEl = document.getElementById("res-down");
    const rtteEl = document.getElementById("res-rtte");

    btnEl.addEventListener("click", () => {
        errEl.textContent = "";
        try {
            const res = roundAll(numEl.value.trim(), baseEl.value, digitsEl.value.trim());
            chopEl.textContent = res.truncate;
            upEl.textContent = res.ceiling;
            downEl.textContent = res.floor;
            rtteEl.textContent = res.even;
        }
        catch (err) {
            errEl.textContent = err.message;
        }
    });
});

function roundAll(initialValue, base, digits) {
    try {
        const sigDigits = Number(digits);
        const format = base === "decimal" ? 10 : 2;
        const roundedValues = {
            truncate: 0,
            ceiling: 0,
            floor: 0,
            even: 0
        }
        
        if(Number.isNaN(sigDigits)) {
            throw new Error("Digit Count is invalid!");
        }
        else if(!Number.isInteger(sigDigits)) {
            throw new Error("Digit Count is not an Integer!");
        }
        else if (sigDigits < 1) {
            throw new Error("Digit Count cannot be less than 1!");
        }
        else {
            if(format == 10) {
                const decimalValue = new Decimal(initialValue);
                roundedValues.truncate = decimalValue.toSignificantDigits(sigDigits, Decimal.ROUND_DOWN);
                roundedValues.ceiling = decimalValue.toSignificantDigits(sigDigits, Decimal.ROUND_CEIL);
                roundedValues.floor = decimalValue.toSignificantDigits(sigDigits, Decimal.ROUND_FLOOR);
                roundedValues.even = decimalValue.toSignificantDigits(sigDigits, Decimal.ROUND_HALF_EVEN);
            }

            return roundedValues;
        }
        
    }
    catch (error) {
        return null;
    }

}