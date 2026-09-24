<?php

namespace App\Services;

class Geo
{
    /** Distance en kilomètres entre deux points GPS (formule de haversine). */
    public static function distanceKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = 6371.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;

        return 2 * $r * asin(min(1, sqrt($a)));
    }

    /** Longueur d'une polyligne [[lat, lng], ...] en km. */
    public static function polylineKm(array $points): float
    {
        $km = 0;
        for ($i = 1; $i < count($points); $i++) {
            $km += self::distanceKm($points[$i - 1][0], $points[$i - 1][1], $points[$i][0], $points[$i][1]);
        }

        return $km;
    }
}
