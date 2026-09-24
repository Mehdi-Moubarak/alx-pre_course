<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\Taxi;
use App\Models\Trip;
use Illuminate\Http\Request;

class OverviewController extends Controller
{
    public function __invoke(Request $request)
    {
        $user = $request->user();
        $now = now();
        $taxis = Taxi::ownedBy($user)->orderBy('label')->get();

        $today = Trip::ownedBy($user)
            ->whereBetween('started_at', [today(), today()->endOfDay()])
            ->selectRaw('taxi_id, COUNT(*) as trips, SUM(fare) as revenue, SUM(distance_km) as distance_km')
            ->groupBy('taxi_id')->get()->keyBy('taxi_id');

        $perTaxi = $taxis->map(function (Taxi $t) use ($today, $now) {
            $row = $today->get($t->id);
            $shift = $t->shiftAt($now);

            return [
                'id' => $t->id,
                'label' => $t->label,
                'plate' => $t->plate,
                'online' => $t->isOnline(),
                'meter_status' => $t->last_meter_status,
                'current_driver' => $shift?->driver?->name,
                'revenue' => round((float) ($row->revenue ?? 0), 2),
                'trips' => (int) ($row->trips ?? 0),
                'distance_km' => round((float) ($row->distance_km ?? 0), 1),
                'open_alerts' => Alert::where('taxi_id', $t->id)->where('status', 'open')->count(),
            ];
        });

        $openAlerts = Alert::ownedBy($user)->where('status', 'open');

        return [
            'date' => today()->toDateString(),
            'totals' => [
                'revenue' => round($perTaxi->sum('revenue'), 2),
                'trips' => $perTaxi->sum('trips'),
                'distance_km' => round($perTaxi->sum('distance_km'), 1),
                'open_alerts' => (clone $openAlerts)->count(),
                'taxis_online' => $perTaxi->where('online', true)->count(),
                'taxis' => $perTaxi->count(),
            ],
            'taxis' => $perTaxi->values(),
            'latest_alerts' => (clone $openAlerts)->with(['taxi:id,label', 'driver:id,name'])
                ->orderByDesc('started_at')->limit(5)->get(),
        ];
    }
}
