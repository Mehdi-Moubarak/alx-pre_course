<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Driver;
use App\Models\Taxi;
use App\Models\Trip;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Http\Request;

class RevenueController extends Controller
{
    /**
     * Recette journalière par taxi ou par chauffeur.
     * GET /api/revenue/daily?from=2026-01-01&to=2026-01-14&group_by=taxi|driver
     */
    public function daily(Request $request)
    {
        $data = $request->validate([
            'from' => 'nullable|date',
            'to' => 'nullable|date',
            'group_by' => 'nullable|in:taxi,driver',
        ]);
        $user = $request->user();
        $groupBy = $data['group_by'] ?? 'taxi';
        $from = Carbon::parse($data['from'] ?? today()->subDays(6))->startOfDay();
        $to = Carbon::parse($data['to'] ?? today())->endOfDay();
        $column = $groupBy === 'taxi' ? 'taxi_id' : 'driver_id';

        $rows = Trip::ownedBy($user)
            ->whereBetween('started_at', [$from, $to])
            ->selectRaw("DATE(started_at) as day, {$column} as group_id, COUNT(*) as trips, SUM(fare) as revenue, SUM(distance_km) as distance_km")
            ->groupBy('day', 'group_id')
            ->get();

        $groups = $groupBy === 'taxi'
            ? Taxi::ownedBy($user)->orderBy('label')->get()->map(fn ($t) => ['id' => $t->id, 'name' => $t->label])
            : Driver::ownedBy($user)->orderBy('name')->get()->map(fn ($d) => ['id' => $d->id, 'name' => $d->name]);

        $days = [];
        foreach (CarbonPeriod::create($from->copy()->startOfDay(), $to->copy()->startOfDay()) as $day) {
            $key = $day->toDateString();
            $entry = ['date' => $key, 'total' => 0.0, 'trips' => 0, 'by_group' => []];
            foreach ($groups as $g) {
                $r = $rows->first(fn ($r) => $r->day === $key && (int) $r->group_id === $g['id']);
                $revenue = round((float) ($r->revenue ?? 0), 2);
                $entry['by_group'][] = [
                    'id' => $g['id'],
                    'revenue' => $revenue,
                    'trips' => (int) ($r->trips ?? 0),
                    'distance_km' => round((float) ($r->distance_km ?? 0), 1),
                ];
                $entry['total'] += $revenue;
                $entry['trips'] += (int) ($r->trips ?? 0);
            }
            $entry['total'] = round($entry['total'], 2);
            $days[] = $entry;
        }

        return ['group_by' => $groupBy, 'groups' => $groups, 'days' => $days];
    }
}
