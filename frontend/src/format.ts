export function formatWholeNumber(value: number) {
  return value.toLocaleString(navigator.languages);
}

export function formatMoney(value: number) {
  return value.toLocaleString(navigator.languages, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Takes YYYY-MM-DD, which JavaScript reads as midnight UTC. In local time it can be the day before.
export function formatDate(value: string) {
  return new Date(value).toLocaleDateString(navigator.languages, { timeZone: 'UTC' });
}
