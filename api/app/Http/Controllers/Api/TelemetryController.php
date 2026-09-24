<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Taxi;
use App\Services\TelemetryProcessor;
use Illuminate\Http\Request;

/**
 * Point d'entrée des boîtiers (simulateur, traceur GPS ou ESP32).
 * Authentification par clé d'appareil : en-tête X-Device-Key.
 * Accepte un point unique ou un lot {"points": [...]} (tampon hors-ligne).
 */
class TelemetryController extends Controller
{
    public function store(Request $request, TelemetryProcessor $processor)
    {
        $points = $request->has('points') ? $request->input('points') : [$request->all()];

        validator(['points' => $points], [
            'points' => 'required|array|min:1|max:500',
            'points.*.taxi_id' => 'required|string',
            'points.*.timestamp' => 'required|date',
            'points.*.lat' => 'required|numeric|between:-90,90',
            'points.*.lng' => 'required|numeric|between:-180,180',
            'points.*.speed' => 'required|numeric|min:0|max:250',
            'points.*.meter_status' => 'required|in:free,occupied',
            'points.*.current_fare' => 'nullable|numeric|min:0',
        ])->validate();

        $key = (string) $request->header('X-Device-Key');
        $taxis = [];
        foreach ($points as $p) {
            $taxi = $taxis[$p['taxi_id']] ??= Taxi::where('device_id', $p['taxi_id'])->first();
            if (! $taxi || ! hash_equals($taxi->device_key, $key)) {
                return response()->json(['message' => 'Appareil inconnu ou clé invalide.'], 401);
            }
        }

        usort($points, fn ($a, $b) => strtotime($a['timestamp']) <=> strtotime($b['timestamp']));

        $processed = 0;
        foreach ($points as $p) {
            $processed += $processor->ingest($taxis[$p['taxi_id']], $p) ? 1 : 0;
        }

        return response()->json(['received' => count($points), 'processed' => $processed], 202);
    }
}
