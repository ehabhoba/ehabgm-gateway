// Demo / sandbox mode. On by default so a local run can never look like a live
// payment page. Set DEMO_MODE=0 only after the money gates are approved.
export function isDemo() {
  return process.env.DEMO_MODE !== '0';
}
