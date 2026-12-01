import Decimal from 'https://esm.sh/decimal.js@10';
import BigNumber from 'https://cdn.jsdelivr.net/npm/bignumber.js@9/+esm';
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

        if(digits === "") {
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
                roundedValues.truncate = decimalValue.toPrecision(sigDigits, Decimal.ROUND_DOWN);
                roundedValues.ceiling = decimalValue.toPrecision(sigDigits, Decimal.ROUND_CEIL);
                roundedValues.floor = decimalValue.toPrecision(sigDigits, Decimal.ROUND_FLOOR);
                roundedValues.even = decimalValue.toPrecision(sigDigits, Decimal.ROUND_HALF_EVEN);
            }
            else if(format == 2) {
                if(!validateBinaryString(initialValue)) {
                    throw new Error("Binary Number is Invalid!");
                }
                else {
                    const binaryNumber = getBinaryInfo(initialValue);
                    
                }
            }

            return roundedValues;
        }
        
    }
    catch (error) {
        throw error;
    }

}

function validateBinaryString(str) {
    var signCheck = false;
    var decimalCheck = false;

    for(var i = 0; i < str.length; i++) {
        switch(str[i]) {
            case "0": break;
            case "1": break;
            case "-": 
            case "+": if(signCheck) {
                return false;
            }
            else {
                signCheck = true;
            }
            break;
            case ".": if(decimalCheck) {
                return false;
            }
            else {
                decimalCheck = true;
            }
            break;
            default: return false;
        }
    }
    return true;
}

function getBinaryInfo(str) {
    const binaryInfo = {
        sign: "",
        whole: "",
        fractional: "",
        editedString: "",
        offset: 0
    };

    [binaryInfo.whole, binaryInfo.fractional = ""] = str.split(".");
    binaryInfo.sign = binaryInfo.whole[0] === "-" ? "-" : "+";
                    
    if(binaryInfo.whole[0] === "-" || binaryInfo.whole[0] === "+") {
        binaryInfo.whole = binaryInfo.whole.slice(1);
    }
    
    binaryInfo.editedString = binaryInfo.whole + binaryInfo.fractional;

    for(var i = 0; i < binaryInfo.editedString.length; i++) {
        if(binaryInfo.editedString[i] === "0") {
            binaryInfo.offset = binaryInfo.offset + 1;
        }
        else {
            break;
        }
    }

}