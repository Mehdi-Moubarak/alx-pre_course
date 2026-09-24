# TaxiWatch 🚕

**TaxiWatch** is a demo system that lets Moroccan *petit-taxi* owners monitor meter activity and driver earnings, and flag likely misuse: rides made with the meter off, a meter switched off mid-ride, an unplugged tracker, or a tampered meter.

| Component | Stack | Folder |
|---|---|---|
| API | Laravel 11 + MySQL 8, Sanctum token auth | [`api/`](api) |
| Owner dashboard | React + Vite + Tailwind, Leaflet/OpenStreetMap, Recharts, **French UI, mobile-first** | [`dashboard/`](dashboard) |
| Device simulator | Node.js (no dependencies) simulating 3 taxis in Casablanca | [`simulator/`](simulator) |
| Shared config | Tariff + simplified Casablanca road graph used by both the API and the simulator | [`shared/`](shared) |

```
 ┌──────────────┐  POST /api/telemetry every 5 s   ┌───────────────────────┐        ┌──────────┐
 │  Simulator   │ ───────────────────────────────▶ │  Laravel API          │ ◀────▶ │  MySQL   │
 │  (or a real  │   X-Device-Key: <secret>         │  • trip builder       │        └──────────┘
 │  GPS/ESP32)  │                                  │  • anomaly detection  │
 └──────────────┘                                  │  • owner endpoints    │ ◀── scheduler (every minute:
                                                   └───────────▲───────────┘     silent-device check)
                                                               │ /api (Bearer token)
                                                   ┌───────────┴───────────┐
                                                   │ React dashboard (nginx)│  ← owner's phone / PC
                                                   └───────────────────────┘
```

---

## 1. Run it (one command)

Requirements: Docker + Docker Compose v2.

```bash
docker compose up --build
```

On first start the API runs its migrations and seeds **2 weeks of history** (≈2,500 trips, alerts, driver declarations). The simulator then streams live data.

| URL | What |
|---|---|
| http://localhost:8080 | **Owner dashboard** |
| http://localhost:8000/api | API (used directly by devices) |
| `localhost:3307` | MySQL (user `taxiwatch` / `taxiwatch`) |

**Demo accounts** (password `password`):

- `proprietaire@taxiwatch.ma`: Ahmed Alaoui, 3 taxis (the simulated ones), 7 drivers
- `proprietaire2@taxiwatch.ma`: a second owner with 1 taxi, to show that each owner sees only their own fleet

Useful commands:

```bash
docker compose logs -f simulator                      # watch taxis drive, scenarios are marked ⚠
FORCE_SCENARIO=meter_off_ride docker compose up -d simulator   # force a misuse scenario
docker compose exec api php artisan taxiwatch:bootstrap --fresh # regenerate 2 weeks of history "as of now"
docker compose down -v                                # stop and wipe the database
```

`FORCE_SCENARIO` accepts `normal`, `meter_off_ride`, `meter_off_mid_trip`, `unplug` and `low_fare`.

> The seed covers the 14 days before the moment it runs. If you restart the stack days later, run `taxiwatch:bootstrap --fresh` (or `down -v`) to get fresh "recent" history.

---

## 2. What the demo shows

### Simulated fleet (`simulator/`)

Three taxis drive realistic routes on a simplified graph of Casablanca's main roads: Casa-Port, Maârif/Twin Center, the Corniche, Morocco Mall, Oasis, Sidi Maârouf, Aïn Sebaâ and more (`shared/casablanca-roads.json`). Routes are computed with Dijkstra.

Every **5 s**, each device sends:

```json
{ "taxi_id": "CASA-PT-2045", "timestamp": "2026-09-24T21:40:05.000Z",
  "lat": 33.589512, "lng": -7.628113, "speed": 34,
  "meter_status": "occupied", "current_fare": 14.30 }
```

A normal activity cycle: cruise to a pickup → short stop → meter **occupied** → ride → pay stop (minimum fare applied) → meter **free**. There are random traffic lights, and night driving is faster.

**Fares follow petit-taxi rules**, configured in [`shared/tariff.json`](shared/tariff.json): base fare (*prise en charge*) + per-km + waiting time (below 10 km/h), a minimum fare, and a **+50% night tariff from 20:00 to 06:00**. The meter displays in 0.10 MAD steps.

> The values (1.40 MAD base, 2.50 MAD/km, 0.60 MAD/min waiting, 7.50 MAD minimum) are demo defaults close to Casablanca's. Adjust them to the current prefectoral order. The API and the simulator read the same file.

**Injected misuse scenarios** (per-taxi probabilities in [`simulator/config/taxis.json`](simulator/config/taxis.json)):

| Taxi | Behaviour |
|---|---|
| n° 1287 | Honest (0% misuse) |
| n° 2045 | 35%: **ride with the meter off** (40 s passenger-like stops, 3+ km) or **meter switched off mid-ride** while driving |
| n° 3519 | 35%: **device unplugged** for 6–9 min, **tampered meter** (fare ×0.35–0.5), or a meter-off ride |

If the API is unreachable, the simulator buffers points and re-sends them as a batch, the way a real device should. An *unplugged* device loses its data for real, which is exactly what the API detects.

### API: trip reconstruction and anomaly detection (`api/app/Services/TelemetryProcessor.php`)

Each point is stored raw (`telemetry` table), then fed into a per-taxi state machine:

- **Trips** are built automatically. A `free → occupied` transition opens a trip, and every occupied point extends it: distance (haversine), duration, waiting time, route polyline and the meter amount. On `occupied → free` the trip is closed and its **expected fare** is computed from the tariff. Each trip is linked to the **driver on shift** at that time.

| Alert | Rule (tunable in `api/config/taxiwatch.php`) |
|---|---|
| 🚫 **Meter-off movement** | More than **2 km** driven with the meter *free* between two "passenger-like" stops (≥ 30 s stationary). Shows the path and an estimated lost fare. |
| ✂️ **Meter switched off mid-ride** | The meter goes *free* while the taxi is moving at ≥ 15 km/h. |
| 📡 **Data gap** | No data for **more than 5 min**. Detected on reconnection (with the distance covered during the gap), and live by the scheduler (`taxiwatch:detect-gaps`, every minute), which opens an alert that closes when the device comes back. |
| 📉 **Low fare** | Trip of ≥ 1.5 km billed at **less than 60%** of the expected fare for its distance, waiting time and time of day. |

Rides and legitimate empty cruising both look like "meter free + moving". The stop-to-stop rule is what separates them. Short hops or long empty cruises without a long stop at both ends are not flagged, and the honest simulated taxi produces no alerts.

### Owner dashboard (`dashboard/`)

French, mobile-first (bottom tab bar on phones, sidebar on desktop):

- **Accueil**: today's revenue, trips and distance, online taxis, active alerts, a card per taxi (current driver, meter status, today's revenue) and the latest alerts
- **Carte**: live Leaflet/OpenStreetMap map refreshed every 5 s. Markers are coloured *and labelled* Libre / Occupé / Hors ligne, with the current ride's fare
- **Courses**: trip list with filters (date range and presets, taxi, driver, "suspicious only"), cards on mobile and a table on desktop, plus totals
- **Course detail**: route on the map, meter vs. expected fare, waiting time, day/night tariff, linked alerts
- **Recettes**: daily or weekly revenue chart (stacked by taxi or by driver, with a table view), and **"Déclaré vs enregistré"**: for each shift the owner types what the driver handed over and immediately sees the difference. A sidebar shows each driver's cumulative gap over 14 days (in the seed, two drivers regularly hand over 80–90%)
- **Alertes**: counters by type, filters (active / handled / all, taxi), a map of the suspicious path, and "mark as handled" with a note
- **Planning**: assign drivers to taxis by shift (overlaps are refused), and add drivers

---

## 3. API reference

All owner endpoints need `Authorization: Bearer <token>` and only return the owner's own taxis. Another owner's resources return 404.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/telemetry` | **Device ingestion.** Header `X-Device-Key`. A single point, or `{"points":[…]}` (≤ 500) for buffered uploads. Returns `202`. |
| POST | `/api/login` | `{email, password}` → `{token, user}` |
| GET | `/api/me`, POST `/api/logout` | |
| GET | `/api/overview` | Today's KPIs per taxi + latest alerts |
| GET | `/api/taxis`, `/api/taxis/{id}` | Live position, meter status, current driver/shift, open trip |
| GET | `/api/trips?from&to&taxi_id&driver_id&flagged&page` | Trips in a date range + summary |
| GET | `/api/trips/{id}` | Trip with route and alerts |
| GET | `/api/revenue/daily?from&to&group_by=taxi\|driver` | Daily revenue per taxi or driver |
| GET/POST | `/api/drivers` | List / create drivers |
| GET/POST | `/api/shifts?from&to&taxi_id&driver_id` | Shifts with recorded vs declared amounts / assign a driver |
| PUT | `/api/shifts/{id}/declaration` | `{declared_amount, declared_note}` → returns the `difference` |
| DELETE | `/api/shifts/{id}` | |
| GET | `/api/alerts?status=open\|resolved\|all&type&taxi_id&from&to` | Alerts + open counts by type |
| GET | `/api/alerts/{id}`, POST `/api/alerts/{id}/resolve` | |

Data model: `users` (owners) → `taxis` (device id/key, last position, detection state) · `drivers` · `shifts` (taxi × driver × time slot + declared amount) · `telemetry` · `trips` · `alerts`.

---

## 4. Development without Docker

```bash
# API (PHP 8.4 + Composer); SQLite works for development
cd api && cp .env.example .env && composer install && php artisan key:generate
touch database/database.sqlite && php artisan taxiwatch:bootstrap
php artisan serve                     # http://localhost:8000
php artisan schedule:work             # (optional) live data-gap detection

# Simulator (Node ≥ 18)
cd simulator && API_URL=http://localhost:8000/api npm start

# Dashboard
cd dashboard && npm install && npm run dev   # http://localhost:5173, proxies /api to :8000
```

Tests:

```bash
cd api && php artisan test     # trip building, the 4 anomaly types, night tariff, owner isolation
cd simulator && npm test       # meter / tariff
```

Simulator test option: `SIM_START=2026-09-24T08:00:00Z` starts the simulated clock in the past and replays in fast-forward up to now. Use it on an empty database only, since the seeded history already covers that period.

---

## 5. Replacing the simulator with real hardware

The API does not care what sends the data. A real device only has to POST the same JSON to `/api/telemetry` with its `X-Device-Key`. To add a vehicle, create a `taxis` row with a unique `device_id` and a random `device_key`, then flash those into the device.

### Option A: off-the-shelf GPS tracker + meter signal

Vehicle trackers (Teltonika FMB/FMC, Queclink, Concox…) already provide GPS, speed, a buffer, a backup battery and "power cut" events. The meter's *libre/occupé* state is wired to a **digital input**: most taximeters drive the roof light (*lumineux TAXI*) or a relay from that state. These trackers talk their own binary protocols (Codec 8, GT06…) over TCP, so you add a small **gateway**: an open-source server such as Traccar, or a ~100-line TCP listener that decodes the frames and POSTs TaxiWatch JSON. The fare comes from the meter's serial port (see option B) or is left at `0`. In that case trips, distances, meter-off movement and data gaps still work, and only the low-fare rule needs the amount.

### Option B: ESP32 reading the meter's serial port (lowest cost)

```
 Taximeter RS-232 / TTL port ──► MAX3232 ──► ESP32 UART2   (meter status + current amount)
 GPS module (u-blox NEO-M8N) ─────────────► ESP32 UART1   (NMEA: lat, lng, speed, time)
 4G modem (SIM7600 / A7670) ──────────────► ESP32 UART0/PPP (HTTPS to the API)
 Vehicle 12 V (ACC + permanent) ─► buck 5 V ─► ESP32 + LiPo backup battery + power-sense GPIO
```

Firmware loop (every 5 s):

1. Read the latest GPS fix (position, speed, **UTC time from GPS**, so the timestamp is right even without a network).
2. Read the meter over the serial port. Many Moroccan meters (e.g. Digitax, Semitaxi, Taxitronic) have a printer/data output that sends status and amount frames. Parse them into `meter_status` + `current_fare`. If the meter has no data port, use an optocoupler on the roof-light / "libre" relay for the status only.
3. Append the point to a **ring buffer in flash** (LittleFS, e.g. 24 h of points).
4. If the network is up, POST the buffer as `{"points":[…]}` and clear it after `202 Accepted`. Retry with backoff otherwise. The API sorts points and ignores duplicates arriving late.

Anti-tamper tips (they matter more than the electronics):

- Power the box from the **permanent** 12 V line with a backup battery, and report ignition/power-loss as extra fields or as immediate points. If a driver pulls the box, the gap still shows up as a **Data gap** alert, with the distance covered while silent.
- Seal the connectors and the meter's data cable. A detached meter cable (no frames for N seconds while the car moves) can be reported as `meter_status: "free"` plus a flag. A good next alert to add.
- Store `device_key` in encrypted NVS, use HTTPS only, and sync time from GPS/NTP.

Nothing in the API or dashboard changes when you switch from the simulator to devices. Stop the `simulator` service and point the devices at `https://<your-server>/api/telemetry`.

---

## 6. Limitations / next steps

- The road graph is simplified (straight segments between main intersections). Real devices send real GPS tracks.
- Trips are built synchronously on ingest, which is fine for a few hundred taxis. Beyond that, push points to a queue (Redis) and process them with workers, or partition `telemetry` by month.
- Possible extensions: push notifications/WhatsApp to the owner when a critical alert fires, a per-driver monthly report, geofencing (airport, out-of-perimeter trips for petit taxis), and meter-cable tamper detection.
