import Decimal from 'https://esm.sh/decimal.js@10';
Decimal.set({rounding: Decimal.ROUND_HALF_EVEN});

document.addEventListener("DOMContentLoaded", () => {
    const inputEl = document.getElementById("ieee-input");
    const btnEl = document.getElementById("ieee-convert-btn");
    const errEl = document.getElementById("ieee-error");
    const classEl = document.getElementById("ieee-class");
    const binEl = document.getElementById("ieee-bin");
    const hexEl = document.getElementById("ieee-hex");

    btnEl.addEventListener("click", () => {
        errEl.textContent = "";
        try {
            const res = convertToDecimal64(inputEl.value.trim());
            classEl.textContent = res.type;
            const combinedString = `${res.sign} ${res.combination} ${res.exponent} ${res.coefficient[0]} ${res.coefficient[1]} ${res.coefficient[2]} ${res.coefficient[3]} ${res.coefficient[4]}`;
            const noSpaceString = combinedString.replaceAll(" ", "")
            binEl.textContent = combinedString;
            hexEl.textContent = BigInt("0b" + noSpaceString).toString(16).toUpperCase().padStart(16, "0");
        } 
        catch (err) {
            errEl.textContent = err.message;
        }
    });
});

function convertToDecimal64(decimalValue) {
    const decimalNumber = normalizeDecimal(decimalValue);
    const decimal64 = {
        type: "-",
        sign: "0",
        combination: "00000",
        exponent: "00000000",
        coefficient: Array(5).fill("0000000000")
    };

    if(!Number.isNaN(decimalNumber)) {
        if (decimalNumber.exponentValue >= -398 && decimalNumber.exponentValue <= 369) {
            const decimal = decimalNumber.numberValue.replace("-", "");
            const paddedDecimal = decimal.padStart(16, "0");
            const exponentBias = decimalNumber.exponentValue + 398;
            const exponentBinary = exponentBias.toString(2).padStart(10, "0");
            const MSD = Number(paddedDecimal[0]);
            const coefficient = paddedDecimal.slice(1);

            if(decimalValue[0] === "-") {
                decimal64.sign = "1";
            }

            if (Number(decimalNumber.numberValue) == 0) {
                decimal64.type = decimal64.sign === "1" ? "Negative Zero" : "Positive Zero";
            }

            decimal64.exponent = exponentBinary.slice(-8);

            if(MSD < 8) {
                const comb1 = exponentBinary.slice(0, 2);
                const comb2 = MSD.toString(2).padStart(3, "0");
                decimal64.combination = comb1 + comb2;
            }
            else if(MSD >= 8 && MSD <= 9) {
                const comb1 = "11";
                const comb2 = exponentBinary.slice(0, 2);
                const comb3 = MSD.toString(2)[3];
                decimal64.combination = comb1 + comb2 + comb3;
            }
            
            for(var i = 0; i < decimal64.coefficient.length; i++) {
                decimal64.coefficient[i] = decimalToDPD(coefficient.slice(i*3, (i*3)+3));
            }
        }
        else if(decimalNumber.exponentValue > 369) {
            decimal64.combination = "11110";
            decimal64.sign = decimalNumber.numberValue[0] === "-" ? "1" : "0";
            decimal64.type = decimal64.sign === "1" ? "Negative Infinity" : "Positive Infinity";
        }
        else if (decimalNumber.exponentValue < -398) {
            throw new Error("Exponent out of Decimal64 range (below -398).");
        }
    }
    else {
        decimal64.type = "NaN";
        decimal64.combination = "11111";
    }
    
    return decimal64;
}

function normalizeDecimal(decimalValue) {
    try {
        const normalizedDecimal = {
            numberValue: "0", 
            exponentValue: 0
        };
        const d = new Decimal(decimalValue);
        if (!d.isFinite()) {
            normalizedDecimal.exponentValue = 400
            return normalizedDecimal;
        }
        const roundedDecimal = d.toSignificantDigits(16).toExponential();
        const [number, exponent] = roundedDecimal.split("e");
        const [whole, decimal] = number.split(".");

        if(!decimal) {
            normalizedDecimal.numberValue = number;
            normalizedDecimal.exponentValue = Number(exponent);
        }
        else {
            normalizedDecimal.numberValue = whole + decimal;
            normalizedDecimal.exponentValue = Number(exponent) - decimal.length;
        }
        console.log(d)
        return normalizedDecimal;
    }
    catch (error) {
        return NaN;
    }
}

function decimalToDPD(stringNum) {
    const fullBcd = [...stringNum].map((ch) =>
        Number(ch).toString(2).padStart(4, "0")
    ).join("");

    const aei = fullBcd[0] + fullBcd[4] + fullBcd[8];

    switch(aei) {
        case "000": return `${fullBcd.slice(1,4)}${fullBcd.slice(5,8)}0${fullBcd.slice(9,12)}`;
        case "001": return `${fullBcd.slice(1,4)}${fullBcd.slice(5,8)}100${fullBcd.slice(11,12)}`;
        case "010": return `${fullBcd.slice(1,4)}${fullBcd.slice(9,11)}${fullBcd.slice(7,8)}101${fullBcd.slice(11,12)}`;
        case "011": return `${fullBcd.slice(1,4)}10${fullBcd.slice(7,8)}111${fullBcd.slice(11,12)}`;
        case "100": return `${fullBcd.slice(9,11)}${fullBcd.slice(3,4)}${fullBcd.slice(5,8)}110${fullBcd.slice(11,12)}`;
        case "101": return `${fullBcd.slice(5,7)}${fullBcd.slice(3,4)}01${fullBcd.slice(7,8)}111${fullBcd.slice(11,12)}`;
        case "110": return `${fullBcd.slice(9,11)}${fullBcd.slice(3,4)}00${fullBcd.slice(7,8)}111${fullBcd.slice(11,12)}`;
        case "111": return `00${fullBcd.slice(3,4)}11${fullBcd.slice(7,8)}111${fullBcd.slice(11,12)}`;
    }
}