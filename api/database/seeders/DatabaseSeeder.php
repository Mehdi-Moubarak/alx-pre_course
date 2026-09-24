<?php

namespace Database\Seeders;

use App\Models\Alert;
use App\Models\Driver;
use App\Models\Shift;
use App\Models\Taxi;
use App\Models\Trip;
use App\Models\User;
use App\Services\Geo;
use App\Services\RoadNetwork;
use App\Services\Tariff;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Données de démonstration : 2 propriétaires, 4 taxis, 8 chauffeurs,
 * planning jour/nuit et 2 semaines d'historique (courses, alertes, montants remis).
 *
 * Les trois taxis du premier propriétaire correspondent aux boîtiers du
 * simulateur (simulator/config/taxis.json).
 */
class DatabaseSeeder extends Seeder
{
    private RoadNetwork $net;

    private Tariff $tariff;

    /** Profil de comportement par chauffeur (clé = nom). */
    private array $profiles = [
        'Mustapha Tazi' => ['meter_off' => 0.6, 'mid_trip' => 0.25, 'declare' => [0.80, 0.90]],
        'Said Bennani' => ['low_fare' => 0.04, 'gap' => 0.30, 'declare' => [0.82, 0.92]],
    ];

    public function run(): void
    {
        mt_srand(2024);
        $this->net = RoadNetwork::load();
        $this->tariff = new Tariff;

        $owner = User::create([
            'name' => 'Ahmed Alaoui',
            'email' => 'proprietaire@taxiwatch.ma',
            'password' => 'password',
        ]);
        $owner2 = User::create([
            'name' => 'Fatima Zahra Berrada',
            'email' => 'proprietaire2@taxiwatch.ma',
            'password' => 'password',
        ]);

        $fleet = [
            [$owner, ['label' => 'Taxi n° 1287', 'plate' => '18342-A-6', 'license_number' => 'AGR-1287', 'device_id' => 'CASA-PT-1287', 'device_key' => 'demo-key-1287'],
                ['Youssef El Amrani', '0661 23 45 67'], ['Hamid Benali', '0662 11 22 33']],
            [$owner, ['label' => 'Taxi n° 2045', 'plate' => '27719-B-6', 'license_number' => 'AGR-2045', 'device_id' => 'CASA-PT-2045', 'device_key' => 'demo-key-2045'],
                ['Rachid Ouazzani', '0670 98 76 54'], ['Mustapha Tazi', '0655 44 33 22']],
            [$owner, ['label' => 'Taxi n° 3519', 'plate' => '40128-D-6', 'license_number' => 'AGR-3519', 'device_id' => 'CASA-PT-3519', 'device_key' => 'demo-key-3519'],
                ['Abdelilah Chraibi', '0677 12 34 56'], ['Said Bennani', '0668 90 12 34']],
            [$owner2, ['label' => 'Taxi n° 4410', 'plate' => '51230-H-6', 'license_number' => 'AGR-4410', 'device_id' => 'CASA-PT-4410', 'device_key' => 'demo-key-4410'],
                ['Karim Idrissi', '0661 77 88 99'], ['Omar Fassi', '0663 55 66 77']],
        ];

        Driver::create(['owner_id' => $owner->id, 'name' => 'Khalid Naciri', 'phone' => '0679 45 45 45', 'permit_number' => 'PC-88213']);

        $now = now();
        foreach ($fleet as [$user, $taxiData, $day, $night]) {
            $taxi = Taxi::create($taxiData + ['owner_id' => $user->id]);
            $drivers = [];
            foreach ([$day, $night] as [$name, $phone]) {
                $drivers[] = Driver::create([
                    'owner_id' => $user->id, 'name' => $name, 'phone' => $phone,
                    'permit_number' => 'PC-'.mt_rand(10000, 99999),
                ]);
            }

            // Le taxi du 2e propriétaire est au garage depuis 2 jours.
            $cutoff = $user->is($owner2) ? $now->copy()->subDays(2) : $now->copy()->subMinutes(10);
            $this->seedShifts($taxi, $drivers, $cutoff);
        }
    }

    private function seedShifts(Taxi $taxi, array $drivers, Carbon $cutoff): void
    {
        $firstDay = today()->subDays(14);
        $node = $this->net->randomNode();

        for ($d = 0; $d <= 44; $d++) {
            $date = $firstDay->copy()->addDays($d);
            foreach ([[6, $drivers[0]], [18, $drivers[1]]] as [$hour, $driver]) {
                $start = $date->copy()->setTime($hour, 0);
                $shift = Shift::create([
                    'taxi_id' => $taxi->id,
                    'driver_id' => $driver->id,
                    'starts_at' => $start,
                    'ends_at' => $start->copy()->addHours(12),
                ]);
                if ($start->lt($cutoff)) {
                    $node = $this->seedShiftHistory($taxi, $shift, $driver, $node, $cutoff);
                }
            }
        }
    }

    private function seedShiftHistory(Taxi $taxi, Shift $shift, Driver $driver, string $node, Carbon $cutoff): string
    {
        $profile = $this->profiles[$driver->name] ?? [];
        $end = $shift->ends_at->copy()->min($cutoff);
        $t = $shift->starts_at->copy()->addMinutes(mt_rand(5, 20));
        $trips = [];
        $alerts = [];

        // Anomalies ponctuelles de ce service
        $meterOffAt = $this->chance($profile['meter_off'] ?? 0) ? mt_rand(2, 8) : null;
        $midTripAt = $this->chance($profile['mid_trip'] ?? 0) ? mt_rand(3, 10) : null;
        $gapAt = $this->chance($profile['gap'] ?? 0.02) ? mt_rand(2, 10) : null;

        for ($i = 0; ; $i++) {
            $dest = $this->net->randomNode($node);
            $route = $this->net->polyline($this->net->shortestPath($node, $dest));
            $km = Geo::polylineKm($route);
            $night = $this->tariff->isNight($t);
            $speed = $night ? mt_rand(28, 38) : mt_rand(16, 26);
            $waiting = (int) (($km / $speed) * 3600 * mt_rand(8, 22) / 100);
            $duration = (int) (($km / $speed) * 3600) + $waiting;
            if ($t->copy()->addSeconds($duration)->gt($end)) {
                break;
            }

            if ($i === $meterOffAt) {
                // Course non déclarée : trajet compteur éteint entre deux arrêts.
                $lost = $this->tariff->expectedFare($km, 0, $t);
                $alerts[] = $this->alert($taxi, $driver, null, Alert::METER_OFF_MOVEMENT, 'high', 'Déplacement compteur éteint',
                    sprintf('Le taxi a parcouru %s km compteur éteint entre deux arrêts prolongés (%s → %s). Course probablement non déclarée, manque à gagner estimé : %s MAD.',
                        number_format($km, 1, ',', ' '), $t->format('H:i'), $t->copy()->addSeconds($duration)->format('H:i'), number_format($lost, 2, ',', ' ')),
                    $t->copy(), $t->copy()->addSeconds($duration), ['distance_km' => round($km, 2), 'estimated_fare' => $lost, 'path' => $route]);
                $node = $dest;
                $t->addSeconds($duration)->addMinutes(mt_rand(4, 15));

                continue;
            }

            $expected = $this->tariff->expectedFare($km, $waiting, $t);
            $fare = round(floor($expected * 10) / 10, 2);
            $endReason = 'normal';
            $tripAlerts = [];

            if ($i === $midTripAt) {
                // Compteur coupé à mi-parcours : seule une partie du trajet est facturée.
                $cut = (int) (count($route) * mt_rand(35, 55) / 100);
                $route = array_slice($route, 0, max(2, $cut));
                $partKm = Geo::polylineKm($route);
                $duration = (int) ($duration * $partKm / $km);
                $waiting = (int) ($waiting * $partKm / $km);
                $km = $partKm;
                $expected = $this->tariff->expectedFare($km, $waiting, $t);
                $fare = round(floor($expected * 10) / 10, 2);
                $endReason = 'meter_off_moving';
                $tripAlerts[] = [Alert::METER_OFF_MID_TRIP, 'high', 'Compteur coupé en pleine course',
                    sprintf('Le compteur est passé à « libre » alors que le taxi roulait à %d km/h (course démarrée à %s, %s MAD affichés). Le client est peut-être resté à bord.',
                        mt_rand(25, 45), $t->format('H:i'), number_format($fare, 2, ',', ' ')),
                    ['fare' => $fare, 'lat' => end($route)[0], 'lng' => end($route)[1]]];
            } elseif ($this->chance($profile['low_fare'] ?? 0) && $expected >= 10) {
                $fare = round($expected * mt_rand(35, 50) / 100, 1);
                $tripAlerts[] = [Alert::LOW_FARE, 'medium', 'Course facturée anormalement bas',
                    sprintf('Course de %s km facturée %s MAD alors que le tarif prévoit environ %s MAD (%d %%). Compteur trafiqué ou mal réglé ?',
                        number_format($km, 1, ',', ' '), number_format($fare, 2, ',', ' '), number_format($expected, 2, ',', ' '), round($fare / $expected * 100)),
                    ['fare' => $fare, 'expected_fare' => $expected, 'distance_km' => round($km, 2), 'ratio' => round($fare / $expected, 2)]];
            }

            $started = $t->copy();
            $ended = $t->copy()->addSeconds($duration);
            $trips[] = [
                'row' => [
                    'taxi_id' => $taxi->id,
                    'driver_id' => $driver->id,
                    'shift_id' => $shift->id,
                    'status' => 'completed',
                    'started_at' => $started,
                    'ended_at' => $ended,
                    'distance_km' => round($km, 3),
                    'duration_s' => $duration,
                    'waiting_s' => $waiting,
                    'fare' => $fare,
                    'expected_fare' => $expected,
                    'night' => $night,
                    'end_reason' => $endReason,
                    'route' => json_encode($route),
                    'created_at' => $ended,
                    'updated_at' => $ended,
                ],
                'alerts' => $tripAlerts,
            ];

            if ($i === $gapAt) {
                $gapMin = mt_rand(6, 25);
                $gapKm = round(mt_rand(5, 60) / 10, 1);
                $alerts[] = $this->alert($taxi, $driver, null, Alert::DATA_GAP, $gapKm > 1 ? 'high' : 'medium', 'Coupure de données',
                    sprintf('Aucune donnée reçue pendant %d min (%s → %s). Le taxi s\'est déplacé de %s km pendant la coupure. Boîtier débranché ?',
                        $gapMin, $ended->format('H:i'), $ended->copy()->addMinutes($gapMin)->format('H:i'), number_format($gapKm, 1, ',', ' ')),
                    $ended, $ended->copy()->addMinutes($gapMin),
                    ['duration_s' => $gapMin * 60, 'distance_km' => $gapKm, 'during_trip' => false, 'path' => [end($route), $this->nodePoint($this->net->randomNode())]]);
                $t = $ended->copy()->addMinutes($gapMin);
            }

            $node = $dest;
            $lateNight = (int) $t->format('H') < 5 && (int) $t->format('H') >= 1;
            $t = $ended->copy()->max($t)->addMinutes($lateNight ? mt_rand(20, 50) : mt_rand(6, 25));
        }

        // Insertion groupée
        foreach (array_chunk($trips, 100) as $chunk) {
            Trip::insert(array_column($chunk, 'row'));
        }
        $ids = Trip::where('shift_id', $shift->id)->orderBy('started_at')->pluck('id')->all();
        foreach ($trips as $k => $trip) {
            foreach ($trip['alerts'] as [$type, $sev, $title, $msg, $data]) {
                $alerts[] = $this->alert($taxi, $driver, $ids[$k] ?? null, $type, $sev, $title, $msg,
                    $trip['row']['started_at'], $trip['row']['ended_at'], $data);
            }
        }
        if ($alerts) {
            Alert::insert($alerts);
        }

        // Montant remis par le chauffeur (saisi par le propriétaire), sauf pour les 2 derniers jours.
        if ($shift->ends_at->lt(today()->subDay())) {
            $recorded = array_sum(array_map(fn ($t) => $t['row']['fare'], $trips));
            [$min, $max] = $profile['declare'] ?? [0.97, 1.0];
            $declared = floor($recorded * mt_rand((int) ($min * 100), (int) ($max * 100)) / 100 / 5) * 5;
            $shift->update(['declared_amount' => $declared, 'declared_at' => $shift->ends_at]);
        }

        return $node;
    }

    private function alert(Taxi $taxi, Driver $driver, ?int $tripId, string $type, string $severity, string $title,
        string $message, Carbon $from, Carbon $to, array $data): array
    {
        $old = $to->lt(now()->subDays(3));
        $resolved = $old && mt_rand(1, 10) <= 7;

        return [
            'taxi_id' => $taxi->id,
            'driver_id' => $driver->id,
            'trip_id' => $tripId,
            'type' => $type,
            'severity' => $severity,
            'title' => $title,
            'message' => $message,
            'data' => json_encode($data),
            'started_at' => $from->toDateTimeString(),
            'ended_at' => $to->toDateTimeString(),
            'status' => $resolved ? 'resolved' : 'open',
            'resolved_at' => $resolved ? $to->copy()->addHours(mt_rand(8, 30)) : null,
            'resolution_note' => $resolved ? ['Vu avec le chauffeur', 'Retenue sur la recette', 'Avertissement donné', 'Justifié (panne)'][mt_rand(0, 3)] : null,
            'created_at' => $to,
            'updated_at' => $to,
        ];
    }

    private function chance(float $p): bool
    {
        return mt_rand(1, 10000) <= $p * 10000;
    }

    private function nodePoint(string $id): array
    {
        return [$this->net->nodes[$id]['lat'], $this->net->nodes[$id]['lng']];
    }
}
