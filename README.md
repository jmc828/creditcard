# Miles Map

A beginner-friendly KrisFlyer miles calculator for five cards, with SGD ↔ PHP conversion:

- DBS Altitude Visa Signature (Singapore, miles)
- OCBC 90°N Mastercard (Singapore, miles)
- Citi Cash Back+ Mastercard (Singapore, cash back)
- OCBC INFINITY Cashback Card (Singapore, cash back)
- BPI Signature Visa (Philippines, BPI points)

Static site (no build step): `index.html`, `assets/`. Open `index.html` locally or serve it with GitHub Pages.

## Updating the earn rules

All rates live in `assets/calc.js` under `RULES`. Edit them there, run the tests, and update the "last checked" date in `index.html`.

```
node tests/calc.test.js
```

## Notes

- Rates were researched on 12 Dec 2026 from the banks' pages and Singapore miles blogs. Banks change them without notice.
- Live SGD → PHP rate comes from Frankfurter (ECB), with an approximate fallback if the lookup fails.
- BPI's own pages disagree on the Signature → KrisFlyer bonus (3,500 vs 5,000 miles per 25,000 points), so it is a dropdown.
- BPI says KrisFlyer conversion is for cardholders residing in the Philippines.
