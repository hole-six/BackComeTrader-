const form = document.querySelector('[data-net-cost]');
const formatter = new Intl.NumberFormat(document.documentElement.lang, {
  minimumFractionDigits: 2, maximumFractionDigits: 4,
});
const fields = ['lots', 'spread', 'pip', 'commission', 'swap', 'rebate'];
const outputs = new Map([...form.querySelectorAll('[data-cost]')].map((output) => [output.dataset.cost, output]));
const error = form.querySelector('[data-error]');

function calculate(event) {
  event?.preventDefault();
  const [lots, spreadPips, pipValue, commissionPerSide, swap, rebate] = fields.map((name) => form.elements[name].valueAsNumber);
  const spread = spreadPips * pipValue * lots;
  const commission = commissionPerSide * lots * 2;
  const gross = spread + commission - swap;
  const net = gross - rebate;
  const values = { spread, commission, gross, net };
  const valid = form.checkValidity() && Object.values(values).every(Number.isFinite);
  error.hidden = valid;
  error.textContent = valid ? '' : form.dataset.invalid;
  for (const [field, output] of outputs) output.value = valid ? formatter.format(values[field]) : '—';
}

form.querySelector('button').disabled = false;
form.addEventListener('submit', calculate);
calculate();
