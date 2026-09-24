<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use Carbon\Carbon;
use Illuminate\Http\Request;

class AlertController extends Controller
{
    public function index(Request $request)
    {
        $data = $request->validate([
            'status' => 'nullable|in:open,resolved,all',
            'type' => 'nullable|string',
            'taxi_id' => 'nullable|integer',
            'from' => 'nullable|date',
            'to' => 'nullable|date',
        ]);

        $query = Alert::ownedBy($request->user())
            ->with(['taxi:id,label,plate', 'driver:id,name'])
            ->when(($data['status'] ?? 'open') !== 'all', fn ($q) => $q->where('status', $data['status'] ?? 'open'))
            ->when($data['type'] ?? null, fn ($q, $v) => $q->where('type', $v))
            ->when($data['taxi_id'] ?? null, fn ($q, $v) => $q->where('taxi_id', $v))
            ->when($data['from'] ?? null, fn ($q, $v) => $q->where('started_at', '>=', Carbon::parse($v)->startOfDay()))
            ->when($data['to'] ?? null, fn ($q, $v) => $q->where('started_at', '<=', Carbon::parse($v)->endOfDay()))
            ->orderByDesc('started_at');

        $counts = Alert::ownedBy($request->user())->where('status', 'open')
            ->selectRaw('type, COUNT(*) as n')->groupBy('type')->pluck('n', 'type');

        return [
            'open_counts' => $counts,
            'data' => $query->limit(200)->get(),
        ];
    }

    public function show(Request $request, Alert $alert)
    {
        abort_unless($alert->taxi->owner_id === $request->user()->id, 404);

        return $alert->load(['taxi:id,label,plate', 'driver:id,name,phone', 'trip']);
    }

    public function resolve(Request $request, Alert $alert)
    {
        abort_unless($alert->taxi->owner_id === $request->user()->id, 404);
        $data = $request->validate(['note' => 'nullable|string|max:255']);

        $alert->update([
            'status' => 'resolved',
            'resolved_at' => now(),
            'resolution_note' => $data['note'] ?? null,
        ]);

        return $alert;
    }
}
