<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Driver;
use App\Models\Shift;
use App\Models\Taxi;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * Affectation des chauffeurs aux taxis par service (shift) et saisie du
 * montant remis par le chauffeur en fin de service (« déclaré » vs « enregistré »).
 */
class ShiftController extends Controller
{
    public function index(Request $request)
    {
        $data = $request->validate([
            'from' => 'nullable|date',
            'to' => 'nullable|date',
            'taxi_id' => 'nullable|integer',
            'driver_id' => 'nullable|integer',
        ]);
        $from = Carbon::parse($data['from'] ?? today())->startOfDay();
        $to = Carbon::parse($data['to'] ?? $from)->endOfDay();

        return Shift::ownedBy($request->user())
            ->with(['taxi:id,label,plate', 'driver:id,name'])
            ->withCount('trips')
            ->withSum('trips as recorded_amount', 'fare')
            ->whereBetween('starts_at', [$from, $to])
            ->when($data['taxi_id'] ?? null, fn ($q, $v) => $q->where('taxi_id', $v))
            ->when($data['driver_id'] ?? null, fn ($q, $v) => $q->where('driver_id', $v))
            ->orderBy('starts_at')->orderBy('taxi_id')
            ->get()
            ->map(fn (Shift $s) => $this->present($s));
    }

    public function store(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'taxi_id' => 'required|integer',
            'driver_id' => 'required|integer',
            'starts_at' => 'required|date',
            'ends_at' => 'required|date|after:starts_at',
        ]);
        Taxi::ownedBy($user)->findOrFail($data['taxi_id']);
        Driver::ownedBy($user)->findOrFail($data['driver_id']);

        $overlap = Shift::where('taxi_id', $data['taxi_id'])
            ->where('starts_at', '<', $data['ends_at'])
            ->where('ends_at', '>', $data['starts_at'])
            ->exists();
        if ($overlap) {
            throw ValidationException::withMessages(['starts_at' => 'Ce taxi a déjà un chauffeur affecté sur ce créneau.']);
        }

        return $this->present(Shift::create($data)->load(['taxi:id,label,plate', 'driver:id,name']));
    }

    public function declare(Request $request, Shift $shift)
    {
        abort_unless($shift->taxi->owner_id === $request->user()->id, 404);
        $data = $request->validate([
            'declared_amount' => 'nullable|numeric|min:0|max:100000',
            'declared_note' => 'nullable|string|max:255',
        ]);

        $shift->update($data + ['declared_at' => $data['declared_amount'] === null ? null : now()]);

        return $this->present(
            Shift::whereKey($shift->id)->with(['taxi:id,label,plate', 'driver:id,name'])
                ->withCount('trips')->withSum('trips as recorded_amount', 'fare')->first()
        );
    }

    public function destroy(Request $request, Shift $shift)
    {
        abort_unless($shift->taxi->owner_id === $request->user()->id, 404);
        $shift->delete();

        return response()->noContent();
    }

    private function present(Shift $s): array
    {
        $recorded = round((float) ($s->recorded_amount ?? 0), 2);

        return [
            'id' => $s->id,
            'taxi' => $s->taxi,
            'driver' => $s->driver,
            'starts_at' => $s->starts_at,
            'ends_at' => $s->ends_at,
            'trips_count' => (int) ($s->trips_count ?? 0),
            'recorded_amount' => $recorded,
            'declared_amount' => $s->declared_amount,
            'declared_note' => $s->declared_note,
            'difference' => $s->declared_amount === null ? null : round($s->declared_amount - $recorded, 2),
        ];
    }
}
