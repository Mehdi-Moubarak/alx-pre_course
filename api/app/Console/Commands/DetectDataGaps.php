<?php

namespace App\Console\Commands;

use App\Models\Alert;
use App\Models\Taxi;
use Illuminate\Console\Command;

/**
 * Ouvre une alerte « coupure de données » pour chaque taxi silencieux depuis
 * plus de 5 minutes. L'alerte est clôturée par l'API dès que le boîtier
 * renvoie des données.
 */
class DetectDataGaps extends Command
{
    protected $signature = 'taxiwatch:detect-gaps';

    protected $description = 'Détecte les boîtiers silencieux (coupure de données > 5 min)';

    public function handle(): int
    {
        $threshold = now()->subSeconds(config('taxiwatch.detection.data_gap_seconds'));

        $taxis = Taxi::whereNotNull('last_seen_at')
            ->where('last_seen_at', '<', $threshold)
            ->where('last_seen_at', '>', now()->subDay())
            ->whereDoesntHave('alerts', fn ($q) => $q->where('type', Alert::DATA_GAP)->whereNull('ended_at'))
            ->get();

        foreach ($taxis as $taxi) {
            Alert::create([
                'taxi_id' => $taxi->id,
                'driver_id' => $taxi->shiftAt($taxi->last_seen_at)?->driver_id,
                'trip_id' => $taxi->open_trip_id,
                'type' => Alert::DATA_GAP,
                'severity' => $taxi->open_trip_id ? 'high' : 'medium',
                'title' => 'Boîtier silencieux',
                'message' => sprintf('Aucune donnée reçue depuis %s. Boîtier débranché, en panne ou hors réseau ?',
                    $taxi->last_seen_at->format('H:i')),
                'data' => ['path' => [[$taxi->last_lat, $taxi->last_lng]], 'during_trip' => (bool) $taxi->open_trip_id],
                'started_at' => $taxi->last_seen_at,
            ]);
            $this->info("Coupure détectée : {$taxi->label}");
        }

        return self::SUCCESS;
    }
}
