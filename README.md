# Virtual Fedchenko

A browser-based precision pendulum laboratory.

[Open the simulator](https://djbishop314.github.io/virtualfedchenko/)

## Release 0.7.8

### Local gravity
Under **Laboratory → Environment**, enter local gravitational acceleration in m/s². The default remains 9.80665 m/s². Expand **Calculate gravity from latitude** to calculate WGS 84 normal gravity from latitude and approximate the free-air elevation correction. This is an estimate, not a local gravimetric survey. Changing gravity does not automatically move the bob; to preserve the nominal frequency, tune the bob separately if desired. Gravity affects the restoring torque, including buoyancy.

### Timed parameter perturbations
Under **Experiments & data → Timed parameter perturbations**, choose a continuous physical parameter, a signed percentage, and start and end times measured in **simulated elapsed seconds**. For example, enter pressure, +1%, 600 s and 1200 s. The simulation integrates to each boundary, applies the change relative to the parameter's value at the start, and restores that original value at the end without resetting motion or thermal state. The History event table shows the boundaries; raw/long-term and cycle analysis can plot pressure, humidity, ambient temperature and gravity alongside pendulum data.

Multiple different parameters can overlap; the same parameter cannot have overlapping perturbations. Pending perturbations can be canceled; active ones can be ended early. An active parameter cannot be manually edited before the perturbation ends. Schedules are specific to the current run and are saved with run JSON/snapshots. Starting a new run discards the schedule, retaining the current displayed physical settings. Percentage changes of zero are undefined for this purpose; choose a nonzero baseline. Percentage changes of temperature use the displayed Celsius value (e.g. +5% of 20°C is 21°C). Initial amplitude, material and geometry-type choices are not continuous perturbation parameters. Actual changes must remain within the parameter's allowed range.

### MicroSet output
From **MicroSet monitor**, export raw beat CSV or a MicroSet-style .mst file. The latter follows the format-1007 layout (seconds per beat, local time of day, peak half-swing amplitude in degrees, pressure in inches of mercury, temperature in Fahrenheit, relative humidity in percent, unused auxiliary reading zero). The date is in the header; midnight rollovers are represented as time of day, as in the instrument file. It is based on an actual instrument file layout but has not been opened in the original Windows MicroSet software.

The separate CSV includes full UTC timestamp, elapsed simulated seconds, seconds per beat, beats per second, measured amplitude, pressure in hPa, ambient temperature in Celsius, humidity, gravity, number of averaged beats, direction, and continuity group. These are the historical conditions at the terminating BDC crossing, not the latest control values. Timestamps correspond to run creation plus simulated elapsed time, so accelerated runs advance the recorded clock at simulated speed. Neither output adds instrument electronics or sensor noise.

The monitor retains up to 200,000 beats. **Experiments & data → MicroSet timing data** can export a chosen time range from the live run or stored/imported snapshot (separate CSV and MST buttons; up to 500,000 measured beats per export). Choose Export average (beats) for independent groups of N consecutive beats; the environmental values are sampled at the final crossing. The popup MST button uses its Average (beats) setting; the popup CSV remains raw. Legacy run/configuration JSON from release 0.7.7 is accepted with standard gravity as the default. Run JSON now uses vf-run-7 and configuration JSON vf-config-7.

### Example commands
- Set gravity to 9.81 meters per second squared.
- Schedule pressure by -1 percent from 600 seconds to 1200 seconds.
- Decrease temperature by five percent from ten minutes to twenty minutes.
- Export MicroSet data as MST.

### Numerical and integration regression
Run `node test-vf.cjs` with Node.js. The tests execute the actual page scripts with a lightweight DOM harness, verify frequency scaling with gravity, exact scheduled boundaries and restore values, run snapshots, historical beat data, the export layouts, and the historical worker replay. This does not replace interactive browser or physical instrument testing.
