export function parseNum(str) {
  return parseFloat(String(str || '').replace(/,/g, '')) || 0;
}

export function formatComma(n, decimals) {
  const num = isNaN(n) ? 0 : n;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export function getLocalDateString(dateObj) {
  const d = dateObj || new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTimeString(dateObj) {
  const d = dateObj || new Date();
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function makeItemKey(name, code) {
  return `${String(name || '').trim().toLowerCase()}||${String(code || '').trim().toLowerCase()}`;
}

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}
