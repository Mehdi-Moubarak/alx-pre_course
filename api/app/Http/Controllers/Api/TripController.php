<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Trip;
use Carbon\Carbon;
use Illuminate\Http\Request;

class TripController extends Controller
{
    public function index(Request $request)
    {
        $data = $request->validate([
            'from' => 'nullable|date',
            'to' => 'nullable|date',
            'taxi_id' => 'nullable|integer',
            'driver_id' => 'nullable|integer',
            'flagged' => 'nullable|boolean',
            'per_page' => 'nullable|integer|min:1|max:200',
        ]);

        $from = Carbon::parse($data['from'] ?? today())->startOfDay();
        $to = Carbon::parse($data['to'] ?? today())->endOfDay();

        $base = Trip::ownedBy($request->user())
            ->whereBetween('started_at', [$from, $to])
            ->when($data['taxi_id'] ?? null, fn ($q, $v) => $q->where('taxi_id', $v))
            ->when($data['driver_id'] ?? null, fn ($q, $v) => $q->where('driver_id', $v))
            ->when($request->boolean('flagged'), fn ($q) => $q->has('alerts'));

        $summary = (clone $base)
            ->selectRaw('COUNT(*) as trips, COALESCE(SUM(fare),0) as revenue, COALESCE(SUM(distance_km),0) as distance_km')
            ->first();

        $query = $base
            ->with(['taxi:id,label,plate', 'driver:id,name'])
            ->withCount('alerts')
            ->orderByDesc('started_at');

        $page = $query->paginate($data['per_page'] ?? 50);
        $page->getCollection()->each->makeHidden('route');

        return [
            'summary' => [
                'trips' => (int) $summary->trips,
                'revenue' => round((float) $summary->revenue, 2),
                'distance_km' => round((float) $summary->distance_km, 1),
            ],
            'data' => $page->items(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
            ],
        ];
    }

    public function show(Request $request, Trip $trip)
    {
        abort_unless($trip->taxi->owner_id === $request->user()->id, 404);

        return $trip->load(['taxi:id,label,plate', 'driver:id,name,phone', 'alerts']);
    }
}
