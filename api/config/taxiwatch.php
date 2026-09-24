<?php

/*
| Configuration TaxiWatch.
| Le tarif est lu depuis shared/tariff.json (le même fichier que le simulateur)
| pour garantir que l'API et les compteurs utilisent les mêmes règles.
*/

$sharedDir = env('TAXIWATCH_SHARED_DIR', base_path('../shared'));
$tariffFile = $sharedDir.'/tariff.json';
$tariff = is_file($tariffFile) ? json_decode(file_get_contents($tariffFile), true) : [];

return [
    'shared_dir' => $sharedDir,

    'tariff' => array_merge([
        'currency' => 'MAD',
        'base_fare' => 1.40,
        'per_km' => 2.50,
        'waiting_per_minute' => 0.60,
        'waiting_speed_kmh' => 10,
        'minimum_fare' => 7.50,
        'night_multiplier' => 1.5,
        'night_start' => '20:00',
        'night_end' => '06:00',
    ], $tariff),

    'detection' => [
        // Déplacement compteur éteint entre deux arrêts « type client »
        'meter_off_distance_km' => (float) env('TW_METER_OFF_KM', 2.0),
        'stop_speed_kmh' => 3,
        'stop_min_seconds' => 30,
        // Coupure de données (boîtier débranché)
        'data_gap_seconds' => (int) env('TW_DATA_GAP_SECONDS', 300),
        // Compteur coupé en roulant
        'moving_speed_kmh' => 15,
        // Course facturée trop bas : fare < ratio × tarif théorique
        'low_fare_ratio' => (float) env('TW_LOW_FARE_RATIO', 0.6),
        'low_fare_min_expected' => 10.0,
        'low_fare_min_km' => 1.5,
    ],
];
