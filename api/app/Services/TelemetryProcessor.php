<?php

namespace App\Services;

use App\Models\Alert;
use App\Models\Taxi;
use App\Models\Telemetry;
use App\Models\Trip;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * Traite chaque point de télémétrie envoyé par un boîtier :
 *  - stocke le point brut ;
 *  - construit automatiquement les courses (compteur libre → occupé → libre) ;
 *  - détecte les anomalies (déplacement compteur éteint, compteur coupé en
 *    roulant, coupure de données, course sous-facturée).
 */
class TelemetryProcessor
{
    public function __construct(private Tariff $tariff)
    {
    }

    /**
     * @param  array{timestamp:string, lat:float, lng:float, speed:float, meter_status:string, current_fare:float}  $point
     * @return bool true si le point a fait avancer la machine à états
     */
    public function ingest(Taxi $taxi, array $point): bool
    {
        return DB::transaction(function () use ($taxi, $point) {
            $taxi = Taxi::whereKey($taxi->id)->lockForUpdate()->firstOrFail();

            $ts = Carbon::parse($point['timestamp'])->setTimezone(config('app.timezone'));
            $lat = (float) $point['lat'];
            $lng = (float) $point['lng'];
            $speed = (float) $point['speed'];
            $status = $point['meter_status'];
            $fare = (float) ($point['current_fare'] ?? 0);

            Telemetry::create([
                'taxi_id' => $taxi->id,
                'recorded_at' => $ts,
                'lat' => $lat,
                'lng' => $lng,
                'speed' => $speed,
                'meter_status' => $status,
                'current_fare' => $fare,
            ]);

            // Point en retard (renvoi d'un tampon) : conservé mais non rejoué.
            if ($taxi->last_seen_at && $ts->lte($taxi->last_seen_at)) {
                return false;
            }

            $cfg = config('taxiwatch.detection');
            $prevTs = $taxi->last_seen_at;
            $hasPrev = $prevTs !== null && $taxi->last_lat !== null;
            $dt = $hasPrev ? $ts->getTimestamp() - $prevTs->getTimestamp() : 0;
            $dist = $hasPrev ? Geo::distanceKm($taxi->last_lat, $taxi->last_lng, $lat, $lng) : 0.0;
            $isGap = $hasPrev && $dt > $cfg['data_gap_seconds'];

            $this->handleDataGap($taxi, $ts, $dt, $dist, $isGap, $lat, $lng);

            $trip = $taxi->open_trip_id ? Trip::find($taxi->open_trip_id) : null;

            if ($status === 'occupied') {
                if (! $trip) {
                    $trip = $this->openTrip($taxi, $ts, $lat, $lng, $fare);
                } else {
                    $this->extendTrip($trip, $taxi, $ts, $lat, $lng, $speed, $fare, $dist, $dt, $isGap);
                }
                $taxi->open_trip_id = $trip->id;
                $this->resetFreeSegment($taxi, null, false);
                $taxi->stop_since = null;
                $taxi->stop_counted = false;
            } else {
                if ($trip) {
                    $movingOff = $this->closeTrip($taxi, $trip, $speed);
                    $taxi->open_trip_id = null;
                    // Si le compteur a été coupé en roulant, la suite du trajet
                    // compteur éteint est considérée comme suspecte dès le départ.
                    $this->resetFreeSegment($taxi, $prevTs, $movingOff);
                }
                $this->trackFreeMovement($taxi, $ts, $speed, $dist);
            }

            $taxi->fill([
                'last_lat' => $lat,
                'last_lng' => $lng,
                'last_speed' => $speed,
                'last_meter_status' => $status,
                'last_fare' => $fare,
                'last_seen_at' => $ts,
            ])->save();

            return true;
        });
    }

    private function openTrip(Taxi $taxi, CarbonInterface $ts, float $lat, float $lng, float $fare): Trip
    {
        $shift = $taxi->shiftAt($ts);

        return Trip::create([
            'taxi_id' => $taxi->id,
            'driver_id' => $shift?->driver_id,
            'shift_id' => $shift?->id,
            'status' => 'in_progress',
            'started_at' => $ts,
            'fare' => $fare,
            'night' => $this->tariff->isNight($ts),
            'route' => [[$lat, $lng]],
        ]);
    }

    private function extendTrip(Trip $trip, Taxi $taxi, CarbonInterface $ts, float $lat, float $lng,
        float $speed, float $fare, float $dist, int $dt, bool $isGap): void
    {
        $waitSpeed = config('taxiwatch.tariff.waiting_speed_kmh');
        $route = $trip->route ?? [];
        $route[] = [round($lat, 6), round($lng, 6)];

        $trip->distance_km += $dist;
        if (! $isGap && $speed < $waitSpeed && ($taxi->last_speed ?? 0) < $waitSpeed) {
            $trip->waiting_s += $dt;
        }
        $trip->route = $route;
        $trip->fare = $fare;
        $trip->duration_s = $ts->getTimestamp() - $trip->started_at->getTimestamp();
        $trip->save();
    }

    /** @return bool true si le compteur a été coupé alors que le taxi roulait */
    private function closeTrip(Taxi $taxi, Trip $trip, float $speedNow): bool
    {
        $cfg = config('taxiwatch.detection');
        $movingOff = $speedNow >= $cfg['moving_speed_kmh'] && ($taxi->last_speed ?? 0) >= $cfg['moving_speed_kmh'];

        $trip->ended_at = $taxi->last_seen_at;
        $trip->duration_s = $taxi->last_seen_at->getTimestamp() - $trip->started_at->getTimestamp();
        $trip->status = 'completed';
        $trip->end_reason = $movingOff ? 'meter_off_moving' : 'normal';
        $trip->expected_fare = $this->tariff->expectedFare($trip->distance_km, $trip->waiting_s, $trip->started_at);
        $trip->save();

        $route = $trip->route ?? [];
        $end = $route ? $route[count($route) - 1] : [$taxi->last_lat, $taxi->last_lng];

        if ($movingOff) {
            $this->createAlert($taxi, Alert::METER_OFF_MID_TRIP, 'high', 'Compteur coupé en pleine course',
                sprintf('Le compteur est passé à « libre » alors que le taxi roulait à %d km/h (course démarrée à %s, %s MAD affichés). Le client est peut-être resté à bord.',
                    round($speedNow), $this->hm($trip->started_at), $this->num($trip->fare, 2)),
                $trip->ended_at, $trip->ended_at, [
                    'speed_kmh' => round($speedNow),
                    'fare' => $trip->fare,
                    'lat' => $end[0], 'lng' => $end[1],
                ], $trip);
        }

        // Une course interrompue compteur en marche est déjà signalée ci-dessus.
        if (! $movingOff
            && $trip->distance_km >= $cfg['low_fare_min_km']
            && $trip->expected_fare >= $cfg['low_fare_min_expected']
            && $trip->fare < $cfg['low_fare_ratio'] * $trip->expected_fare) {
            $ratio = $trip->fare / $trip->expected_fare;
            $this->createAlert($taxi, Alert::LOW_FARE, 'medium', 'Course facturée anormalement bas',
                sprintf('Course de %s km facturée %s MAD alors que le tarif prévoit environ %s MAD (%d %%). Compteur trafiqué ou mal réglé ?',
                    $this->num($trip->distance_km, 1), $this->num($trip->fare, 2), $this->num($trip->expected_fare, 2), round($ratio * 100)),
                $trip->started_at, $trip->ended_at, [
                    'fare' => $trip->fare,
                    'expected_fare' => $trip->expected_fare,
                    'distance_km' => round($trip->distance_km, 2),
                    'ratio' => round($ratio, 2),
                ], $trip);
        }

        return $movingOff;
    }

    /**
     * Suivi des déplacements compteur éteint : on mesure la distance parcourue
     * entre deux arrêts « type client » (≥ 30 s à l'arrêt). Au-delà de 2 km,
     * il s'agit probablement d'une course non déclarée.
     */
    private function trackFreeMovement(Taxi $taxi, CarbonInterface $ts, float $speed, float $dist): void
    {
        $cfg = config('taxiwatch.detection');

        $taxi->free_seg_km += $dist;
        $taxi->free_seg_started_at ??= $ts;

        if ($speed >= $cfg['stop_speed_kmh']) {
            $taxi->stop_since = null;
            $taxi->stop_counted = false;

            return;
        }

        if (! $taxi->stop_since) {
            $taxi->stop_since = $ts;
            $taxi->stop_counted = false;

            return;
        }

        if (! $taxi->stop_counted && $ts->getTimestamp() - $taxi->stop_since->getTimestamp() >= $cfg['stop_min_seconds']) {
            $taxi->stop_counted = true;
            if ($taxi->free_seg_from_stop && $taxi->free_seg_km >= $cfg['meter_off_distance_km']) {
                $this->alertMeterOffMovement($taxi, $ts);
            }
            $this->resetFreeSegment($taxi, $taxi->stop_since, true);
        }
    }

    private function alertMeterOffMovement(Taxi $taxi, CarbonInterface $ts): void
    {
        $from = $taxi->free_seg_started_at;
        $km = $taxi->free_seg_km;
        $path = Telemetry::where('taxi_id', $taxi->id)
            ->whereBetween('recorded_at', [$from, $ts])
            ->orderBy('recorded_at')
            ->get(['lat', 'lng'])
            ->map(fn ($p) => [round($p->lat, 6), round($p->lng, 6)])
            ->all();
        $lost = $this->tariff->expectedFare($km, 0, $from);

        $this->createAlert($taxi, Alert::METER_OFF_MOVEMENT, 'high', 'Déplacement compteur éteint',
            sprintf('Le taxi a parcouru %s km compteur éteint entre deux arrêts prolongés (%s → %s). Course probablement non déclarée, manque à gagner estimé : %s MAD.',
                $this->num($km, 1), $this->hm($from), $this->hm($ts), $this->num($lost, 2)),
            $from, $ts, [
                'distance_km' => round($km, 2),
                'estimated_fare' => $lost,
                'path' => $path,
            ]);
    }

    private function handleDataGap(Taxi $taxi, CarbonInterface $ts, int $dt, float $dist, bool $isGap, float $lat, float $lng): void
    {
        $open = Alert::where('taxi_id', $taxi->id)
            ->where('type', Alert::DATA_GAP)
            ->whereNull('ended_at')
            ->first();

        if (! $open && ! $isGap) {
            return;
        }

        $from = $open?->started_at ?? $taxi->last_seen_at;
        $minutes = ($ts->getTimestamp() - $from->getTimestamp()) / 60;
        $duringTrip = $taxi->open_trip_id !== null;
        $message = sprintf('Aucune donnée reçue pendant %d min (%s → %s). Le taxi s\'est déplacé de %s km pendant la coupure%s. Boîtier débranché ?',
            round($minutes), $this->hm($from), $this->hm($ts), $this->num($dist, 1),
            $duringTrip ? ', compteur occupé' : '');
        $data = [
            'duration_s' => $ts->getTimestamp() - $from->getTimestamp(),
            'distance_km' => round($dist, 2),
            'during_trip' => $duringTrip,
            'path' => [[$taxi->last_lat, $taxi->last_lng], [$lat, $lng]],
        ];
        $severity = ($dist > 1 || $duringTrip) ? 'high' : 'medium';

        if ($open) {
            $open->update([
                'ended_at' => $ts,
                'message' => $message,
                'severity' => $severity,
                'data' => array_merge($open->data ?? [], $data),
            ]);
        } else {
            $this->createAlert($taxi, Alert::DATA_GAP, $severity, 'Coupure de données', $message, $from, $ts, $data,
                $taxi->open_trip_id ? Trip::find($taxi->open_trip_id) : null);
        }
    }

    private function resetFreeSegment(Taxi $taxi, ?CarbonInterface $startedAt, bool $fromStop): void
    {
        $taxi->free_seg_km = 0;
        $taxi->free_seg_started_at = $startedAt;
        $taxi->free_seg_from_stop = $fromStop;
    }

    private function createAlert(Taxi $taxi, string $type, string $severity, string $title, string $message,
        CarbonInterface $from, ?CarbonInterface $to, array $data, ?Trip $trip = null): Alert
    {
        $driverId = $trip?->driver_id ?? $taxi->shiftAt($from)?->driver_id;

        return Alert::create([
            'taxi_id' => $taxi->id,
            'driver_id' => $driverId,
            'trip_id' => $trip?->id,
            'type' => $type,
            'severity' => $severity,
            'title' => $title,
            'message' => $message,
            'data' => $data,
            'started_at' => $from,
            'ended_at' => $to,
        ]);
    }

    private function hm(CarbonInterface $t): string
    {
        return $t->copy()->setTimezone(config('app.timezone'))->format('H:i');
    }

    private function num(float $n, int $decimals): string
    {
        return number_format($n, $decimals, ',', ' ');
    }
}
