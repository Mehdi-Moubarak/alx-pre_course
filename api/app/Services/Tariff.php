<?php

namespace App\Services;

use Carbon\CarbonInterface;

/**
 * Calcul du prix théorique d'une course de petit taxi :
 * prise en charge + distance + temps d'attente, minimum de perception,
 * majoration de nuit (+50 % entre 20h et 6h par défaut).
 */
class Tariff
{
    public function __construct(private array $config = [])
    {
        $this->config = $config ?: config('taxiwatch.tariff');
    }

    public function isNight(CarbonInterface $moment): bool
    {
        $local = $moment->copy()->setTimezone(config('app.timezone'))->format('H:i');
        $start = $this->config['night_start'];
        $end = $this->config['night_end'];

        return $start > $end
            ? ($local >= $start || $local < $end)
            : ($local >= $start && $local < $end);
    }

    public function expectedFare(float $distanceKm, int $waitingSeconds, CarbonInterface $startedAt): float
    {
        $c = $this->config;
        $fare = $c['base_fare'] + $distanceKm * $c['per_km'] + ($waitingSeconds / 60) * $c['waiting_per_minute'];
        $fare = max($fare, $c['minimum_fare']);
        if ($this->isNight($startedAt)) {
            $fare *= $c['night_multiplier'];
        }

        return round($fare, 2);
    }
}
