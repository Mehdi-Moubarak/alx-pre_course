<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\Taxi;
use App\Models\Trip;
use Illuminate\Http\Request;

class TaxiController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $now = now();
        $taxis = Taxi::ownedBy($user)->orderBy('label')->get();

        return $taxis->map(fn (Taxi $t) => $this->present($t, $now));
    }

    public function show(Request $request, Taxi $taxi)
    {
        abort_unless($taxi->owner_id === $request->user()->id, 404);

        return $this->present($taxi, now());
    }

    private function present(Taxi $t, $now): array
    {
        $shift = $t->shiftAt($now);
        $openTrip = $t->open_trip_id ? Trip::find($t->open_trip_id) : null;

        return [
            'id' => $t->id,
            'label' => $t->label,
            'plate' => $t->plate,
            'license_number' => $t->license_number,
            'device_id' => $t->device_id,
            'online' => $t->isOnline(),
            'position' => $t->last_lat !== null ? [
                'lat' => $t->last_lat,
                'lng' => $t->last_lng,
                'speed' => $t->last_speed,
                'meter_status' => $t->last_meter_status,
                'current_fare' => $t->last_fare,
                'recorded_at' => $t->last_seen_at,
            ] : null,
            'current_driver' => $shift?->driver?->only('id', 'name', 'phone'),
            'current_shift' => $shift ? $shift->only('id', 'starts_at', 'ends_at') : null,
            'open_trip' => $openTrip ? $openTrip->only('id', 'started_at', 'distance_km', 'fare') : null,
            'open_alerts' => Alert::where('taxi_id', $t->id)->where('status', 'open')->count(),
        ];
    }
}
