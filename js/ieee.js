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
        classEl.textContent = res.classification;
        binEl.textContent = res.spacedBinary;
        hexEl.textContent = res.hex;
    } 
    catch (err) {
        errEl.textContent = err.message;
    }
});

function convertToDecimal64(decimalValue) {
    
}