<p align="center">
  <a href="https://levelsheet.malleehydrotech.com.au/"><img src="docs/river.jpeg" width="620" alt="A survey level on a tripod overlooking the river at sunset"></a>
</p>

# LevelSheet

**For hydrographers, by hydrographers.**

Book a level run at a gauging station, check the misclose and take a survey report back to the office. LevelSheet runs in your browser on a phone, tablet or laptop. It is free to use and needs no account.

**[Open LevelSheet](https://levelsheet.malleehydrotech.com.au/)** · [Features](docs/LevelSheet-features.pdf) · [Field guide](docs/LevelSheet-field-guide.pdf) · [Worked survey](docs/LevelSheet-walkthrough.pdf)

## At the station

1. **Start at the benchmark.** Enter the station and mark details or select them from a register you imported. Check the mark, its reduced level and the datum.
2. **Book each sight.** Record the staff reading and where you placed the staff. You can check stacked gauge plates, record the water level and time, and identify the cease to record point for each instrument.
3. **Close on the same benchmark.** Compare the misclose with the limit in your survey policy. LevelSheet leaves the misclose undistributed. Record any physical adjustment separately.
4. **Save the survey.** Use the PDF for the survey report, CSV for analysis and JSON to reopen the survey in LevelSheet.

You can also run a two-peg test and save the result with the instrument details.

### What does a low gauge plate look like?

The top graduation on a 1 to 2 m plate should be at 2.000 m local gauge height. You survey it at 1.985 m. The plate is **15 mm low**. If you raise it, record how far you moved it. A check sight gives you a measured level after the adjustment.

## Before you leave coverage

Open LevelSheet online and wait for **Offline ready**. Disconnect and reopen the app on the device you will take into the field.

Surveys stay in this browser on this device. Clearing site data can erase them. Save a JSON backup in a separate, approved location before you clear the browser or change devices.

## Run the public field trial locally

Use Node.js 24 and pnpm 11. From the repository root, run

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm preview
```

Open [the local preview](http://127.0.0.1:4747/). For development, use `pnpm dev`. Use the production build to check offline operation.

## Contribute

Use fictional survey data in examples and bug reports. See [Contributing](CONTRIBUTING.md) and [Report a security issue](SECURITY.md).

Mallee HydroTech releases LevelSheet under the [Zero-Clause BSD licence](LICENSE). [Third-party notices](THIRD-PARTY-NOTICES.txt) cover the included components.
