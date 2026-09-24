<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\Taxi;
use App\Models\Trip;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TelemetryTest extends TestCase
{
    use RefreshDatabase;

    private Taxi $taxi;

    private Carbon $t;

    private float $lat = 33.5900;

    private float $lng = -7.6200;

    protected function setUp(): void
    {
        parent::setUp();
        $owner = User::create(['name' => 'A', 'email' => 'a@example.com', 'password' => 'secret']);
        $this->taxi = Taxi::create([
            'owner_id' => $owner->id, 'label' => 'Taxi 1', 'plate' => '1-A-6',
            'device_id' => 'DEV-1', 'device_key' => 'k1',
        ]);
        $this->t = Carbon::parse('2026-03-10 10:00:00', 'Africa/Casablanca');
    }

    /** Envoie $n points espacés de 5 s, en se déplaçant vers l'est à $speed km/h. */
    private function drive(int $n, float $speed, string $meter, ?callable $fare = null): void
    {
        for ($i = 0; $i < $n; $i++) {
            $this->t->addSeconds(5);
            // 1° de longitude ≈ 92,7 km à cette latitude
            $this->lng += ($speed * 5 / 3600) / 92.7;
            $this->send($speed, $meter, $fare ? $fare() : 0);
        }
    }

    private function send(float $speed, string $meter, float $fare = 0): void
    {
        $this->postJson('/api/telemetry', [
            'taxi_id' => 'DEV-1',
            'timestamp' => $this->t->toIso8601String(),
            'lat' => $this->lat, 'lng' => $this->lng,
            'speed' => $speed, 'meter_status' => $meter, 'current_fare' => $fare,
        ], ['X-Device-Key' => 'k1'])->assertStatus(202);
    }

    public function test_rejects_unknown_device_key(): void
    {
        $this->postJson('/api/telemetry', [
            'taxi_id' => 'DEV-1', 'timestamp' => now()->toIso8601String(), 'lat' => 33.5, 'lng' => -7.6,
            'speed' => 0, 'meter_status' => 'free', 'current_fare' => 0,
        ], ['X-Device-Key' => 'wrong'])->assertStatus(401);
    }

    public function test_builds_a_trip_from_meter_transitions(): void
    {
        $this->drive(3, 30, 'free');
        $km = 0;
        $this->drive(120, 30, 'occupied', function () use (&$km) {
            $km += 30 * 5 / 3600;

            return round(1.4 + $km * 2.5, 2);
        }); // 10 min à 30 km/h ≈ 5 km
        $this->drive(2, 0, 'occupied', fn () => round(1.4 + $km * 2.5, 2));
        $this->drive(2, 0, 'free');

        $trip = Trip::sole();
        $this->assertSame('completed', $trip->status);
        $this->assertEqualsWithDelta(5.0, $trip->distance_km, 0.2);
        $this->assertEqualsWithDelta($trip->expected_fare, $trip->fare, 1.0);
        $this->assertSame('normal', $trip->end_reason);
        $this->assertSame(0, Alert::count());
    }

    public function test_meter_turned_off_while_moving_raises_alert(): void
    {
        $this->drive(60, 30, 'occupied', fn () => 8.0);
        $this->drive(5, 30, 'free');

        $this->assertSame('meter_off_moving', Trip::sole()->end_reason);
        $this->assertSame(1, Alert::where('type', Alert::METER_OFF_MID_TRIP)->count());
    }

    public function test_meter_off_movement_between_two_stops_raises_alert(): void
    {
        $this->drive(8, 0, 'free');   // arrêt de 40 s (prise en charge)
        $this->drive(80, 40, 'free'); // ≈ 4,4 km compteur éteint
        $this->drive(8, 0, 'free');   // arrêt de 40 s (dépose)

        $alert = Alert::where('type', Alert::METER_OFF_MOVEMENT)->sole();
        $this->assertGreaterThan(4, $alert->data['distance_km']);
        $this->assertNotEmpty($alert->data['path']);
        $this->assertSame(0, Trip::count());
    }

    public function test_short_meter_off_hop_is_not_flagged(): void
    {
        $this->drive(8, 0, 'free');
        $this->drive(20, 40, 'free'); // ≈ 1,1 km
        $this->drive(8, 0, 'free');

        $this->assertSame(0, Alert::count());
    }

    public function test_data_gap_raises_alert(): void
    {
        $this->drive(3, 30, 'free');
        $this->t->addMinutes(7);
        $this->drive(1, 30, 'free');

        $alert = Alert::where('type', Alert::DATA_GAP)->sole();
        $this->assertGreaterThan(400, $alert->data['duration_s']);
        $this->assertNotNull($alert->ended_at);
    }

    public function test_gap_sweeper_opens_then_reconnection_closes_alert(): void
    {
        Carbon::setTestNow($this->t->copy());
        $this->drive(2, 30, 'free');
        Carbon::setTestNow($this->t->copy()->addMinutes(10));
        $this->artisan('taxiwatch:detect-gaps')->assertSuccessful();
        $this->assertNull(Alert::sole()->ended_at);

        $this->t->addMinutes(10);
        $this->drive(1, 30, 'free');
        $this->assertSame(1, Alert::count());
        $this->assertNotNull(Alert::sole()->ended_at);
    }

    public function test_underbilled_trip_raises_low_fare_alert(): void
    {
        $km = 0;
        $this->drive(160, 35, 'occupied', function () use (&$km) {
            $km += 35 * 5 / 3600;

            return round((1.4 + $km * 2.5) * 0.4, 2); // compteur trafiqué à 40 %
        });
        $this->drive(2, 0, 'free');

        $this->assertSame(1, Alert::where('type', Alert::LOW_FARE)->count());
    }

    public function test_night_tariff_applies_multiplier(): void
    {
        $this->t = Carbon::parse('2026-03-10 22:00:00', 'Africa/Casablanca');
        $this->drive(60, 30, 'occupied', fn () => 1);
        $this->drive(2, 0, 'occupied', fn () => 1);
        $this->drive(1, 0, 'free');

        $trip = Trip::sole();
        $this->assertTrue($trip->night);
        $this->assertEqualsWithDelta((1.4 + $trip->distance_km * 2.5 + $trip->waiting_s / 60 * 0.6) * 1.5, max($trip->expected_fare, 11.25), 0.05);
    }
}
