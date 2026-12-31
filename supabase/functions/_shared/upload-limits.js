// Keep the admission limit within the existing bucket maximum.
export function briefingUploadLimit(value) {
  const n=Number(value);
  return Number.isSafeInteger(n)&&n>0?Math.min(n,100*1024*1024):50*1024*1024;
}
